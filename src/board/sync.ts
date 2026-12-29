// Reconnection, two-server stroke-id handoff, and confirmed-head / foreign-stroke fast paths.
export { renumbered } from "#board/by-half";
export { sameAsShownHead, tryFastForeignHear } from "#board/fast";
export { idFor, startFor } from "#board/ids";
export { coveredSinceOf, doneIdAt, KEEP, runOf } from "#board/room";
export {
  type AppliedStep,
  isAboutGone,
  type PriorStep,
  replayPendingUnit,
  type TrackedChange,
  trackedOfDid,
  transportAt,
} from "#board/transport";
import {
  type ActiveNote,
  applyBeside,
  type HistoryEntry,
  makeHistoryEntry,
  moveBesideState,
  snapshotBeside,
} from "#board/beside";
import { doneIdAt, runOf } from "#board/room";
import { mapChange } from "#board/follow";
import { doneOf, type Moved, now } from "#board/stroke";
import {
  type AppliedStep,
  isAboutGone,
  type PriorStep,
  priorOfDone,
  replayPendingUnit,
  serverAddedPathsOf,
  type TrackedChange,
  trackedOfDid,
  transportAt,
} from "#board/transport";
import type { Answer, Beside, Sent, Start } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { nameIn } from "#bones/address";
import { readText } from "#bones/text";
import { isSame, type Tree } from "#bones/tree";

export const EMPTY_TREE: Tree = { boxes: [], arrows: [] };
export const AWAY_TOO_LONG =
  "This page was away for more than 400 strokes, so its waiting changes were left out.";
export const WENT_BACK =
  "The board went back to an earlier state, so this page's waiting changes were left out.";

export const readStartTree = (start: Start): Tree => readText(start.text).tree;

export function rememberIds(seen: Set<string>, ids: readonly string[] | undefined): void {
  for (const id of ids ?? []) {
    seen.add(id);
    if (seen.size > 800) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) {
        seen.delete(oldest);
      }
    }
  }
}

export const lostBoxSentence = (names: readonly string[]): string | undefined =>
  names.length === 0
    ? undefined
    : `"${names[0]}" was deleted by someone else, so what you drew in it was left out.`;

export function missingAddNotice(
  { isGone, wrong }: Answer,
  tracked: readonly TrackedChange[] | undefined,
): string | undefined {
  if (!isGone && !wrong.some(isAboutGone)) {
    return undefined;
  }
  const missing = tracked?.find((t) => t.change.do === "add" && Boolean(t.change.into));
  if (!missing || missing.change.do !== "add") {
    return undefined;
  }
  return lostBoxSentence([nameIn(missing.change.into ?? "") || "box"]);
}

function allKnownByIds(
  start: Start,
  oldN: number,
  lastId: string | undefined,
  mine: readonly { readonly id: string; readonly confirmedN?: number }[],
): boolean {
  const hasConfirmedMine = mine.some((one) => one.confirmedN !== undefined);
  if (oldN === 0 && !hasConfirmedMine) {
    return false;
  }
  const done = start.done;
  if (!done) {
    return false;
  }
  const lastKnown = oldN === 0 || (lastId !== undefined && done.includes(lastId));
  if (!lastKnown) {
    return false;
  }
  return mine.every((one) => one.confirmedN === undefined || done.includes(one.id));
}

