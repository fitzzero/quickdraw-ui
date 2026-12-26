// A page's side of one board: shows its own strokes at once on top of what the server has
// confirmed, sends at most one stroke at a time, and takes back only what this page did.
import {
  type ActiveNote,
  applyBeside,
  moveBesideState,
  snapshotBeside,
  undoBeside,
} from "#board/room";
import { doneOf, fit, follow, followBeside, type Moved, now, takeBack } from "#board/stroke";
import type { Beside, Note, Sent, Start, Stroke } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { type Answer, change } from "#bones/change";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

interface Pending {
  id: string;
  changes: readonly Change[];
  beside?: Beside;
  readonly undoes?: string;
  confirmedN?: number;
}

interface HistoryEntry {
  id: string;
  readonly mine: boolean;
  did: readonly Did[];
  moved: Moved;
  beside?: Beside;
  besideBack?: Beside;
  readonly undoes?: string;
  readonly kind?: "undo" | "redo";
  sent?: boolean;
}

const EMPTY: Tree = { boxes: [], arrows: [] };

function mergeBeside(first: Beside | undefined, second: Beside | undefined): Beside | undefined {
  if (!first || !second) {
    return first ?? second;
  }
  const places = first.places || second.places ? { ...first.places, ...second.places } : undefined;
  const noteMap = new Map<string, Note>();
  for (const one of [...(first.notes ?? []), ...(second.notes ?? [])]) {
    noteMap.set(one.id, one);
  }
  const notes = noteMap.size > 0 ? [...noteMap.values()] : undefined;
  return { ...(places && { places }), ...(notes && { notes }) };
}

interface MakeOptions {
  readonly undoes?: string;
  readonly isExact?: boolean;
  readonly kind?: "undo" | "redo";
}

/** A page's local view of a shared board. */
export class Copy {
  readonly page: string;
  /** What the server has confirmed. */
  sure: Tree = EMPTY;
  /** What this page sees right now, with its own waiting strokes on top. */
  shown: Tree = EMPTY;
  n = 0;
  /** Waiting strokes of this page. At most the first one is on its way. */
  mine: Pending[] = [];
  readonly places = new Map<string, readonly [number, number]>();
  readonly notes = new Map<string, ActiveNote>();

  private readonly surePlaces = new Map<string, readonly [number, number]>();
  private readonly sureNotes = new Map<string, ActiveNote>();
  private readonly past: HistoryEntry[] = [];
  private readonly retired = new Set<string>();
  private readonly session = Math.random().toString(36).slice(2, 8);
  private inFlight: Sent | undefined;
  private acknowledged = false;
  private waitAfterTaken: number | undefined;
  private lastGave: Moved = new Map();
  private count = 0;

  constructor(page: string, start: Start | Tree = EMPTY, n = 0) {
    this.page = page;
    if ("boxes" in start) {
      this.sure = start;
      this.shown = start;
      this.n = n;
    } else {
      this.open(start);
    }
  }

  /** Loads or reloads the board from a `Start` snapshot, keeping any unconfirmed strokes. */
  open(start: Start): void {
    this.sure = readText(start.text).tree;
    this.n = start.n;
    this.surePlaces.clear();
    this.sureNotes.clear();
    applyBeside(start.beside, this.surePlaces, this.sureNotes);
    this.mine = this.mine.filter((one) => one.confirmedN === undefined || one.confirmedN > this.n);
    if (this.inFlight && !this.mine.some((one) => one.id === this.inFlight?.id)) {
      this.inFlight = undefined;
      this.acknowledged = false;
    }
    this.waitAfterTaken = undefined;
    this.show();
  }

  /** Where a box from the last `make` landed when a taken name got the next number. */
  whereIs(path: string): string {
    return now(path, this.lastGave);
  }

  /** Performs a local stroke at once and queues it for the server. */
  make(changes: readonly Change[], beside?: Beside, options?: MakeOptions): Answer {
    const gave = new Map<string, string>();
    const own = options?.isExact ? changes : fit(this.shown, changes, gave).changes;
    this.lastGave = gave;
    const answer = change(this.shown, own);
    const nextBeside = beside && followBeside(beside, gave);
    const besideBack = snapshotBeside(nextBeside, this.places, this.notes);
    this.shown = answer.tree;
    moveBesideState(answer.moved, this.places, this.notes);
    const changedBeside = applyBeside(nextBeside, this.places, this.notes);
    if (answer.did.length > 0 || changedBeside || options?.undoes !== undefined) {
      this.recordOwn(answer, nextBeside, besideBack, options);
    }
    return answer;
  }

