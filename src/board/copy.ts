// A page's side of one board: shows its own strokes at once on top of what the server has
// confirmed, carries waiting addresses across own and foreign moves, notices a board that went
// back after a crash, and skips replaying waiting strokes when the server matched `shown`.
import {
  type ActiveNote,
  applyBeside,
  besideAfter,
  copyBesideMaps,
  type HistoryEntry,
  makeHistoryEntry,
  moveBesideState,
  pickUndoIndex,
  planUndo,
  snapshotBeside,
  type Undone,
} from "#board/beside";
import { wrongMake } from "#board/check";
import { fit } from "#board/fit";
import { refusedAnswer, wrongTreeSize } from "#board/limits";
import { doneOf, followBeside, type Moved, now } from "#board/stroke";
import {
  type AppliedStep,
  AWAY_TOO_LONG,
  coveredSinceOf,
  didBoardGoBack,
  doneIdAt,
  EMPTY_TREE,
  KEEP,
  lostBoxSentence,
  missingAddNotice,
  type Pending,
  type PriorStep,
  planOpenReconcile,
  readStartTree,
  rememberIds,
  replayPendingUnit,
  runOf,
  sameAsShownHead,
  seedFromConfirmed,
  sentOf,
  trackedOfDid,
  transportAt,
  tryFastForeignHear,
  WENT_BACK,
} from "#board/sync";
import type { Beside, Sent, Start, Stroke } from "#board/wire";
import type { Change } from "#bones/act";
import { type Answer, change } from "#bones/change";

type Tree = Answer["tree"];

type MakeOptions = Pick<Pending, "undoes" | "kind" | "whole"> & { readonly isExact?: boolean };

const isStill = (path: string): string => path;

/** A page's local view of a shared board. */
export class Copy {
  readonly page: string;
  /** What the server has confirmed. */
  sure: Tree = EMPTY_TREE;
  /** What this page sees right now, with its own waiting strokes on top. */
  shown: Tree = EMPTY_TREE;
  n = 0;
  /** Waiting strokes of this page. Only the first one may be on its way. */
  mine: Pending[] = [];
  /** How many waiting strokes have had to be done again on top of a new board state. */
  replayed = 0;
  readonly places = new Map<string, readonly [number, number]>();
  readonly notes = new Map<string, ActiveNote>();

  private readonly surePlaces = new Map<string, readonly [number, number]>();
  private readonly sureNotes = new Map<string, ActiveNote>();
  private readonly confirmed: HistoryEntry[] = [];
  private readonly alreadyInSure = new Set<string>();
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
  /** What others have moved since the last stroke went. */
  private readonly movedSince: Moved[] = [];
  private waitAfterTaken: number | undefined;
  private lastGave: Moved = new Map();
  private came: (path: string) => string = isStill;
  private count = 0;

  constructor(page: string, start: Start | Tree = EMPTY_TREE, n = 0) {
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
    this.came = isStill;
    const wasOpened = this.opened;
    const oldN = this.n;
    const rolledBack =
      wasOpened && didBoardGoBack(start, oldN, this.lastId, this.runAtN, this.mine);
    this.opened = true;
    this.sure = readStartTree(start);
    this.n = start.n;
    this.lastId = doneIdAt(start, start.n);
    this.runAtN = runOf(start.runs, start.n);
    this.liveRun = start.runs?.at(-1)?.[1];
    this.surePlaces.clear();
    this.sureNotes.clear();
    applyBeside(start.beside, this.surePlaces, this.sureNotes);
    this.waitAfterTaken = undefined;

    if (rolledBack) {
      this.resetAll();
      rememberIds(this.alreadyInSure, start.done);
      this.syncShownToSure();
      return WENT_BACK;
    }
    if (wasOpened) {
      return this.reconcileOpen(start, oldN);
    }
    rememberIds(this.alreadyInSure, start.done);
    return this.reconcile([], [], []);
  }

  /** Where a box from the last `make` landed when a taken name got the next number. */
  whereIs(path: string): string {
    return now(path, this.lastGave);
  }

  /**
   * Where a box is now that stood here in `shown` before the last thing came from the server: a stroke, an
   * answer or the whole board. For one that is gone, there is nothing at that address any more.
   */
  whereNow(path: string): string {
    return this.came(path);
  }

