// Carries addresses in waiting or multi-change strokes back through earlier own steps, forward
// through what others did on the board, and forward again through own steps as they stand now.
import { fit } from "#board/fit";
import { besideAfter } from "#board/beside";
import { type MapAddress, mapChange, mapNote, type Moved, now } from "#board/follow";
import type { Beside, Note } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { type Answer, change } from "#bones/change";
import type { Box, Tree } from "#bones/tree";

const GONE = "\0";
const EMPTY_MOVED: Moved = new Map();

export interface PriorStep {
  readonly added?: string;
  readonly inv?: Moved;
}

export interface AppliedStep {
  readonly added?: string;
  readonly moved?: Moved;
  /** True when `added` is already in `sure` coordinates and only needs post-`sure` steps. */
  readonly fromSure?: true;
}

export interface TrackedChange {
  readonly change: Change;
  readonly prior?: PriorStep | undefined;
}

export interface ReconciledUnit {
  readonly tracked: TrackedChange[];
  readonly did: readonly Did[];
  readonly moved: Moved;
  readonly beside?: Beside | undefined;
}

export function priorOfDone(done: Change): PriorStep | undefined {
  if (done.do === "add") {
    return { added: join(done.into ?? "", done.box.name) };
  }
  if (done.do === "rename") {
    const to = join(around(done.box), done.name);
    return to === done.box ? undefined : { inv: new Map([[to, done.box]]) };
  }
  if (done.do === "move") {
    const into = done.into ?? around(done.box);
    if (isIn(into, done.box)) {
      return undefined;
    }
    const to = join(into, nameIn(done.box));
    return to === done.box ? undefined : { inv: new Map([[to, done.box]]) };
  }
  return undefined;
}

export const trackedOfDid = (did: readonly Did[]): TrackedChange[] =>
  did.map(({ done }) => ({ change: done, prior: priorOfDone(done) }));

function applyMovesRange(
  address: string,
  applied: readonly AppliedStep[],
  from: number,
  to: number,
): string {
  let pos = address;
  for (let t = from; t < to; t++) {
    const moved = applied[t]?.moved;
    if (moved && moved.size > 0) {
      pos = now(pos, moved);
    }
  }
  return pos;
}

function applyMovedList(address: string, list: readonly Moved[]): string {
  let pos = address;
  for (const moved of list) {
    if (moved.size > 0) {
      pos = now(pos, moved);
    }
  }
  return pos;
}

export function transportAt(
  at: number,
  address: string,
  priors: readonly (PriorStep | undefined)[],
  external: readonly Moved[],
  applied: readonly AppliedStep[],
  sureStepsCount = 0,
): string {
  if (address === "") {
    return "";
  }
  let current = address;
  for (let s = at - 1; s >= 0; s--) {
    const prior = priors[s];
    if (prior?.added !== undefined && isIn(current, prior.added)) {
      const target = applied[s];
      if (target?.added === undefined) {
        return GONE;
      }
      const anchored = target.added + current.slice(prior.added.length);
      const startForward = target.fromSure ? Math.max(s + 1, sureStepsCount) : s + 1;
      return applyMovesRange(anchored, applied, startForward, at);
    }
    if (prior?.inv && prior.inv.size > 0) {
      current = now(current, prior.inv);
    }
  }
  const afterExternal = applyMovedList(current, external);
  return applyMovesRange(afterExternal, applied, sureStepsCount, at);
}

const isGone = (address: string | undefined): boolean =>
  address !== undefined && address.includes(GONE);
/**
 * Whether a sentence says that a box isn't there any more. A server asks that about its own sentences, for `isGone`. A page
 * asks it about those of a server that doesn't say `isGone` yet, and that goes with the next version.
 */
export const isAboutGone = (what: string): boolean => /no box is called/.test(what);