  private recordOwn(
    answer: Answer,
    beside: Beside | undefined,
    besideBack: Beside | undefined,
    options: MakeOptions | undefined,
  ): void {
    if (!options?.kind) {
      for (const one of this.past) {
        if (one.mine && one.kind === "undo") {
          this.retired.add(one.id);
        }
      }
    }
    const id = `${this.page}:${this.session}:${++this.count}`;
    const undoes = options?.undoes;
    const kind = options?.kind;
    this.mine.push({
      id,
      changes: doneOf(answer),
      ...(beside && { beside }),
      ...(undoes !== undefined && { undoes }),
    });
    this.past.push({
      id,
      mine: true,
      did: answer.did,
      moved: answer.moved,
      ...(beside && { beside }),
      ...(besideBack && { besideBack }),
      ...(undoes !== undefined && { undoes }),
      ...(kind && { kind }),
    });
  }

  /** What to send now, if no stroke of this page is already on its way. */
  next(): Sent | undefined {
    const [first, ...more] = this.mine;
    if (!first || this.inFlight) {
      return undefined;
    }
    if (this.waitAfterTaken !== undefined && this.n <= this.waitAfterTaken) {
      return undefined;
    }
    this.waitAfterTaken = undefined;
    if (first.undoes === undefined) {
      const mergeCount = more.findIndex((one) => one.undoes !== undefined);
      const batch = mergeCount === -1 ? more : more.slice(0, mergeCount);
      const rest = mergeCount === -1 ? [] : more.slice(mergeCount);
      if (batch.length > 0) {
        const merged = this.coalesce([first, ...batch]);
        this.mine = [merged, ...rest];
      }
    }
    const head = this.mine[0];
    if (!head) {
      return undefined;
    }
    const history = this.past.find((one) => one.id === head.id);
    if (history) {
      history.sent = true;
    }
    const sent: Sent = {
      id: head.id,
      page: this.page,
      at: this.n,
      changes: head.changes,
      ...(head.beside && { beside: head.beside }),
      ...(head.undoes !== undefined && { undoes: head.undoes }),
    };
    this.inFlight = sent;
    this.acknowledged = false;
    return sent;
  }

  /** The exact stroke still awaiting an answer, for resending with the same `id` on timeout. */
  retry(): Sent | undefined {
    return this.acknowledged ? undefined : this.inFlight;
  }

  /** Applies the next stroke in the server's order, mine or somebody else's. */
  hear(stroke: Stroke): void {
    if (stroke.n <= this.n) {
      if (stroke.page === this.page) {
        this.clearConfirmed(stroke.id);
      }
      return;
    }
    if (stroke.n !== this.n + 1) {
      throw new Error(`stroke ${stroke.n} arrived after ${this.n}`);
    }
    const answer = change(this.sure, stroke.changes);
    if (answer.wrong.length > 0) {
      throw new Error(`stroke ${stroke.n} can't be repeated: ${answer.wrong[0]?.what}`);
    }
    this.sure = answer.tree;
    this.n = stroke.n;
    moveBesideState(answer.moved, this.surePlaces, this.sureNotes);
    applyBeside(stroke.beside, this.surePlaces, this.sureNotes, stroke.by);
    if (stroke.page === this.page) {
      this.clearConfirmed(stroke.id);
    } else {
      for (const one of this.mine) {
        one.changes = one.changes.map((item) => follow(item, answer.moved));
        if (one.beside) {
          one.beside = followBeside(one.beside, answer.moved);
        }
      }
      this.past.push({
        id: stroke.id,
        mine: false,
        did: answer.did,
        moved: answer.moved,
        ...(stroke.beside && { beside: stroke.beside }),
        ...(stroke.undoes !== undefined && { undoes: stroke.undoes }),
        sent: true,
      });
    }
    this.show();
  }

  /** Handles the answer to `send(sent)`, including a retried stroke already in `sure`. */
  ack(
    id: string,
    reply: { readonly n?: number; readonly isTaken?: true; readonly wrong: readonly string[] },
  ): void {
    if (reply.isTaken) {
      this.refused(id, true);
      return;
    }
    if (reply.n === undefined) {
      this.refused(id, false);
      return;
    }
    if (reply.n <= this.n) {
      this.clearConfirmed(id);
      this.show();
      return;
    }
    const found = this.mine.find((one) => one.id === id);
    if (found) {
      found.confirmedN = reply.n;
    }
    if (this.inFlight?.id === id) {
      this.acknowledged = true;
    }
  }

  /** Nothing of this stroke was done. When a name was taken, it goes again with the next free name. */
  refused(id: string, isTaken: boolean): void {
    const sentAt = this.inFlight?.id === id ? this.inFlight.at : undefined;
    if (this.inFlight?.id === id) {
      this.inFlight = undefined;
      this.acknowledged = false;
    }
    if (isTaken) {
      const found = this.mine.find((one) => one.id === id);
      if (found) {
        const nextId = `${this.page}:${this.session}:${++this.count}`;
        const history = this.past.find((one) => one.id === id);
        if (history) {
          history.id = nextId;
        }
        found.id = nextId;
        if (sentAt !== undefined && this.n <= sentAt) {
          this.waitAfterTaken = sentAt;
        }
      }
    } else {
      this.mine = this.mine.filter((one) => one.id !== id);
      const index = this.past.findIndex((one) => one.id === id);
      if (index !== -1) {
        this.past.splice(index, 1);
      }
    }
    this.show();
  }

