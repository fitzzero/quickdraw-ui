// The server's side of one board: puts strokes in order, carries on seamlessly from `Start`
// after a restart, remembers the last 400 moves and recent ids, and guards held boxes.
export {
  type ActiveNote,
  applyBeside,
  type HistoryEntry,
  moveBesideState,
  normalizeNote,
  planUndo,
  snapshotBeside,
  undoBeside,
  type UndoPlan,
} from "#board/beside";
import {
  type ActiveNote,
  applyBeside,
  type HistoryEntry,
  moveBesideState,
  planUndo,
  snapshotBeside,
  type UndoPlan,
} from "#board/beside";
import { wrongHand, wrongSent } from "#board/check";
import { onePageGone } from "#board/gone";
import { wrongTreeSize } from "#board/limits";
import { signed } from "#board/signed";
import { doneOf, followStep, type Moved, now, type Spot } from "#board/stroke";
import { serverAddedPathsOf, takeRoomChanges } from "#board/transport";
import type { Beside, Hand, MovedStroke, Sent, Start, Stroke, Who } from "#board/wire";
import { entryAt, isIn, nameIn } from "#bones/address";
import { readText, writeText } from "#bones/text";

type Tree = ReturnType<typeof readText>["tree"];

export interface Kept {
  readonly stroke: Stroke;
  readonly did: HistoryEntry["did"];
  readonly moved: Moved;
  /** The drawing before this stroke. */
  readonly before: Tree;
  readonly besideBack?: Beside;
}

interface PriorMoved {
  readonly n: number;
  readonly page: string;
  readonly moved: Moved;
}

interface Held {
  readonly by: Who;
  readonly page: string;
  box: string;
  readonly does: "types" | "carries";
  readonly until?: number;
}

/** What came of a stroke. Without a `stroke`, nothing of it was done. */
interface Answered {
  readonly stroke?: Stroke;
  readonly isTaken?: true;
  readonly wrong: readonly string[];
}

export const KEEP = 400;
export const KEEP_DONE = 48;
const MAX_RUNS = 16;
const HOLD_MS = 4000;
const TAKEN = /is already there/;

export function doneIdAt(start: Start, k: number): string | undefined {
  const list = start.done;
  if (!list || k <= 0 || k > start.n) {
    return undefined;
  }
  const index = list.length - (start.n - k) - 1;
  return index >= 0 ? list[index] : undefined;
}

export function runOf(runs: Start["runs"], k: number): string | undefined {
  if (!runs || runs.length === 0) {
    return undefined;
  }
  if (k === 0) {
    return runs[0]?.[0] === 0 ? runs[0][1] : undefined;
  }
  let found: string | undefined;
  for (const [at, id] of runs) {
    if (at < k) {
      found = id;
    }
  }
  return found;
}

export function coveredSinceOf(start: Start): number {
  if (start.since !== undefined) {
    return start.since;
  }
  if (start.moved !== undefined && start.moved.length > 0) {
    return (start.moved[0]?.n ?? start.n) - 1;
  }
  return start.n;
}

function nextRuns(
  prior: Start["runs"],
  at: number,
  runId: string,
): readonly (readonly [number, string])[] {
  const kept = (prior ?? []).filter(([n]) => n <= at);
  if (kept.length === 0) {
    return [[at, runId]];
  }
  if (kept.length >= 2 && kept.at(-1)?.[0] === at) {
    return [...kept.slice(0, -1), [at, runId]];
  }
  const appended = [...kept, [at, runId] as const];
  if (appended.length <= MAX_RUNS) {
    return appended;
  }
  const first = appended[0] as readonly [number, string];
  return [first, ...appended.slice(-(MAX_RUNS - 1))];
}

function loadPriorMoved(start: Start, sinceN: number): PriorMoved[] {
  const out: PriorMoved[] = [];
  for (const one of start.moved ?? []) {
    const entries = Object.entries(one.moved);
    if (one.n > sinceN && one.n <= start.n && entries.length > 0) {
      out.push({ n: one.n, page: one.page, moved: new Map(entries) });
    }
  }
  return out;
}

function loadPriorDone(start: Start, sinceN: number): Map<string, number> {
  const byId = new Map<string, number>();
  const raw = start.done ?? [];
  const base = start.n - raw.length + 1;
  for (const [index, id] of raw.entries()) {
    const n = base + index;
    if (n > sinceN) {
      byId.set(id, n);
    }
  }
  return byId;
}