  /** Performs one local stroke at once and queues it as its own unit for the server. */
  make(changes: readonly Change[], beside?: Beside, options: MakeOptions = {}): Answer {
    const before = this.shown;
    const bad = wrongMake(changes, beside, options.undoes);
    if (bad !== undefined) {
      this.lastGave = new Map();
      return refusedAnswer(before, [{ line: 1, what: bad }]);
    }
    const gave = new Map<string, string>();
    const fitted = options.isExact ? { changes, wrong: [] } : fit(before, changes, gave);
    const done = change(before, fitted.changes);
    const answer = { ...done, wrong: [...fitted.wrong, ...done.wrong] };
    const tooBig = wrongTreeSize(before, answer.tree, answer.moved);
    if (tooBig !== undefined || (options.whole && answer.wrong.length > 0)) {
      this.lastGave = new Map();
      const more = tooBig === undefined ? [] : [{ line: 1, what: tooBig }];
      return refusedAnswer(before, [...answer.wrong, ...more]);
    }
    this.lastGave = gave;
    const nextBeside = beside && besideAfter(followBeside(beside, gave), changes, answer.tree);
    const besideBack = snapshotBeside(nextBeside, this.places, this.notes);
    this.shown = answer.tree;
    moveBesideState(answer.moved, this.places, this.notes);
    const changedBeside = applyBeside(nextBeside, this.places, this.notes);
    if (answer.tree !== before || changedBeside || options.undoes !== undefined) {
      this.enqueueOwn(answer, nextBeside, besideBack, options);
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
    const sent = sentOf(head, this.page, this.n);
    this.inFlight = sent;
    this.acknowledged = false;
    this.movedSince.length = 0;
    return sent;
  }

  /** The exact stroke still awaiting an answer, for resending with the same `id` on timeout. */
  retry(): Sent | undefined {
    return this.acknowledged ? undefined : this.inFlight;
  }

  /** Applies the next stroke in the server's order and records what the server actually did. */
  hear(stroke: Stroke): string | undefined {
    this.came = isStill;
    if (stroke.n <= this.n) {
      if (stroke.page === this.page) {
        const popped = this.popMineById(stroke.id);
        return popped ? this.reconcile([], [], []) : undefined;
      }
      return undefined;
    }
    if (stroke.n !== this.n + 1) {
      throw new Error(`stroke ${stroke.n} arrived after ${this.n}`);
    }
    const oldSure = this.sure;
    const answer = change(oldSure, stroke.changes);
    if (answer.wrong.length > 0) {
      throw new Error(`stroke ${stroke.n} can't be repeated: ${answer.wrong[0]?.what}`);
    }
    this.applyConfirmedToSure(stroke, answer);
    if (stroke.page === this.page) {
      return this.hearOwnConfirmed(stroke, answer);
    }
    if (answer.moved.size > 0) {
      this.movedSince.push(answer.moved);
    }
    const patched = tryFastForeignHear(
      oldSure,
      this.sure,
      answer.moved,
      stroke,
      this.mine,
      this.alreadyInSure,
      this.shown,
    );
    if (patched) {
      this.shown = patched;
      this.came = (path) => now(path, answer.moved);
      return undefined;
    }
    return this.reconcile([answer.moved], [], []);
  }

  /** Handles the answer to `send(sent)`, including a retried stroke already in `sure`. */
  ack(
    id: string,
    reply: { readonly n?: number; readonly isTaken?: true; readonly wrong: readonly string[] },
  ): string | undefined {
    this.came = isStill;
    if (reply.isTaken) {
      return this.refused(id, true);
    }
    if (reply.n === undefined) {
      const target = this.mine.find((one) => one.id === id);
      const fallback = missingAddNotice(reply.wrong, target?.tracked);
      return this.refused(id, false) ?? fallback;
    }
    if (reply.n <= this.n) {
      const popped = this.popMineById(id);
      return popped ? this.reconcile([], [], []) : undefined;
    }
    const found = this.mine.find((one) => one.id === id);
    if (found) {
      found.confirmedN = reply.n;
    }
    if (this.inFlight?.id === id) {
      this.acknowledged = true;
    }
    return undefined;
  }

  /** Nothing of this stroke was done. When a name was taken, it goes again with the next free name. */
  refused(id: string, isTaken: boolean): string | undefined {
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
      return this.reconcile([], [], []);
    }
    this.ownKinds.delete(id);
    const removed = this.popMineById(id);
    const priors = removed ? removed.tracked.map((t) => t.prior) : [];
    const applied: AppliedStep[] = priors.map(() => ({}));
    return this.reconcile([], priors, applied);
  }