function cleanBoxPointers(box: Box): Box {
  const over = isGone(box.over) ? undefined : box.over;
  const same = isGone(box.same) ? undefined : box.same;
  const near = box.near?.filter((one) => !isGone(one.to));
  const inside = box.inside?.map(cleanBoxPointers);
  const { over: _o, same: _s, near: _n, inside: _i, ...rest } = box;
  return {
    ...rest,
    ...(over !== undefined && { over }),
    ...(same !== undefined && { same }),
    ...(near && near.length > 0 && { near }),
    ...(inside && inside.length > 0 && { inside }),
  };
}

type PlaceField = Extract<Change, { readonly do: "add" }>["place"];

function sanitizePlace<T extends { readonly place?: PlaceField }>(mapped: T): T {
  const { place } = mapped;
  if (!place || typeof place === "string") {
    return mapped;
  }
  const target = "after" in place ? place.after : place.before;
  return isGone(target) ? { ...mapped, place: "last" as const } : mapped;
}

export function sanitizeMappedChange(mapped: Change): Change | undefined {
  switch (mapped.do) {
    case "add":
      return isGone(mapped.into)
        ? undefined
        : sanitizePlace({ ...mapped, box: cleanBoxPointers(mapped.box) });
    case "move":
      return isGone(mapped.box) || isGone(mapped.into) ? undefined : sanitizePlace(mapped);
    case "set": {
      if (isGone(mapped.box)) {
        return undefined;
      }
      const cleaned = cleanBoxPointers({ ...mapped.facts, name: "_" });
      const { name: _name, inside: _inside, ...facts } = cleaned;
      return { ...mapped, facts };
    }
    case "rename":
    case "remove":
      return isGone(mapped.box) ? undefined : mapped;
    case "connect":
    case "disconnect":
      return isGone(mapped.arrow.from) || isGone(mapped.arrow.to) ? undefined : mapped;
  }
}

/** The same without the boxes that were to come and don't. */
function withoutGone({ on, step, ...note }: Note): Note {
  const there = (names: readonly string[]): readonly string[] =>
    names.filter((name) => !isGone(name));
  const { n, shows, looks } = step ?? { n: 0 };
  return {
    ...note,
    ...(on !== undefined && !isGone(on) && { on }),
    ...(step && {
      step: { n, ...(shows && { shows: there(shows) }), ...(looks && { looks: there(looks) }) },
    }),
  };
}

export function transportBesideAt(
  at: number,
  beside: Beside,
  priors: readonly (PriorStep | undefined)[],
  external: readonly Moved[],
  applied: readonly AppliedStep[],
  sureStepsCount = 0,
): Beside {
  const map: MapAddress = (addr) =>
    transportAt(at, addr, priors, external, applied, sureStepsCount);
  const rawPlaces = beside.places
    ? Object.entries(beside.places).flatMap(([path, spot]) => {
        const nextPath = map(path);
        return isGone(nextPath) ? [] : [[nextPath, spot] as const];
      })
    : undefined;
  const notes = beside.notes?.map((note) => withoutGone(mapNote(note, map)));
  return {
    ...(rawPlaces && { places: Object.fromEntries(rawPlaces) }),
    ...(notes && { notes }),
  };
}

/**
 * Who has the box in hand that a change would take away. A box that only goes when it's empty stays
 * with something in it. Then nothing happens, and nobody has to hear about it.
 */
function whyHeld(
  tree: Tree,
  one: Change,
  heldWhy: (box: string) => string | undefined,
): string | undefined {
  const stays = one.do === "remove" && one.ifEmpty && entryAt(tree, one.box)?.box.inside;
  return (one.do === "remove" || one.do === "move") && !stays ? heldWhy(one.box) : undefined;
}

function singleRoomChange(
  tree: Tree,
  only: Change | undefined,
  heldWhy: (box: string) => string | undefined,
): { readonly wanted: Change[]; readonly held: string[]; readonly beside: undefined } {
  if (!only) {
    return { wanted: [], held: [], beside: undefined };
  }
  const why = whyHeld(tree, only, heldWhy);
  return why === undefined
    ? { wanted: [only], held: [], beside: undefined }
    : { wanted: [], held: [why], beside: undefined };
}

