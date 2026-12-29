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
  besideThen,
  type HistoryEntry,
  moveBesideState,
  planUndo,
  snapshotBeside,
  type UndoPlan,
} from "#board/beside";
import { knownHand, wrongSent } from "#board/check";
import { whyHeld } from "#board/held";
import { type BoardSize, followSize, sizeOf, wrongSize } from "#board/limits";
import {
  followInRoom,
  forgetOld,
  keptOf,
  letGo,
  type MovedBy,
  movedIn,
  movedSaid,
  type Own,
  sizeBefore,
  type Tree,
  undoingOf,
  weightOf,
  weightOfKept,
} from "#board/room-follow";
import { owned, signed } from "#board/signed";
import { type Done, doneIn, doneSaid, keyOf, type Read, readStored, stored } from "#board/stored";
import { doneOf, type Moved, now, type Spot } from "#board/stroke";
import { isAboutGone, serverAddedPathsOf, takeRoomChanges } from "#board/transport";
import type { Answer, Beside, Hand, Sent, Start, Stroke, Who } from "#board/wire";

export interface Kept {
  readonly stroke: Stroke;
  readonly did: HistoryEntry["did"];
  /** What one tells somebody of this stroke when that is shorter than its steps. */
  readonly says?: readonly string[];
  /** The topmost boxes that it has moved. `now` finds all others by these. */
  readonly moved: Moved;
  /** The drawing before this stroke. The oldest ones don't have it any more when all of them take too much `memory`. */
  readonly before?: Tree;
  readonly besideBack?: Beside;
}

interface Held {
  readonly by: Who;
  readonly page: string;
  box: string;
  readonly does: "types" | "carries";
  readonly until: number;
}

/** What came of a stroke. Without a `stroke`, nothing of it was done. A server hands on all of the rest. */
export interface Answered extends Omit<Answer, "n"> {
  readonly stroke?: Stroke;
}

export const KEEP = 400;
export const KEEP_DONE = 48;
const HOLD_MS = 4000;
const TAKEN = /is already there/;
const TOO_LONG = "That's too much in one go, so nothing of it is done. Do it in parts.";
type Taken = ReturnType<typeof takeRoomChanges>;
/** What couldn't be done: in sentences for people and agents, and what a page has to know of that. */
function whyNot({ held, answer: { wrong }, isLate }: Taken): Omit<Answered, "stroke"> {
  const all = isLate ? [TOO_LONG] : [...held, ...wrong.map(({ what }) => what)];
  // Whoever holds a box can also keep a name from getting free. That's no reason to send the same once more.
  const isTaken = held.length === 0 && wrong.some(({ what }) => TAKEN.test(what));
  const isGone = !isTaken && all.length > 0 && all.every(isAboutGone);
  return { ...(isTaken && { isTaken }), ...(isGone && { isGone }), wrong: all };
}
/** What a hand does in one go belongs together. An agent's lines are each a thing of their own. */
const isAllOrNone = ({ held, isLate }: Taken, { whole }: Sent, { isAgent }: Who): boolean =>
  isLate === true || whole === true || (held.length > 0 && !isAgent);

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

/**
 * All runs from which a page can still come back, and the one that begins now. `since` is the oldest stroke for that. Whoever
 * comes from before it reads the board anew, and has to hear nothing of another run.
 */
function nextRuns(
  prior: Start["runs"],
  at: number,
  since: number,
  runId: string,
): readonly (readonly [number, string])[] {
  const kept = (prior ?? []).filter(([n]) => n <= at);
  if (kept.length === 0) {
    return [[at, runId]];
  }
  if (kept.length >= 2 && kept.at(-1)?.[0] === at) {
    return [...kept.slice(0, -1), [at, runId]];
  }
  const all = [...kept, [at, runId] as const];
  return all.filter((_, k) => (all[k + 1]?.[0] ?? Infinity) >= since);
}

/** The server's side of one board: the drawing, the order, who has what in hand. */
export class Room {
  tree: Tree;
  n: number;
  /**
   * What it couldn't read of the board that it began with, although no newer version has written it. Mostly somebody has
   * changed the text by hand. What stands beside the drawing has no lines, so that's line 0.
   */
  readonly wrong: Read["wrong"];
  readonly places = new Map<string, readonly [number, number]>();
  readonly notes = new Map<string, ActiveNote>();
  private sinceN: number;
  private readonly priorMoved: MovedBy[];
  private priorDone: readonly Done[];
  private readonly runs: readonly (readonly [number, string])[];
  private readonly kept: Own[] = [];
  /** How large the board is right now. */
  private size: BoardSize;
  private readonly busy = new Map<string, Held>();
  private readonly passed = new Set<string>();
  /** Old drawings that somebody has looked at. What was worked out for them goes with the next stroke. */
  private readonly lent = new Set<Tree>();
  /** What this run has refused, by `keyOf` the stroke. */
  private readonly refusals = new Map<string, Answered>();
  /** The board as it came. All that counts of it here is what nobody could read. */
  private readonly came: Read;
  private readonly now: () => number;
  /**
   * So many milliseconds one stroke may take. After that it's refused, and nothing of it is done, because nobody else gets an
   * answer from this server meanwhile. With much less, a large page refuses what somebody has honestly drawn.
   */
  patience = 1000;
  /**
   * So many bytes the drawings from before the last strokes may take, roughly. After that, the oldest strokes let go of theirs,
   * and of nothing else: whoever was away still comes back, and one can still take each of them back. That's enough for all
   * 400 on a page as large as one can be, and about as much as a large board itself takes.
   */
  memory = 16_000_000;

