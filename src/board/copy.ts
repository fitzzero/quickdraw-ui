// A page's side of one board: shows its own strokes at once on top of what the server has
// confirmed, sends one stroke at a time without merging hand movements, notices a board that went
// back after a crash, and records confirmed history from what the server actually executed.
import { wrongMake } from "#board/check";
import { fit } from "#board/fit";
import { refusedAnswer, wrongTreeSize } from "#board/limits";
import {
  type ActiveNote,
  applyBeside,
  coveredSinceOf,
  doneIdAt,
  type HistoryEntry,
  KEEP,
  moveBesideState,
  planUndo,
  runOf,
  snapshotBeside,
} from "#board/room";
import { doneOf, follow, followBeside, type Moved, now } from "#board/stroke";
import type { Beside, Sent, Start, Stroke } from "#board/wire";
import type { Change } from "#bones/act";
import { type Answer, change } from "#bones/change";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

interface Pending {
  id: string;
  changes: readonly Change[];
  beside?: Beside;
  readonly undoes?: string;
  readonly kind?: "undo" | "redo";
  confirmedN?: number;
  live?: HistoryEntry | undefined;
}

interface MakeOptions {
  readonly undoes?: string;
  readonly isExact?: boolean;
  readonly kind?: "undo" | "redo";
}

const EMPTY: Tree = { boxes: [], arrows: [] };
const AWAY_TOO_LONG =
  "This page was away for more than 400 strokes, so its waiting changes were left out.";
const WENT_BACK =
  "The board went back to an earlier state, so this page's waiting changes were left out.";

/** A page's local view of a shared board. */
export class Copy {
  readonly page: string;
  /** What the server has confirmed. */
  sure: Tree = EMPTY;
  /** What this page sees right now, with its own waiting strokes on top. */
  shown: Tree = EMPTY;
  n = 0;
  /** Waiting strokes of this page. Only the first one may be on its way. */
  mine: Pending[] = [];
  readonly places = new Map<string, readonly [number, number]>();
  readonly notes = new Map<string, ActiveNote>();