function stepRoomChange(
  current: Tree,
  mapped: Change | undefined,
  needStepTree: boolean,
  heldWhy: (box: string) => string | undefined,
  wanted: Change[],
  held: string[],
  applied: AppliedStep[],
): Tree {
  if (!mapped) {
    applied.push({});
    return current;
  }
  const why = whyHeld(current, mapped, heldWhy);
  if (why !== undefined) {
    held.push(why);
    applied.push({});
    return current;
  }
  wanted.push(mapped);
  if (!needStepTree) {
    applied.push({});
    return current;
  }
  const step = change(current, [mapped]);
  const done = step.did[0]?.done;
  const added = done?.do === "add" ? join(done.into ?? "", done.box.name) : undefined;
  applied.push({
    ...(added !== undefined && { added }),
    ...(step.moved.size > 0 && { moved: step.moved }),
  });
  return step.tree;
}

/** Transports and executes a stroke in `Room.take` across `missedMoves` and held-box refusals. */
export function takeRoomChanges(
  tree: Tree,
  changes: readonly Change[],
  beside: Beside | undefined,
  missed: readonly Moved[],
  heldWhy: (box: string) => string | undefined,
): {
  readonly answer: Answer;
  /** Who has a box in hand that this would take away. The answer comes without these changes. */
  readonly held: readonly string[];
  readonly beside: Beside | undefined;
} {
  if (changes.length <= 1 && missed.length === 0 && !beside) {
    const { wanted, ...fast } = singleRoomChange(tree, changes[0], heldWhy);
    return { answer: change(tree, wanted), ...fast };
  }
  const priors = changes.map(priorOfDone);
  const applied: AppliedStep[] = [];
  const wanted: Change[] = [];
  const held: string[] = [];
  const asked: Change[] = [];
  let current = tree;
  for (const [index, raw] of changes.entries()) {
    const map: MapAddress = (addr) => transportAt(index, addr, priors, missed, applied);
    const mapped = sanitizeMappedChange(mapChange(raw, map));
    asked.push(...(mapped ? [mapped] : []));
    const needStepTree = index + 1 < changes.length || beside !== undefined;
    current = stepRoomChange(current, mapped, needStepTree, heldWhy, wanted, held, applied);
  }
  const answer = change(tree, wanted);
  const nextBeside = beside && transportBesideAt(changes.length, beside, priors, missed, applied);
  return {
    ...{ answer, held },
    beside: nextBeside && besideAfter(nextBeside, asked, answer.tree),
  };
}

/** Final server addresses (in current `sure`) of `add` steps from a newly confirmed own stroke. */
export function serverAddedPathsOf(did: readonly Pick<Did, "done">[]): readonly string[] {
  const paths: string[] = [];
  for (const [index, item] of did.entries()) {
    if (item.done.do !== "add") {
      continue;
    }
    let pos = join(item.done.into ?? "", item.done.box.name);
    for (let later = index + 1; later < did.length; later++) {
      const step = did[later]?.done;
      if (step?.do === "rename") {
        pos = now(pos, new Map([[step.box, join(around(step.box), step.name)]]));
      } else if (step?.do === "move") {
        const to = join(step.into ?? around(step.box), nameIn(step.box));
        pos = now(pos, new Map([[step.box, to]]));
      }
    }
    paths.push(pos);
  }
  return paths;
}

function composeMoved(target: Map<string, string>, next: Moved): void {
  for (const [was, to] of target) {
    const further = now(to, next);
    if (further !== to) {
      target.set(was, further);
    }
  }
  for (const [was, to] of next) {
    if (!target.has(was)) {
      target.set(was, to);
    }
  }
}

