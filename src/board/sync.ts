// Reconnection, two-server stroke-id handoff, and confirmed-head / untouched-page fast paths.
export { coveredSinceOf, doneIdAt, KEEP, runOf } from "#board/room";
export {
  type AppliedStep,
  type PriorStep,
  replayPendingUnit,
  type TrackedChange,
  trackedOfDid,
} from "#board/transport";
import { doneIdAt, runOf } from "#board/room";
import { type Moved, now } from "#board/stroke";
import {
  type AppliedStep,
  type PriorStep,
  serverAddedPathsOf,
  type TrackedChange,
  transportAt,
} from "#board/transport";
import type { Beside, Start, Stroke } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { nameIn } from "#bones/address";
import { readText } from "#bones/text";
import { type Box, type Facts, isSame, type Tree } from "#bones/tree";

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
  wrong: readonly string[],
  tracked: readonly TrackedChange[] | undefined,
): string | undefined {
  if (!wrong.some((w) => /no box is called/.test(w))) {
    return undefined;
  }
  const missing = tracked?.find((t) => t.change.do === "add" && Boolean(t.change.into));
  if (!missing || missing.change.do !== "add") {
    return undefined;
  }
  return lostBoxSentence([nameIn(missing.change.into ?? "") || "box"]);
}

/** True when the server executed the exact changes and places that `mine[0]` already showed. */
export function sameAsShownHead(
  head:
    | {
        readonly id: string;
        readonly live?: { readonly did: readonly Did[]; readonly beside?: Beside } | undefined;
      }
    | undefined,
  stroke: Stroke,
): boolean {
  if (head?.id !== stroke.id || !head.live) {
    return false;
  }
  const shownChanges = head.live.did.map(({ done }) => done);
  const shownBeside = head.live.beside;
  if ((stroke.beside?.notes?.length ?? 0) > 0 || (shownBeside?.notes?.length ?? 0) > 0) {
    return false;
  }
  return isSame(stroke.changes, shownChanges) && isSame(stroke.beside?.places, shownBeside?.places);
}

const topPageOf = (address: string): string => address.split(".", 1)[0] ?? "";

function factsTouchPages(facts: Facts, pages: ReadonlySet<string>): boolean {
  if (facts.over !== undefined && pages.has(topPageOf(facts.over))) {
    return true;
  }
  if (facts.same !== undefined && pages.has(topPageOf(facts.same))) {
    return true;
  }
  return facts.near?.some((n) => pages.has(topPageOf(n.to))) === true;
}

function boxTouchesPages(box: Box, pages: ReadonlySet<string>): boolean {
  if (factsTouchPages(box, pages)) {
    return true;
  }
  return box.inside?.some((child) => boxTouchesPages(child, pages)) === true;
}

function changeTouchesPages(one: Change, pages: ReadonlySet<string>): boolean {
  switch (one.do) {
    case "add":
      return !one.into || pages.has(topPageOf(one.into)) || boxTouchesPages(one.box, pages);
    case "set":
      return pages.has(topPageOf(one.box)) || factsTouchPages(one.facts, pages);
    case "rename":
    case "remove":
      return !one.box.includes(".") || pages.has(topPageOf(one.box));
    case "move":
      return (
        !one.box.includes(".") ||
        !one.into ||
        pages.has(topPageOf(one.box)) ||
        pages.has(topPageOf(one.into))
      );
    case "connect":
    case "disconnect":
      return true;
  }
}

function collectChangedPages(oldSure: Tree, newSure: Tree): Map<string, Box> | undefined {
  if (oldSure.arrows !== newSure.arrows || oldSure.boxes.length !== newSure.boxes.length) {
    return undefined;
  }
  const changed = new Map<string, Box>();
  for (const [index, oldBox] of oldSure.boxes.entries()) {
    const newBox = newSure.boxes[index];
    if (!newBox || oldBox.name !== newBox.name) {
      return undefined;
    }
    if (oldBox !== newBox) {
      changed.set(newBox.name, newBox);
    }
  }
  return changed;
}

/**
 * When a foreign stroke only changed pages that no waiting stroke touches (with no moves, arrows,
 * or beside state), swaps the updated pages straight into `shown` in O(#pages).
 */
export function tryPatchUntouchedPages(
  oldSure: Tree,
  newSure: Tree,
  moved: Moved,
  strokeBeside: Beside | undefined,
  mine: readonly {
    readonly id: string;
    readonly tracked: readonly TrackedChange[];
    readonly beside?: Beside;
    readonly undoes?: string;
  }[],
  alreadyInSure: ReadonlySet<string>,
  currentShown: Tree,
): Tree | undefined {
  if (moved.size > 0 || strokeBeside !== undefined || mine.length === 0) {
    return undefined;
  }
  const changed = collectChangedPages(oldSure, newSure);
  if (!changed) {
    return undefined;
  }
  if (changed.size === 0) {
    return currentShown;
  }
  const changedNames = new Set(changed.keys());
  for (const item of mine) {
    if (
      item.beside !== undefined ||
      item.undoes !== undefined ||
      alreadyInSure.has(item.id) ||
      item.tracked.some((t) => changeTouchesPages(t.change, changedNames))
    ) {
      return undefined;
    }
  }
  const oldByName = new Map(oldSure.boxes.map((b) => [b.name, b]));
  const nextBoxes: Box[] = [];
  for (const top of currentShown.boxes) {
    const replacement = changed.get(top.name);
    if (!replacement) {
      nextBoxes.push(top);
    } else if (top === oldByName.get(top.name)) {
      nextBoxes.push(replacement);
    } else {
      return undefined;
    }
  }
  return { ...currentShown, boxes: nextBoxes };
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

export function seedFromConfirmed(
  tracked: readonly TrackedChange[],
  did: readonly Did[],
): { readonly priors: (PriorStep | undefined)[]; readonly applied: AppliedStep[] } {
  const serverAdds = serverAddedPathsOf(did);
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
  unackedInFlightId: string | undefined,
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
  let cursor = 0;
  while (mine[cursor]) {
    const head = mine[cursor] as OpenPendingItem;
    const committedAt = committedAtOf(head, start.n, doneMap);
    if (committedAt === undefined) {
      break;
    }
    includeOwnMoves = true;
    appendOfflineCommittedSeed(head.tracked, committedAt, allMoved, seedPriors, seedApplied);
    if (unackedInFlightId === head.id) {
      head.tracked = [];
      head.live = undefined;
      cursor += 1;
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