  /** Takes back this page's last stroke (or redoes the last undo), passing over no-ops. */
  undo(isRedo = false): { readonly did: boolean; readonly stays: readonly string[] } {
    for (;;) {
      const target = this.pickUndoTarget(isRedo);
      if (!target) {
        return { did: false, stays: [] };
      }
      const at = this.past.indexOf(target);
      const later = this.past.slice(at + 1).map(({ moved }) => moved);
      const taken = takeBack(this.shown, target, later);
      const stays = [...taken.stays];
      const afterTree = change(this.shown, taken.changes).tree;
      const beside = undoBeside(
        afterTree,
        target.did,
        target.beside,
        target.besideBack,
        later,
        this.places,
        this.notes,
        stays,
      );
      const kind = isRedo ? ("redo" as const) : ("undo" as const);
      if (taken.changes.length > 0 || beside) {
        this.make(taken.changes, beside, { undoes: target.id, isExact: true, kind });
        return { did: true, stays };
      }
      this.past.push({
        id: `${this.page}:${this.session}:${++this.count}`,
        mine: true,
        did: [],
        moved: new Map(),
        undoes: target.id,
        kind,
        sent: true,
      });
      if (stays.length > 0) {
        return { did: false, stays };
      }
    }
  }

  private pickUndoTarget(isRedo: boolean): HistoryEntry | undefined {
    const gone = new Set(
      this.past.flatMap((one) => (one.undoes === undefined ? [] : [one.undoes])),
    );
    const own = this.past.filter((one) => one.mine && !gone.has(one.id));
    if (!isRedo) {
      return own.filter((one) => one.kind !== "undo").at(-1);
    }
    const last = own.at(-1);
    if (last?.kind !== "undo" && last?.kind !== "redo") {
      return undefined;
    }
    return own.filter((one) => one.kind === "undo" && !this.retired.has(one.id)).at(-1);
  }

  private coalesce(batch: readonly Pending[]): Pending {
    const first = batch[0] as Pending;
    const changes = batch.flatMap((one) => one.changes);
    let beside: Beside | undefined;
    for (const one of batch) {
      beside = mergeBeside(beside, one.beside);
    }
    const ids = new Set(batch.map((one) => one.id));
    const entries = this.past.filter((one) => ids.has(one.id));
    const firstHistory = entries[0];
    if (firstHistory && entries.length > 1) {
      let besideBack: Beside | undefined;
      for (const one of entries) {
        besideBack = mergeBeside(one.besideBack, besideBack);
      }
      const answer = change(this.sure, changes);
      firstHistory.did = entries.flatMap((one) => one.did);
      firstHistory.moved = answer.moved;
      if (beside) {
        firstHistory.beside = beside;
      }
      if (besideBack) {
        firstHistory.besideBack = besideBack;
      }
      for (const extra of entries.slice(1)) {
        const index = this.past.indexOf(extra);
        if (index !== -1) {
          this.past.splice(index, 1);
        }
      }
    }
    return { id: first.id, changes, ...(beside && { beside }) };
  }

  private clearConfirmed(id: string): void {
    this.mine = this.mine.filter(
      (one) => one.id !== id && (one.confirmedN === undefined || one.confirmedN > this.n),
    );
    if (this.inFlight?.id === id) {
      this.inFlight = undefined;
      this.acknowledged = false;
    }
  }

  private show(): void {
    const gave = new Map<string, string>();
    let tree = this.sure;
    this.places.clear();
    for (const [path, place] of this.surePlaces) {
      this.places.set(path, place);
    }
    this.notes.clear();
    for (const [id, note] of this.sureNotes) {
      this.notes.set(id, note);
    }
    for (const one of this.mine) {
      const fitted = fit(tree, one.changes, gave);
      const step = change(tree, fitted.changes);
      tree = step.tree;
      moveBesideState(step.moved, this.places, this.notes);
      const fittedBeside = one.beside && followBeside(one.beside, gave);
      applyBeside(fittedBeside, this.places, this.notes);
      if (this.inFlight?.id !== one.id) {
        one.changes = fitted.changes;
        if (fittedBeside) {
          one.beside = fittedBeside;
        }
      }
    }
    this.mine = this.mine.filter(
      (one) =>
        one.changes.length > 0 ||
        one.beside !== undefined ||
        one.undoes !== undefined ||
        this.inFlight?.id === one.id,
    );
    this.shown = tree;
  }
}