/** The server's side of one board: the drawing, the order, who has what in hand. */
export class Room {
  tree: Tree;
  n: number;
  readonly places = new Map<string, readonly [number, number]>();
  readonly notes = new Map<string, ActiveNote>();
  private sinceN: number;
  private readonly priorMoved: PriorMoved[];
  private readonly priorDone: Map<string, number>;
  private readonly runs: readonly (readonly [number, string])[];
  private readonly kept: Kept[] = [];
  private readonly fullDid = new WeakMap<Kept, HistoryEntry["did"]>();
  private readonly busy = new Map<string, Held>();
  private readonly passed = new Set<string>();
  /** What this run has refused, by the number of the stroke. */
  private readonly refusals = new Map<string, Answered>();

  constructor(start: Start = { n: 0, text: "", beside: {} }) {
    this.tree = readText(start.text).tree;
    this.n = start.n;
    const minSince = Math.max(0, start.n - KEEP);
    this.sinceN =
      start.since === undefined ? start.n : Math.min(start.n, Math.max(minSince, start.since));
    this.priorMoved = loadPriorMoved(start, this.sinceN);
    this.priorDone = loadPriorDone(start, this.sinceN);
    this.runs = nextRuns(start.runs, start.n, Math.random().toString(36).slice(2, 8));
    applyBeside(start.beside, this.places, this.notes);
  }

  take(sent: Sent, by: Who, time?: number): Answered {
    const bad = wrongSent(sent);
    if (bad !== undefined) {
      return { wrong: [bad] };
    }
    const already = this.findAlready(sent, by);
    if (already) {
      return { stroke: already, wrong: [] };
    }
    // The same stroke can arrive twice. Whoever was told no has perhaps drawn it anew by now.
    const refused = this.refusals.get(sent.id);
    if (refused) {
      return refused;
    }
    const lost = this.whyLost(sent.at);
    if (lost !== undefined) {
      return { wrong: [lost] };
    }
    const before = this.tree;
    const missed = this.missedMoves(sent.at, sent.page);
    const { answer, held, ...taken } = takeRoomChanges(
      before,
      sent.changes,
      sent.beside,
      missed,
      (box) => this.heldWhy(box, sent.page, time),
    );
    const wrong = [...held, ...answer.wrong.map(({ what }) => what)];
    if (answer.wrong.some(({ what }) => TAKEN.test(what))) {
      return this.refuse(sent, { isTaken: true, wrong });
    }
    // What a hand does in one go belongs together. An agent's lines are each a thing of their own.
    const isWhole = sent.whole || (held.length > 0 && !by.isAgent);
    if (isWhole && wrong.length > 0) {
      return this.refuse(sent, { wrong });
    }
    const tooBig = wrongTreeSize(before, answer.tree, answer.moved);
    if (tooBig !== undefined) {
      return this.refuse(sent, { wrong: [...wrong, tooBig] });
    }
    const beside = by.isAgent ? taken.beside : this.signed(taken.beside, sent, answer);
    const besideBack = snapshotBeside(beside, this.places, this.notes, before);
    const isOther = answer.tree !== before || this.hasBesideChange(beside, by);
    if (!isOther && sent.undoes === undefined) {
      return this.refuse(sent, { wrong });
    }
    return { stroke: this.commit(sent, by, before, answer, beside, besideBack), wrong };
  }

  /** What a person's page says beside the drawing, with nobody's name but their own. */
  private signed(
    beside: Beside | undefined,
    { page, undoes = "" }: Sent,
    { did, moved }: Pick<HistoryEntry, "did" | "moved">,
  ): Beside | undefined {
    if (!beside?.notes) {
      return beside;
    }
    const timeline = this.timeline();
    const at = timeline.findIndex((one) => one.id === undoes && one.page === page);
    const undone = timeline[at];
    const back = undone && planUndo(this.tree, this.places, this.notes, timeline, at).beside;
    const there = new Map(this.notes);
    moveBesideState(moved, new Map(), there);
    const undoing = {
      ...{ timeline, undone, isRefused: this.refusals.has(undoes), back },
      ...{ added: serverAddedPathsOf(did), there },
    };
    return { ...beside, notes: signed(beside.notes, undoing) };
  }