  /**
   * Begins with a board as `start()` has said it. When a newer version has written that, it throws a `NewerBoard`. `clock`
   * says milliseconds, as `Date.now` does: nobody holds a box for long when their page says nothing any more.
   */
  constructor(start: Start = { n: 0, text: "", beside: {} }, clock: () => number) {
    this.came = readStored(start);
    ({ tree: this.tree, wrong: this.wrong } = this.came);
    this.now = clock;
    this.n = start.n;
    const minSince = Math.max(0, start.n - KEEP);
    this.sinceN =
      start.since === undefined ? start.n : Math.min(start.n, Math.max(minSince, start.since));
    this.priorMoved = movedIn(start, this.sinceN);
    this.priorDone = doneIn(start).filter(({ n }) => n > this.sinceN);
    const run = Math.random().toString(36).slice(2, 8);
    this.runs = nextRuns(start.runs, start.n, this.sinceN, run);
    applyBeside(start.beside, this.places, this.notes);
    this.size = sizeOf(this.tree, this);
  }

  /** Does a stroke, or says why not. */
  take(sent: Sent, by: Who): Answered {
    const bad = wrongSent(sent);
    if (bad !== undefined) {
      return { wrong: [bad] };
    }
    const said = this.saidTo(sent, by);
    if (said) {
      return said;
    }
    const { back, wrong = this.whyLost(sent.at) } = undoingOf(this.kept, sent);
    if (wrong !== undefined) {
      return { wrong: [wrong] };
    }
    const [before, time] = [this.tree, this.now()];
    const missed = this.missedMoves(sent.at, sent.page);
    const taken = takeRoomChanges(
      before,
      sent.changes,
      sent.beside,
      missed,
      (box) => this.heldWhy(box, sent.page, time),
      () => !back && this.now() - time > this.patience,
    );
    const { answer } = taken;
    const why = whyNot(taken);
    if (why.isTaken || (why.wrong.length > 0 && isAllOrNone(taken, sent, by))) {
      return this.refuse(sent, why);
    }
    const beside = this.signed(taken.beside, sent, by, answer);
    const next = besideThen(this, answer.moved, beside, by);
    const size = sizeOf(answer.tree, next);
    const had = back ? [sizeBefore(back, this.kept, answer.moved)] : [];
    const tooBig = wrongSize(size, followSize(this.size, answer.moved), ...had);
    if (tooBig !== undefined) {
      return this.refuse(sent, { wrong: [...why.wrong, tooBig] });
    }
    const besideBack = snapshotBeside(beside, this.places, this.notes, before);
    const isOther = answer.tree !== before || next.isOther;
    if (!isOther && sent.undoes === undefined) {
      return this.refuse(sent, why);
    }
    return { stroke: this.commit(sent, by, { before, size }, answer, beside, besideBack), ...why };
  }

  /** The same stroke can arrive twice. Whoever was told no has perhaps drawn it anew by now. */
  private saidTo(sent: Sent, by: Who): Answered | undefined {
    const stroke = this.findAlready(sent, by);
    return stroke ? { stroke, wrong: [] } : this.refusals.get(keyOf(sent));
  }

  /** What a stroke says beside the drawing, with the right names. */
  private signed(
    beside: Beside | undefined,
    { page, undoes = "" }: Sent,
    { isAgent }: Who,
    { did, moved }: Pick<HistoryEntry, "did" | "moved">,
  ): Beside | undefined {
    if (!beside?.notes) {
      return beside;
    }
    if (isAgent) {
      return { ...beside, notes: owned(beside.notes, this.notes) };
    }
    const timeline = this.timeline();
    const at = timeline.findIndex((one) => one.id === undoes && one.page === page);
    const undone = timeline[at];
    const back = undone && planUndo(this.tree, this.places, this.notes, timeline, at).beside;
    const there = new Map(this.notes);
    moveBesideState(moved, new Map(), there);
    const undoing = {
      ...{ timeline, undone, isRefused: this.refusals.has(keyOf({ page, id: undoes })), back },
      ...{ added: serverAddedPathsOf(did), there },
    };
    return { ...beside, notes: signed(beside.notes, undoing) };
  }