function hasRolledBackMine(
  start: Start,
  mine: readonly { readonly id: string; readonly confirmedN?: number }[],
): boolean {
  for (const one of mine) {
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

export function didBoardGoBack(
  start: Start,
  oldN: number,
  lastId: string | undefined,
  runAtN: string | undefined,
  mine: readonly { readonly id: string; readonly confirmedN?: number }[],
): boolean {
  if (allKnownByIds(start, oldN, lastId, mine)) {
    return false;
  }
  if (start.n < oldN) {
    return true;
  }
  if (lastId !== undefined && oldN > 0) {
    const idAtOldN = doneIdAt(start, oldN);
    if (idAtOldN !== undefined && idAtOldN !== lastId) {
      return true;
    }
  }
  if (runAtN !== undefined && oldN > 0) {
    const runAtOldN = runOf(start.runs, oldN);
    if (runAtOldN !== undefined && runAtOldN !== runAtN) {
      return true;
    }
  }
  return hasRolledBackMine(start, mine);
}

/** A stroke that this page has done already and the server hasn't confirmed yet. */
export interface Pending {
  id: string;
  changes: readonly Change[];
  tracked: TrackedChange[];
  beside?: Beside;
  readonly seen?: ReadonlyMap<string, readonly [number, number]>;
  readonly undoes?: string;
  readonly whole?: true;
  readonly kind?: "undo" | "redo";
  confirmedN?: number;
  /** How often the server has said that a name in it is taken. */
  tries?: number;
  live?: HistoryEntry | undefined;
}

/** Whether a stroke would go out with the same names again that the server has just refused. */
export const isStillTaken = ({ changes }: Pending, sent: Sent | undefined): boolean =>
  sent !== undefined && isSame(changes, sent.changes);

/** Collects a refused stroke and every queued undo or redo that depends on it. */
export function droppedOfMine(mine: readonly Pending[], id: string): ReadonlySet<string> {
  const dropped = new Set([id]);
  for (const one of mine) {
    if (one.undoes !== undefined && dropped.has(one.undoes)) {
      dropped.add(one.id);
    }
  }
  return dropped;
}

/** Records a dropped stroke's address priors without replaying its changes onto `sure`. */
export function pushDroppedPriors(
  one: Pending,
  isRoot: boolean,
  priors: (PriorStep | undefined)[],
  applied: AppliedStep[],
): void {
  for (const t of one.tracked) {
    priors.push(isRoot ? t.prior : t.prior?.inv ? { inv: t.prior.inv } : undefined);
    applied.push({});
  }
}

/** Keeps waiting strokes that still do something or are currently on the wire. */
export const keepPending = (
  mine: readonly Pending[],
  inFlightId: string | undefined,
  dropped?: ReadonlySet<string>,
): Pending[] =>
  mine.filter(
    (one) =>
      !dropped?.has(one.id) &&
      (one.changes.length > 0 ||
        one.beside !== undefined ||
        one.undoes !== undefined ||
        inFlightId === one.id),
  );

/** Builds a new `Pending` entry from a locally applied `Answer`. */
export const makePendingEntry = (
  id: string,
  page: string,
  answer: { readonly did: readonly Did[]; readonly moved: Moved },
  beside: Beside | undefined,
  besideBack: Beside | undefined,
  options: Pick<Pending, "undoes" | "kind" | "whole" | "seen">,
): Pending => ({
  id,
  changes: doneOf(answer),
  tracked: trackedOfDid(answer.did),
  ...(beside && { beside }),
  ...options,
  live: makeHistoryEntry(
    id,
    page,
    answer.did,
    answer.moved,
    beside,
    besideBack,
    options.undoes,
    options.kind,
  ),
});

/** Updates `places`, `notes`, and `one` with the outcome of `replayPendingUnit`. */
export function applyReplayedPending(
  page: string,
  one: Pending,
  { tree, unit }: ReturnType<typeof replayPendingUnit>,
  beforeTree: Tree,
  places: Map<string, readonly [number, number]>,
  notes: Map<string, ActiveNote>,
  inFlightId: string | undefined,
): Tree {
  const besideBack = snapshotBeside(unit.beside, places, notes, beforeTree, one.seen);
  moveBesideState(unit.moved, places, notes);
  const changedBeside = applyBeside(unit.beside, places, notes);
  one.tracked = unit.tracked;
  if (inFlightId !== one.id) {
    one.changes = unit.goes;
    if (unit.beside) {
      one.beside = unit.beside;
    } else if (!changedBeside) {
      delete one.beside;
    }
  }
  one.live = makeHistoryEntry(
    one.id,
    page,
    unit.did,
    unit.moved,
    unit.beside,
    besideBack,
    one.undoes,
    one.kind,
  );
  return tree;
}

/** A waiting stroke as it goes to the server. `at` is the last one that this page knows. */
export const sentOf = (
  { id, changes, beside, undoes, whole }: Pending,
  page: string,
  at: number,
): Sent => ({
  ...{ id, page, at, changes },
  ...(beside && { beside }),
  ...(undoes !== undefined && { undoes }),
  ...(whole && { whole }),
});

interface Seed {
  readonly priors: (PriorStep | undefined)[];
  readonly applied: AppliedStep[];
}
export const seedFromConfirmed = (tracked: readonly TrackedChange[], did: readonly Did[]): Seed =>
  seedAt(tracked, serverAddedPathsOf(did));

/** `serverAdds` says where the boxes of this stroke are, one after the other. */
function seedAt(tracked: readonly TrackedChange[], serverAdds: readonly string[]): Seed {
  let addIdx = 0;
  const priors: (PriorStep | undefined)[] = [];
  const applied: AppliedStep[] = [];
  for (const item of tracked) {
    priors.push(item.prior);
    if (item.prior?.added === undefined) {
      applied.push({});
    } else {
      const landed = serverAdds[addIdx++];
      applied.push(landed === undefined ? {} : { added: landed, fromSure: true });
    }
  }
  return { priors, applied };
}

function appendOfflineCommittedSeed(
  tracked: readonly TrackedChange[],
  committedAt: number,
  allMoved: readonly { readonly n: number; readonly moved: Moved }[],
  priors: (PriorStep | undefined)[],
  applied: AppliedStep[],
): void {
  const beforeCommit = allMoved.filter((one) => one.n < committedAt).map((one) => one.moved);
  const fromCommitOn = allMoved.filter((one) => one.n >= committedAt).map((one) => one.moved);
  for (const item of tracked) {
    const idx = priors.length;
    priors.push(item.prior);
    if (item.prior?.added === undefined) {
      applied.push({});
    } else {
      const atCommit = transportAt(idx, item.prior.added, priors, beforeCommit, applied, idx);
      const atStart = fromCommitOn.reduce(now, atCommit);
      applied.push({ added: atStart, fromSure: true });
    }
  }
}

/** The one stroke that is on its way, and what others have moved since it went. */
export interface Flying {
  readonly sent: Sent | undefined;
  readonly isAnswered: boolean;
  readonly since: readonly Moved[];
}
/**
 * Where the boxes of that stroke are now that the server has done it. It was done as it was sent, but here they
 * can have got other names since then, because of what this page has heard from others.
 */
function arrivedAt(
  { sent, since }: Flying,
  committedAt: number,
  missed: readonly { readonly n: number; readonly moved: Moved }[],
): readonly string[] {
  const changes = sent?.changes ?? [];
  const priors = changes.map(priorOfDone);
  const before = [...since, ...missed.filter((one) => one.n < committedAt).map((one) => one.moved)];
  const applied: AppliedStep[] = [];
  const did = changes.map((one, k) => {
    const done = mapChange(one, (address) => transportAt(k, address, priors, before, applied));
    const { added, inv } = priorOfDone(done) ?? {};
    const moved = inv && new Map([...inv].map(([to, from]) => [from, to]));
    applied.push({ ...(added !== undefined && { added }), ...(moved && { moved }) });
    return { done };
  });
  const after = missed.filter((one) => one.n > committedAt).map((one) => one.moved);
  return serverAddedPathsOf(did).map((path) => after.reduce(now, path));
}

function committedAtOf(
  head: { readonly id: string; readonly confirmedN?: number },
  startN: number,
  doneMap: ReadonlyMap<string, number>,
): number | undefined {
  const fromDone = doneMap.get(head.id);
  if (fromDone !== undefined) {
    return fromDone;
  }
  return head.confirmedN !== undefined && head.confirmedN <= startN ? head.confirmedN : undefined;
}

export interface OpenPendingItem {
  readonly id: string;
  tracked: TrackedChange[];
  readonly confirmedN?: number;
  live?: unknown;
}

export interface OpenReconcilePlan {
  readonly external: readonly Moved[];
  readonly foreignMoved: readonly {
    readonly n: number;
    readonly page: string;
    readonly moved: Moved;
  }[];
  readonly seedPriors: readonly (PriorStep | undefined)[];
  readonly seedApplied: readonly AppliedStep[];
}

export function planOpenReconcile(
  start: Start,
  oldN: number,
  page: string,
  alreadyInSure: ReadonlySet<string>,
  flying: Flying,
  mine: readonly OpenPendingItem[],
  popById: (id: string) => void,
): OpenReconcilePlan {
  const doneMap = new Map<string, number>();
  const rawDone = start.done ?? [];
  const baseN = start.n - rawDone.length + 1;
  for (const [index, id] of rawDone.entries()) {
    doneMap.set(id, baseN + index);
  }
  const allMoved = (start.moved ?? [])
    .filter((one) => {
      if (one.n > start.n) {
        return false;
      }
      const id = doneIdAt(start, one.n);
      return id === undefined ? one.n > oldN : !alreadyInSure.has(id);
    })
    .map((one) => ({
      n: one.n,
      page: one.page,
      moved: new Map(Object.entries(one.moved)) as Moved,
    }));

  const seedPriors: (PriorStep | undefined)[] = [];
  const seedApplied: AppliedStep[] = [];
  let includeOwnMoves = false;
  // `popById` changes the list.
  for (const head of [...mine]) {
    const committedAt = committedAtOf(head, start.n, doneMap);
    if (committedAt === undefined) {
      break;
    }
    includeOwnMoves = true;
    const isFlying = flying.sent?.id === head.id;
    if (isFlying) {
      const seed = seedAt(head.tracked, arrivedAt(flying, committedAt, allMoved));
      seedPriors.push(...seed.priors);
      seedApplied.push(...seed.applied);
    } else {
      appendOfflineCommittedSeed(head.tracked, committedAt, allMoved, seedPriors, seedApplied);
    }
    if (isFlying && !flying.isAnswered) {
      head.tracked = [];
      head.live = undefined;
    } else {
      popById(head.id);
    }
  }

  return {
    external: allMoved
      .filter((one) => includeOwnMoves || one.page !== page)
      .map((one) => one.moved),
    foreignMoved: allMoved.filter((one) => one.page !== page),
    seedPriors,
    seedApplied,
  };
}