interface ReplayAccumulator {
  here: Tree;
  readonly priors: (PriorStep | undefined)[];
  readonly applied: AppliedStep[];
  readonly external: readonly Moved[];
  readonly sureStepsCount: number;
  readonly nextTracked: TrackedChange[];
  readonly allDid: Did[];
  readonly unitMoved: Map<string, string>;
  readonly lostContainers: string[];
  /** Why some of it can't be done any more. */
  readonly wrong: string[];
  /** All that it wants to do, whether that can be done or not. */
  readonly asked: Change[];
}

function addedPathOfFit(mapped: Change, did: readonly Did[]): string | undefined {
  const firstDone = did[0]?.done;
  return mapped.do === "add" && firstDone?.do === "add"
    ? join(firstDone.into ?? "", firstDone.box.name)
    : undefined;
}

function replayOneItem(acc: ReplayAccumulator, item: TrackedChange): void {
  const index = acc.priors.length;
  acc.priors.push(item.prior);
  const map: MapAddress = (addr) =>
    transportAt(index, addr, acc.priors, acc.external, acc.applied, acc.sureStepsCount);
  const mapped = sanitizeMappedChange(mapChange(item.change, map));
  if (!mapped) {
    if (item.change.do === "add") {
      acc.lostContainers.push(nameIn(item.change.into ?? "") || "box");
    }
    acc.wrong.push("no box is called that any more");
    acc.applied.push({});
    return;
  }
  if (mapped.do === "add" && mapped.into && !entryAt(acc.here, mapped.into)) {
    acc.lostContainers.push(nameIn(mapped.into));
    acc.wrong.push(`no box is called "${mapped.into}"`);
    acc.applied.push({});
    return;
  }
  acc.asked.push(mapped);
  const fitted = fit(acc.here, [mapped]);
  acc.wrong.push(...fitted.wrong.map(({ what }) => what));
  if (fitted.did.length === 0) {
    acc.applied.push({});
    return;
  }
  acc.here = fitted.tree;
  acc.allDid.push(...fitted.did);
  acc.nextTracked.push(...trackedOfDid(fitted.did));
  composeMoved(acc.unitMoved, fitted.moved);
  const added = addedPathOfFit(mapped, fitted.did);
  acc.applied.push({
    ...(added !== undefined && { added }),
    ...(fitted.moved.size > 0 && { moved: fitted.moved }),
  });
}

/** A waiting stroke. */
interface Unit {
  readonly tracked: TrackedChange[];
  readonly beside?: Beside;
  readonly whole?: true;
}
/**
 * Replays one waiting stroke's tracked changes onto `tree`, updating `priors` and `applied`. `whyNot` says why
 * nothing of it was done, when it's all or nothing.
 */
export function replayPendingUnit(
  tree: Tree,
  { tracked, beside, whole }: Unit,
  priors: (PriorStep | undefined)[],
  applied: AppliedStep[],
  external: readonly Moved[],
  sureStepsCount: number,
  lostContainers: string[],
): { readonly tree: Tree; readonly unit: ReconciledUnit; readonly whyNot?: string | undefined } {
  const acc: ReplayAccumulator = {
    here: tree,
    priors,
    applied,
    external,
    sureStepsCount,
    nextTracked: [],
    allDid: [],
    unitMoved: new Map(),
    lostContainers,
    wrong: [],
    asked: [],
  };
  const first = applied.length;
  for (const item of tracked) {
    replayOneItem(acc, item);
  }
  if (whole && acc.wrong.length > 0) {
    applied.fill({}, first);
    return { tree, unit: { tracked, did: [], moved: EMPTY_MOVED }, whyNot: acc.wrong[0] };
  }
  const nextBeside =
    beside &&
    besideAfter(
      transportBesideAt(priors.length, beside, priors, external, applied, sureStepsCount),
      acc.asked,
      acc.here,
    );
  return {
    tree: acc.here,
    unit: {
      tracked: acc.nextTracked,
      did: acc.allDid,
      moved: acc.unitMoved,
      ...(nextBeside && { beside: nextBeside }),
    },
  };
}