  /** The strokes of this run, as an undo looks at them. */
  private timeline(): HistoryEntry[] {
    return this.kept.map((one) => ({
      id: one.stroke.id,
      page: one.stroke.page,
      did: one.did,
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

  private refuse(sent: Sent, why: Answered): Answered {
    this.refusals.set(keyOf(sent), why);
    const [oldest] = this.refusals.keys();
    if (this.refusals.size > KEEP && oldest !== undefined) {
      this.refusals.delete(oldest);
    }
    return why;
  }

  /**
   * Hears what a hand does, and gives back what the others may hear of it: all that this version knows, or nothing when it
   * isn't a hand.
   */
  hold(hand: Hand, by: Who, page = by.id): Hand | undefined {
    const known = knownHand(hand);
    const { box, does } = known ?? {};
    if (box !== undefined && (does === "types" || does === "carries")) {
      this.busy.set(page, { by, page, box, does, until: this.now() + HOLD_MS });
    } else if (known) {
      this.busy.delete(page);
    }
    return known;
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
    return followInRoom(this.tree, this.priorMoved, this.kept, spot, n);
  }

  /**
   * From which run of the server stroke `n` is, or `undefined` when nobody knows any more. After a crash, the
   * same number can stand for another stroke, and then its run is another one.
   */
  runAt(n: number): string | undefined {
    return n > this.n ? undefined : runOf(this.runs, n);
  }

  /** What this board takes in memory right now, with all that its last strokes keep: roughly, and in bytes. */
  get weight(): number {
    return Math.round(weightOf(this.tree, this) + weightOfKept(this.kept));
  }

  /**
   * The drawing at stroke `n`, or `undefined` when nobody has it any more: it's from before this run, older than 400 strokes, or
   * had to make room for others (`memory`).
   */
  treeAt(n: number): Tree | undefined {
    const old = this.kept.find(({ stroke }) => stroke.n === n + 1)?.before;
    if (old) {
      this.lent.add(old);
    }
    return n === this.n ? this.tree : old;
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

  /** The whole board as plain data, for whoever comes, and to keep. */
  start(): Start {
    const moved = [
      ...this.priorMoved,
      ...this.kept.map((one) => ({ n: one.stroke.n, page: one.stroke.page, moved: one.moved })),
    ];
    const done = [...this.priorDone, ...this.kept.map(({ stroke }) => stroke)].slice(-KEEP_DONE);
    return {
      n: this.n,
      ...stored(this.tree, this.came),
      beside: this.beside(),
      ...movedSaid(moved, this.sinceN),
      ...doneSaid(done),
      runs: this.runs,
    };
  }

  /** What takes back this page's last stroke from this run that still stands, passing over no-ops. */
  undo(page: string): UndoPlan | undefined {
    const timeline = this.timeline();
    const depth = new Map<string, number>();
    const gone = new Set<string>();
    for (const one of timeline.filter((own) => own.page === page)) {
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
        this.passed.has(keyOf(entry)) ||
        (depth.get(entry.id) ?? 0) % 2 !== 0
      ) {
        continue;
      }
      const plan = planUndo(this.tree, this.places, this.notes, timeline, at);
      if (plan.changes.length === 0 && !plan.beside) {
        this.passed.add(keyOf(entry));
        if (plan.stays.length === 0) {
          continue;
        }
      }
      return plan;
    }
    return undefined;
  }

  private findAlready(sent: Sent, by: Who): Stroke | undefined {
    // An older version hasn't stored the page. Then the id alone has to do.
    const isIt = ({ id, page = sent.page }: Pick<Done, "id"> & Partial<Done>): boolean =>
      id === sent.id && page === sent.page;
    const kept = this.kept.find(({ stroke }) => isIt(stroke));
    if (kept) {
      return kept.stroke;
    }
    const prior = this.priorDone.find(isIt);
    if (!prior) {
      return undefined;
    }
    return {
      n: prior.n,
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
    { before, size }: { readonly before: Tree; readonly size: BoardSize },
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
    this.kept.push(keptOf(stroke, { before, size: this.size }, answer, besideBack));
    this.size = size;
    this.lent.add(before).forEach((old) => forgetOld(old, this.tree));
    this.lent.clear();
    this.trimWindow();
    return stroke;
  }

  private trimWindow(): void {
    if (this.kept.length > KEEP) {
      this.kept.splice(0, this.kept.length - KEEP);
    }
    letGo(this.kept, this.memory);
    if (this.n - this.sinceN > KEEP) {
      this.sinceN = this.n - KEEP;
    }
    while (this.priorMoved[0] !== undefined && this.priorMoved[0].n <= this.sinceN) {
      this.priorMoved.shift();
    }
    this.priorDone = this.priorDone.filter(({ n }) => n > this.sinceN);
  }

  private heldWhy(path: string, senderPage: string, time: number): string | undefined {
    for (const [heldPage, one] of this.busy) {
      if (one.until <= time) {
        this.busy.delete(heldPage);
        continue;
      }
      const why = heldPage === senderPage ? undefined : whyHeld(one.by, one, path);
      if (why !== undefined) {
        return why;
      }
    }
    return undefined;
  }
}