  private readonly surePlaces = new Map<string, readonly [number, number]>();
  private readonly sureNotes = new Map<string, ActiveNote>();
  private readonly alreadyInSure = new Set<string>();
  private readonly confirmed: HistoryEntry[] = [];
  private readonly ownKinds = new Map<string, "undo" | "redo">();
  private readonly passed = new Set<string>();
  private readonly retired = new Set<string>();
  private readonly session = Math.random().toString(36).slice(2, 8);
  private opened = false;
  private lastId: string | undefined;
  private runAtN: string | undefined;
  private liveRun: string | undefined;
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
      this.opened = true;
    } else {
      this.open(start);
    }
  }

  /**
   * Loads or reloads the board from a `Start` snapshot. Follows missed moves within the kept
   * window, and leaves waiting strokes out with a warning if away > 400 strokes or rolled back.
   */
  open(start: Start): string | undefined {
    const wasOpened = this.opened;
    const oldN = this.n;
    this.opened = true;
    let warning: string | undefined;
    if (wasOpened && this.didGoBack(start, oldN)) {
      this.resetAll();
      warning = WENT_BACK;
    } else {
      this.pruneConfirmedBefore(start.n);
      if (wasOpened && start.n > oldN) {
        warning = this.reconcileMissed(start, oldN);
      }
    }
    this.sure = readText(start.text).tree;
    this.n = start.n;
    this.lastId = doneIdAt(start, start.n);
    this.runAtN = runOf(start.runs, start.n);
    this.liveRun = start.runs?.at(-1)?.[1];
    this.alreadyInSure.clear();
    for (const id of start.done ?? []) {
      this.alreadyInSure.add(id);
    }
    this.surePlaces.clear();
    this.sureNotes.clear();
    applyBeside(start.beside, this.surePlaces, this.sureNotes);
    this.waitAfterTaken = undefined;
    this.show();
    return warning;
  }

  /** Where a box from the last `make` landed when a taken name got the next number. */
  whereIs(path: string): string {
    return now(path, this.lastGave);
  }

  /** Performs one local stroke at once and queues it as its own unit for the server. */
  make(changes: readonly Change[], beside?: Beside, options?: MakeOptions): Answer {
    const before = this.shown;
    const bad = wrongMake(changes, beside, options?.undoes);
    if (bad !== undefined) {
      this.lastGave = new Map();
      return refusedAnswer(before, [{ line: 1, what: bad }]);
    }
    const gave = new Map<string, string>();
    const own = options?.isExact ? changes : fit(before, changes, gave).changes;
    const answer = change(before, own);
    const tooBig = wrongTreeSize(before, answer.tree, answer.moved);
    if (tooBig !== undefined) {
      this.lastGave = new Map();
      return refusedAnswer(before, [...answer.wrong, { line: 1, what: tooBig }]);
    }
    this.lastGave = gave;
    const nextBeside = beside && followBeside(beside, gave);
    this.shown = answer.tree;
    moveBesideState(answer.moved, this.places, this.notes);
    const changedBeside = applyBeside(nextBeside, this.places, this.notes);
    if (answer.tree !== before || changedBeside || options?.undoes !== undefined) {
      this.enqueueOwn(answer, nextBeside, options);
    }
    return answer;
  }

  /** What to send now, if no stroke of this page is already on its way. */
  next(): Sent | undefined {
    const head = this.mine[0];
    if (!head || this.inFlight) {
      return undefined;
    }
    if (this.waitAfterTaken !== undefined && this.n <= this.waitAfterTaken) {
      return undefined;
    }
    this.waitAfterTaken = undefined;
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

  /** Applies the next stroke in the server's order and records what the server actually did. */
  hear(stroke: Stroke): void {
    if (stroke.n <= this.n) {
      if (stroke.page === this.page) {
        this.clearConfirmed(stroke.id);
        this.show();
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
    const besideBack = snapshotBeside(stroke.beside, this.surePlaces, this.sureNotes);
    this.sure = answer.tree;
    this.n = stroke.n;
    this.lastId = stroke.id;
    if (this.liveRun !== undefined) {
      this.runAtN = this.liveRun;
    }
    this.alreadyInSure.add(stroke.id);
    moveBesideState(answer.moved, this.surePlaces, this.sureNotes);
    applyBeside(stroke.beside, this.surePlaces, this.sureNotes, stroke.by);
    const kind = this.ownKinds.get(stroke.id);
    this.ownKinds.delete(stroke.id);
    this.pushConfirmed({
      id: stroke.id,
      page: stroke.page,
      did: answer.did,
      moved: answer.moved,
      ...(stroke.beside && { beside: stroke.beside }),
      ...(besideBack && { besideBack }),
      ...(stroke.undoes !== undefined && { undoes: stroke.undoes }),
      ...(kind && { kind }),
    });
    if (stroke.page === this.page) {
      this.clearConfirmed(stroke.id);
    } else {
      for (const one of this.mine) {
        one.changes = one.changes.map((item) => follow(item, answer.moved));
        if (one.beside) {
          one.beside = followBeside(one.beside, answer.moved);
        }
      }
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
        const kind = this.ownKinds.get(id);
        if (kind) {
          this.ownKinds.delete(id);
          this.ownKinds.set(nextId, kind);
        }
        found.id = nextId;
        if (sentAt !== undefined && this.n <= sentAt) {
          this.waitAfterTaken = sentAt;
        }
      }
    } else {
      this.ownKinds.delete(id);
      this.mine = this.mine.filter((one) => one.id !== id);
    }
    this.show();
  }

  /** Takes back this page's last stroke (or redoes the last undo), passing over no-ops. */
  undo(isRedo = false): { readonly did: boolean; readonly stays: readonly string[] } {
    for (;;) {
      const timeline = this.timeline();
      const at = this.pickUndoIndex(timeline, isRedo);
      if (at === -1) {
        return { did: false, stays: [] };
      }
      const plan = planUndo(this.shown, this.places, this.notes, timeline, at);
      const kind = isRedo ? ("redo" as const) : ("undo" as const);
      if (plan.changes.length > 0 || plan.beside) {
        this.make(plan.changes, plan.beside, { undoes: plan.undoes, isExact: true, kind });
        return { did: true, stays: plan.stays };
      }
      this.passed.add(plan.undoes);
      if (plan.stays.length > 0) {
        return { did: false, stays: plan.stays };
      }
    }
  }

  private didGoBack(start: Start, oldN: number): boolean {
    if (start.n < oldN || this.hasRolledBackAck(start)) {
      return true;
    }
    if (oldN === 0) {
      return (
        this.runAtN !== undefined &&
        start.runs !== undefined &&
        runOf(start.runs, 0) !== this.runAtN
      );
    }
    const idAtOld = doneIdAt(start, oldN);
    if (idAtOld !== undefined && this.lastId !== undefined) {
      return idAtOld !== this.lastId;
    }
    return this.runAtN !== undefined && runOf(start.runs, oldN) !== this.runAtN;
  }

  private hasRolledBackAck(start: Start): boolean {
    for (const one of this.mine) {
      if (one.confirmedN === undefined) {
        continue;
      }
      if (start.n < one.confirmedN) {
        return true;
      }
      const atConfirmed = doneIdAt(start, one.confirmedN);
      if (atConfirmed !== undefined && atConfirmed !== one.id) {
        return true;
      }
    }
    return false;
  }

  private resetAll(): void {
    this.confirmed.length = 0;
    this.passed.clear();
    this.retired.clear();
    this.ownKinds.clear();
    this.mine = [];
    this.inFlight = undefined;
    this.acknowledged = false;
  }

  private pruneConfirmedBefore(n: number): void {
    this.mine = this.mine.filter((one) => one.confirmedN === undefined || one.confirmedN > n);
    if (this.inFlight && !this.mine.some((one) => one.id === this.inFlight?.id)) {
      this.inFlight = undefined;
      this.acknowledged = false;
    }
  }

  private enqueueOwn(
    answer: Answer,
    beside: Beside | undefined,
    options: MakeOptions | undefined,
  ): void {
    if (!options?.kind) {
      for (const one of this.timeline()) {
        if (one.page === this.page && one.kind === "undo") {
          this.retired.add(one.id);
        }
      }
    }
    const id = `${this.page}:${this.session}:${++this.count}`;
    const undoes = options?.undoes;
    const kind = options?.kind;
    if (kind) {
      this.ownKinds.set(id, kind);
    }
    this.mine.push({
      id,
      changes: doneOf(answer),
      ...(beside && { beside }),
      ...(undoes !== undefined && { undoes }),
      ...(kind && { kind }),
    });
    this.show();
  }

  private reconcileMissed(start: Start, oldN: number): string | undefined {
    if (oldN < coveredSinceOf(start)) {
      this.confirmed.length = 0;
      this.passed.clear();
      this.retired.clear();
      if (this.mine.length > 0) {
        this.ownKinds.clear();
        this.mine = [];
        this.inFlight = undefined;
        this.acknowledged = false;
        return AWAY_TOO_LONG;
      }
      return undefined;
    }
    const missed = (start.moved ?? []).filter((one) => one.n > oldN && one.page !== this.page);
    const maps = missed.map((one) => new Map(Object.entries(one.moved)) as Moved);
    for (const one of this.mine) {
      one.changes = one.changes.map((item) => maps.reduce(follow, item));
      if (one.beside) {
        one.beside = maps.reduce(followBeside, one.beside);
      }
    }
    for (const [index, entry] of missed.entries()) {
      this.pushConfirmed({
        id: `missed:${entry.n}`,
        page: entry.page,
        did: [],
        moved: maps[index] ?? new Map(),
      });
    }
    return undefined;
  }

  private pushConfirmed(entry: HistoryEntry): void {
    this.confirmed.push(entry);
    if (this.confirmed.length > KEEP) {
      this.confirmed.splice(0, this.confirmed.length - KEEP);
    }
  }

  private timeline(): readonly HistoryEntry[] {
    const pending = this.mine.flatMap((one) => (one.live ? [one.live] : []));
    return [...this.confirmed, ...pending];
  }

  private ownActiveIndices(timeline: readonly HistoryEntry[]): readonly number[] {
    const gone = new Set<string>(this.passed);
    for (const one of timeline) {
      if (one.undoes !== undefined) {
        gone.add(one.undoes);
      }
    }
    const ownIndices: number[] = [];
    for (const [index, one] of timeline.entries()) {
      if (one.page === this.page && !gone.has(one.id)) {
        ownIndices.push(index);
      }
    }
    return ownIndices;
  }

  private pickUndoIndex(timeline: readonly HistoryEntry[], isRedo: boolean): number {
    const ownIndices = this.ownActiveIndices(timeline);
    if (!isRedo) {
      for (let k = ownIndices.length - 1; k >= 0; k--) {
        const at = ownIndices[k] as number;
        if (timeline[at]?.kind !== "undo") {
          return at;
        }
      }
      return -1;
    }
    const lastAt = ownIndices.at(-1);
    const lastKind = lastAt === undefined ? undefined : timeline[lastAt]?.kind;
    if (lastKind !== "undo" && lastKind !== "redo") {
      return -1;
    }
    for (let k = ownIndices.length - 1; k >= 0; k--) {
      const at = ownIndices[k] as number;
      const entry = timeline[at];
      if (entry?.kind === "undo" && !this.retired.has(entry.id)) {
        return at;
      }
    }
    return -1;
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
      if (this.alreadyInSure.has(one.id)) {
        one.live = undefined;
        continue;
      }
      const fitted = fit(tree, one.changes, gave);
      const step = change(tree, fitted.changes);
      const fittedBeside = one.beside && followBeside(one.beside, gave);
      const besideBack = snapshotBeside(fittedBeside, this.places, this.notes);
      tree = step.tree;
      moveBesideState(step.moved, this.places, this.notes);
      applyBeside(fittedBeside, this.places, this.notes);
      one.live = {
        id: one.id,
        page: this.page,
        did: step.did,
        moved: step.moved,
        ...(fittedBeside && { beside: fittedBeside }),
        ...(besideBack && { besideBack }),
        ...(one.undoes !== undefined && { undoes: one.undoes }),
        ...(one.kind && { kind: one.kind }),
      };
      if (!this.inFlight) {
        one.changes = doneOf(step);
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
        Boolean(this.inFlight),
    );
    this.shown = tree;
  }
}