  /** The strokes of this run, as an undo looks at them. */
  private timeline(): HistoryEntry[] {
    return this.kept.map((one) => ({
      id: one.stroke.id,
      page: one.stroke.page,
      did: this.fullDid.get(one) ?? one.did,
      moved: one.moved,
      ...(one.stroke.beside && { beside: one.stroke.beside }),
      ...(one.besideBack && { besideBack: one.besideBack }),
      ...(one.stroke.undoes !== undefined && { undoes: one.stroke.undoes }),
    }));
  }

  /** Why nobody can draw on the board as it was after this stroke. */
  private whyLost(at: number): string | undefined {
    if (at > this.n) {
      return `The board went back to stroke ${this.n}; read the board again first.`;
    }
    return at < this.sinceN
      ? `Too much has changed since stroke ${at}; read the board again first.`
      : undefined;
  }

  private refuse({ id }: Sent, why: Answered): Answered {
    this.refusals.set(id, why);
    const [oldest] = this.refusals.keys();
    if (this.refusals.size > KEEP && oldest !== undefined) {
      this.refusals.delete(oldest);
    }
    return why;
  }

  hold(hand: Hand, by: Who, page = by.id, time?: number): void {
    if (wrongHand(hand) !== undefined) {
      return;
    }
    if (hand.box === undefined || (hand.does !== "types" && hand.does !== "carries")) {
      this.busy.delete(page);
      return;
    }
    this.busy.set(page, {
      by,
      page,
      box: hand.box,
      does: hand.does,
      ...(time !== undefined && { until: time + HOLD_MS }),
    });
  }

  /** Releases anything this page held when it leaves the board. */
  leave(page: string): void {
    this.busy.delete(page);
  }

  /** The strokes kept in this run after `n`, each with its sentences. */
  since(n: number, page?: string): readonly Kept[] {
    return this.kept.filter(
      ({ stroke }) => stroke.n > n && (page === undefined || stroke.page !== page),
    );
  }

  /** Where a pin known at stroke `n` stands now, or which stroke removed its box. */
  follow(spot: Spot | string, n: number): Spot {
    let here: Spot = typeof spot === "string" ? { on: spot } : spot;
    for (const one of this.priorMoved) {
      if (one.n > n) {
        here = followStep(here, one.moved);
      }
    }
    for (const one of this.kept) {
      if (one.stroke.n > n) {
        here = followStep(here, {
          id: one.stroke.id,
          ...(one.stroke.undoes !== undefined && { undoes: one.stroke.undoes }),
          did: this.fullDid.get(one) ?? one.did,
          moved: one.moved,
        });
      }
    }
    return "on" in here && !entryAt(this.tree, here.on) ? { box: here.on, part: "" } : here;
  }

  /**
   * From which run of the server stroke `n` is, or `undefined` when nobody knows any more. After a crash, the
   * same number can stand for another stroke, and then its run is another one.
   */
  runAt(n: number): string | undefined {
    return n > this.n ? undefined : runOf(this.runs, n);
  }

  /** The drawing at stroke `n`, or `undefined` when before this run or older than 400 strokes. */
  treeAt(n: number): Tree | undefined {
    return n === this.n ? this.tree : this.kept.find(({ stroke }) => stroke.n === n + 1)?.before;
  }

  beside(): Beside {
    return {
      places: Object.fromEntries([...this.places].map(([path, [x, y]]) => [path, [x, y] as const])),
      notes: [...this.notes.values()].map((note) => ({
        ...note,
        ...(note.at && { at: [note.at[0], note.at[1]] as const }),
      })),
    };
  }

  start(): Start {
    const moved: MovedStroke[] = [
      ...this.priorMoved.map((one) => ({
        n: one.n,
        page: one.page,
        moved: Object.fromEntries(one.moved),
      })),
      ...this.kept.flatMap(({ stroke, moved: map }) =>
        map.size === 0 ? [] : [{ n: stroke.n, page: stroke.page, moved: Object.fromEntries(map) }],
      ),
    ];
    const done = [...this.priorDone.keys(), ...this.kept.map(({ stroke }) => stroke.id)].slice(
      -KEEP_DONE,
    );
    return {
      n: this.n,
      text: writeText(this.tree),
      beside: this.beside(),
      since: this.sinceN,
      moved,
      done,
      runs: this.runs,
    };
  }