  /** Whether there is something that this page could take back, or do again. */
  canUndo(isRedo = false): boolean {
    return pickUndoIndex(this.timeline(), this.page, this.passed, this.retired, isRedo) >= 0;
  }

  /** Takes back this page's last stroke (or redoes the last undo), passing over no-ops. */
  undo(isRedo = false): Undone {
    for (;;) {
      const timeline = this.timeline();
      const at = pickUndoIndex(timeline, this.page, this.passed, this.retired, isRedo);
      if (at === -1) {
        return { did: false, stays: [] };
      }
      const target = timeline[at] as HistoryEntry;
      const plan = planUndo(this.shown, this.places, this.notes, timeline, at);
      if (plan.changes.length === 0 && !plan.beside) {
        this.passed.add(target.id);
        if (plan.stays.length === 0) {
          continue;
        }
        return { did: false, stays: plan.stays };
      }
      const kind: "undo" | "redo" = isRedo ? "redo" : "undo";
      const { undoes, stays } = plan;
      const { moved } = this.make(plan.changes, plan.beside, { undoes, isExact: true, kind });
      return { did: true, stays, ...(moved.size > 0 && { moved }) };
    }
  }

  private applyConfirmedToSure(stroke: Stroke, answer: Answer): void {
    const besideBack = snapshotBeside(stroke.beside, this.surePlaces, this.sureNotes);
    this.sure = answer.tree;
    this.n = stroke.n;
    this.lastId = stroke.id;
    rememberIds(this.alreadyInSure, [stroke.id]);
    if (this.liveRun !== undefined) {
      this.runAtN = this.liveRun;
    }
    moveBesideState(answer.moved, this.surePlaces, this.sureNotes);
    applyBeside(stroke.beside, this.surePlaces, this.sureNotes, stroke.by);
    const kind = this.ownKinds.get(stroke.id);
    this.ownKinds.delete(stroke.id);
    this.pushConfirmed(
      makeHistoryEntry(
        stroke.id,
        stroke.page,
        answer.did,
        answer.moved,
        stroke.beside,
        besideBack,
        stroke.undoes,
        kind,
      ),
    );
  }

  private hearOwnConfirmed(stroke: Stroke, answer: Answer): string | undefined {
    if (sameAsShownHead(this.mine[0], stroke)) {
      const beforeCount = this.mine.length;
      this.popMineById(stroke.id);
      if (this.mine.length === 0) {
        this.syncShownToSure();
        return undefined;
      }
      if (this.mine.length === beforeCount - 1) {
        return undefined;
      }
    }
    const confirmedOwn = this.popMineById(stroke.id);
    if (!confirmedOwn) {
      return this.reconcile([answer.moved], [], []);
    }
    const { priors, applied } = seedFromConfirmed(confirmedOwn.tracked, answer.did);
    return this.reconcile([answer.moved], priors, applied);
  }

  private resetAll(): void {
    this.confirmed.length = 0;
    this.alreadyInSure.clear();
    this.passed.clear();
    this.retired.clear();
    this.ownKinds.clear();
    this.mine = [];
    this.inFlight = undefined;
    this.acknowledged = false;
  }

  private syncShownToSure(): void {
    this.shown = this.sure;
    copyBesideMaps(this.surePlaces, this.sureNotes, this.places, this.notes);
  }

  private popMineById(id: string): Pending | undefined {
    const idx = this.mine.findIndex((one) => one.id === id);
    if (idx === -1) {
      return undefined;
    }
    const [removed] = this.mine.splice(idx, 1);
    if (this.inFlight?.id === id) {
      this.inFlight = undefined;
      this.acknowledged = false;
    }
    this.mine = this.mine.filter((one) => one.confirmedN === undefined || one.confirmedN > this.n);
    return removed;
  }