  /** What takes back this page's last stroke from this run that still stands, passing over no-ops. */
  undo(page: string): UndoPlan | undefined {
    const timeline = this.timeline();
    const depth = new Map<string, number>();
    const gone = new Set<string>(this.passed);
    for (const one of timeline) {
      if (one.undoes !== undefined) {
        gone.add(one.undoes);
      }
      const prev = one.undoes === undefined ? -1 : (depth.get(one.undoes) ?? 0);
      depth.set(one.id, prev + 1);
    }
    for (let at = timeline.length - 1; at >= 0; at--) {
      const entry = timeline[at];
      if (
        !entry ||
        entry.page !== page ||
        gone.has(entry.id) ||
        (depth.get(entry.id) ?? 0) % 2 !== 0
      ) {
        continue;
      }
      const plan = planUndo(this.tree, this.places, this.notes, timeline, at);
      if (plan.changes.length === 0 && !plan.beside) {
        this.passed.add(entry.id);
        if (plan.stays.length === 0) {
          continue;
        }
      }
      return plan;
    }
    return undefined;
  }

  private findAlready(sent: Sent, by: Who): Stroke | undefined {
    const kept = this.kept.find(({ stroke }) => stroke.id === sent.id);
    if (kept) {
      return kept.stroke;
    }
    const priorN = this.priorDone.get(sent.id);
    if (priorN === undefined) {
      return undefined;
    }
    return {
      n: priorN,
      id: sent.id,
      page: sent.page,
      by,
      changes: [],
      ...(sent.beside && { beside: sent.beside }),
      ...(sent.undoes !== undefined && { undoes: sent.undoes }),
    };
  }

  private missedMoves(at: number, page: string): readonly Moved[] {
    const fromPrior = this.priorMoved
      .filter((one) => one.n > at && one.page !== page)
      .map((one) => one.moved);
    const fromKept = this.since(at, page).map(({ moved }) => moved);
    return [...fromPrior, ...fromKept];
  }

  private commit(
    sent: Sent,
    by: Who,
    before: Tree,
    answer: ReturnType<typeof takeRoomChanges>["answer"],
    beside: Beside | undefined,
    besideBack: Beside | undefined,
  ): Stroke {
    this.tree = answer.tree;
    moveBesideState(answer.moved, this.places, this.notes);
    for (const one of this.busy.values()) {
      one.box = now(one.box, answer.moved);
    }
    applyBeside(beside, this.places, this.notes, by);
    const stroke: Stroke = {
      n: ++this.n,
      id: sent.id,
      page: sent.page,
      by,
      changes: doneOf(answer),
      ...(beside && { beside }),
      ...(sent.undoes !== undefined && { undoes: sent.undoes }),
    };
    const shownDid =
      sent.undoes === undefined ? onePageGone(before, answer.tree, answer.did) : answer.did;
    const kept: Kept = {
      stroke,
      did: shownDid,
      moved: answer.moved,
      before,
      ...(besideBack && { besideBack }),
    };
    if (shownDid !== answer.did) {
      this.fullDid.set(kept, answer.did);
    }
    this.kept.push(kept);
    this.trimWindow();
    return stroke;
  }

  private trimWindow(): void {
    if (this.kept.length > KEEP) {
      this.kept.splice(0, this.kept.length - KEEP);
    }
    if (this.n - this.sinceN > KEEP) {
      this.sinceN = this.n - KEEP;
    }
    while (this.priorMoved[0] !== undefined && this.priorMoved[0].n <= this.sinceN) {
      this.priorMoved.shift();
    }
    for (const [id, n] of this.priorDone) {
      if (n <= this.sinceN) {
        this.priorDone.delete(id);
      } else {
        break;
      }
    }
  }

  private heldWhy(path: string, senderPage: string, time?: number): string | undefined {
    for (const [heldPage, one] of this.busy) {
      if (one.until !== undefined && time !== undefined && one.until <= time) {
        this.busy.delete(heldPage);
        continue;
      }
      if (heldPage !== senderPage && (isIn(one.box, path) || isIn(path, one.box))) {
        const action = one.does === "types" ? "is typing in" : "is carrying";
        return `${one.by.name} ${action} ${nameIn(one.box)} right now`;
      }
    }
    return undefined;
  }

  private hasBesideChange(beside: Beside | undefined, by: Who): boolean {
    if (!beside) {
      return false;
    }
    const places = new Map(this.places);
    const notes = new Map(this.notes);
    return applyBeside(beside, places, notes, by);
  }
}