  private retireUndos(): void {
    for (const one of this.timeline()) {
      if (one.page === this.page && one.kind === "undo") {
        this.retired.add(one.id);
      }
    }
  }

  private enqueueOwn(
    answer: Answer,
    beside: Beside | undefined,
    besideBack: Beside | undefined,
    { isExact: _isExact, ...options }: MakeOptions,
  ): void {
    const { undoes, kind } = options;
    const id = `${this.page}:${this.session}:${++this.count}`;
    if (kind) {
      this.ownKinds.set(id, kind);
    } else {
      this.retireUndos();
    }
    this.mine.push({
      id,
      changes: doneOf(answer),
      tracked: trackedOfDid(answer.did),
      ...(beside && { beside }),
      ...options,
      live: makeHistoryEntry(
        id,
        this.page,
        answer.did,
        answer.moved,
        beside,
        besideBack,
        undoes,
        kind,
      ),
    });
  }

  private reconcileOpen(start: Start, oldN: number): string | undefined {
    if (oldN < coveredSinceOf(start)) {
      const hadWaiting = this.mine.length > 0;
      this.resetAll();
      rememberIds(this.alreadyInSure, start.done);
      this.syncShownToSure();
      return hadWaiting ? AWAY_TOO_LONG : undefined;
    }
    const plan = planOpenReconcile(
      start,
      oldN,
      this.page,
      this.alreadyInSure,
      { sent: this.inFlight, isAnswered: this.acknowledged, since: this.movedSince },
      this.mine,
      (id) => this.popMineById(id),
    );
    rememberIds(this.alreadyInSure, start.done);
    this.movedSince.push(...plan.foreignMoved.map(({ moved }) => moved));
    for (const one of plan.foreignMoved) {
      this.pushConfirmed({ id: `missed:${one.n}`, page: one.page, did: [], moved: one.moved });
    }
    return this.reconcile(plan.external, plan.seedPriors, plan.seedApplied);
  }

  private reconcile(
    external: readonly Moved[],
    seedPriors: readonly (PriorStep | undefined)[],
    seedApplied: readonly AppliedStep[],
  ): string | undefined {
    const priors: (PriorStep | undefined)[] = [...seedPriors];
    const applied: AppliedStep[] = [...seedApplied];
    const sureStepsCount = seedApplied.length;
    // Back through what waited here, along with what others did, and forward through what still waits.
    this.came = (path) =>
      transportAt(priors.length, path, priors, external, applied, sureStepsCount);
    if (this.mine.length === 0) {
      this.syncShownToSure();
      return undefined;
    }
    const lostContainers: string[] = [];
    let why: string | undefined;

    let tree = this.sure;
    copyBesideMaps(this.surePlaces, this.sureNotes, this.places, this.notes);

    for (const one of this.mine) {
      if (this.alreadyInSure.has(one.id)) {
        one.live = undefined;
        continue;
      }
      this.replayed += 1;
      const replayed = replayPendingUnit(
        tree,
        one,
        priors,
        applied,
        external,
        sureStepsCount,
        lostContainers,
      );
      const { unit } = replayed;
      const besideBack = snapshotBeside(unit.beside, this.places, this.notes);
      tree = replayed.tree;
      moveBesideState(unit.moved, this.places, this.notes);
      const changedBeside = applyBeside(unit.beside, this.places, this.notes);
      one.tracked = unit.tracked;
      if (this.inFlight?.id !== one.id) {
        why ??= replayed.whyNot;
        one.changes = doneOf({ did: unit.did });
        if (unit.beside) {
          one.beside = unit.beside;
        } else if (!changedBeside) {
          delete one.beside;
        }
      }
      one.live = makeHistoryEntry(
        one.id,
        this.page,
        unit.did,
        unit.moved,
        unit.beside,
        besideBack,
        one.undoes,
        one.kind,
      );
    }

    this.mine = this.mine.filter(
      (one) =>
        one.changes.length > 0 ||
        one.beside !== undefined ||
        one.undoes !== undefined ||
        this.inFlight?.id === one.id,
    );
    this.shown = tree;
    return why ?? lostBoxSentence(lostContainers);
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
}
