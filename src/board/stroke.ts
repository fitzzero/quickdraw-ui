// How only my own changes of a stroke are taken back while leaving what others changed since.
export { backOf, doneOf, follow, followBeside, type Moved, now } from "#board/follow";
import { type MapAddress, mapChange, type Moved, now } from "#board/follow";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { type Box, type Facts, isSame, type Tree } from "#bones/tree";

/** A later stroke after mine, with what it did when known, so ABA cycles never fool undo. */
export interface StepSince {
  readonly id?: string;
  readonly page?: string;
  readonly undoes?: string;
  readonly did?: readonly Did[];
  readonly moved: Moved;
}
export type Since = Moved | StepSince;

const movedOf = (one: Since): Moved => ("moved" in one ? one.moved : one);

export interface TakenBack {
  readonly changes: readonly Change[];
  /** What stays, because somebody else has worked on it since. */
  readonly stays: readonly string[];
}

interface RestoredBox {
  readonly path: string;
  readonly undoAt: number;
}

interface OtherTouched {
  gone: boolean;
  renamed: boolean;
  movedParent: boolean;
  readonly facts: Set<keyof Facts>;
}

interface UndoState {
  here: Tree;
  readonly changes: Change[];
  readonly stays: string[];
  readonly undoMoved: Moved[];
  readonly restored: Map<number, RestoredBox>;
}

const isNoOpDid = ({ done, back }: Did): boolean => back.length === 1 && isSame(back[0], done);

function targetAtStep({ done }: Did): string | undefined {
  switch (done.do) {
    case "add":
      return join(done.into ?? "", done.box.name);
    case "rename":
      return join(around(done.box), done.name);
    case "move":
      return join(done.into ?? around(done.box), nameIn(done.box));
    case "set":
      return done.box;
    default:
      return undefined;
  }
}

function ownMoveOf(item: Did): Moved {
  const { done } = item;
  if (done.do !== "rename" && done.do !== "move") {
    return new Map();
  }
  const to = targetAtStep(item) ?? done.box;
  return to === done.box ? new Map() : new Map([[done.box, to]]);
}

function tryChange(state: UndoState, candidate: Change): boolean {
  const answer = change(state.here, [candidate]);
  if (answer.wrong.length > 0) {
    return false;
  }
  state.here = answer.tree;
  state.changes.push(candidate);
  if (answer.moved.size > 0) {
    state.undoMoved.push(answer.moved);
  }
  return true;
}

function traceAddress(
  address: string,
  fromStep: number,
  did: readonly Did[],
  ownMoved: readonly Moved[],
  since: readonly Moved[],
  state: UndoState,
): string {
  let current = address;
  for (let j = fromStep; j < did.length; j++) {
    const step = did[j]?.done;
    if (step?.do === "remove" && isIn(current, step.box)) {
      const broughtBack = state.restored.get(j);
      if (!broughtBack) {
        return "\0";
      }
      const reborn = broughtBack.path + current.slice(step.box.length);
      return state.undoMoved.slice(broughtBack.undoAt).reduce(now, reborn);
    }
    const moved = ownMoved[j];
    if (moved) {
      current = now(current, moved);
    }
  }
  const afterSince = since.reduce(now, current);
  return state.undoMoved.reduce(now, afterSince);
}

function markOtherBoxTouch(touched: OtherTouched, done: Change, back: readonly Change[]): void {
  if (done.do === "rename") {
    touched.renamed = true;
    return;
  }
  if (done.do === "move" && (done.into ?? around(done.box)) !== around(done.box)) {
    touched.movedParent = true;
    return;
  }
  if (done.do === "set") {
    const prev = back[0]?.do === "set" ? back[0].facts : {};
    const keys = [...Object.keys(done.facts), ...(done.not ?? [])] as (keyof Facts)[];
    for (const key of keys) {
      if (!isSame(done.facts[key], prev[key])) {
        touched.facts.add(key);
      }
    }
  }
}

function recordOtherDid(
  touched: OtherTouched,
  current: string,
  item: Did,
  byOther: boolean,
): string {
  if (isNoOpDid(item)) {
    return current;
  }
  const { done, back } = item;
  if (done.do === "remove" && isIn(current, done.box)) {
    if (byOther) {
      touched.gone = true;
    }
    return "\0";
  }
  if (byOther && "box" in done && done.box === current) {
    markOtherBoxTouch(touched, done, back);
  }
  return now(current, ownMoveOf(item));
}

const emptyOther = (): OtherTouched => ({
  gone: false,
  renamed: false,
  movedParent: false,
  facts: new Set(),
});

interface DeadBox {
  readonly strokeId: string | undefined;
  readonly box: string;
  readonly suffix: string;
}

function reviveDead(dead: DeadBox, later: StepSince): string | undefined {
  if (dead.strokeId === undefined || later.undoes !== dead.strokeId || !later.did) {
    return undefined;
  }
  for (const { done } of later.did) {
    if (done.do === "add" && join(done.into ?? "", done.box.name) === dead.box) {
      return dead.box + dead.suffix;
    }
  }
  return undefined;
}

function stepLaterStroke(
  touched: OtherTouched,
  current: string,
  dead: DeadBox | undefined,
  later: StepSince,
  byOther: boolean,
): { current: string; dead: DeadBox | undefined } {
  if (dead) {
    const revived = byOther ? undefined : reviveDead(dead, later);
    return revived === undefined ? { current, dead } : { current: revived, dead: undefined };
  }
  let here = current;
  for (const item of later.did ?? []) {
    if (isNoOpDid(item)) {
      continue;
    }
    if (item.done.do === "remove" && isIn(here, item.done.box)) {
      if (byOther) {
        touched.gone = true;
        return { current: "\0", dead: undefined };
      }
      return {
        current: "\0",
        dead: {
          strokeId: later.id,
          box: item.done.box,
          suffix: here.slice(item.done.box.length),
        },
      };
    }
    here = recordOtherDid(touched, here, item, byOther);
  }
  return { current: here, dead: undefined };
}

function advanceInOwnStroke(
  startAddress: string,
  fromStep: number,
  did: readonly Did[],
  ownMoved: readonly Moved[],
  restored: ReadonlyMap<number, RestoredBox>,
): string | undefined {
  let current = startAddress;
  for (let j = fromStep; j < did.length; j++) {
    const stepJ = did[j]?.done;
    if (stepJ?.do === "remove" && isIn(current, stepJ.box)) {
      const broughtBack = restored.get(j);
      if (!broughtBack) {
        return undefined;
      }
      current = broughtBack.path + current.slice(stepJ.box.length);
      continue;
    }
    current = now(current, ownMoved[j] ?? new Map());
  }
  return current;
}

function otherTouchedOf(
  startAddress: string,
  fromStep: number,
  step: { readonly page?: string; readonly did: readonly Did[] },
  ownMoved: readonly Moved[],
  since: readonly Since[],
  restored: ReadonlyMap<number, RestoredBox>,
): OtherTouched {
  const touched = emptyOther();
  const initial = advanceInOwnStroke(startAddress, fromStep, step.did, ownMoved, restored);
  if (initial === undefined) {
    touched.gone = true;
    return touched;
  }
  let current = initial;
  let dead: DeadBox | undefined;
  for (const later of since) {
    if (touched.gone) {
      return touched;
    }
    if ("did" in later && later.did) {
      const byOther =
        step.page !== undefined && later.page !== undefined && later.page !== step.page;
      ({ current, dead } = stepLaterStroke(touched, current, dead, later, byOther));
    } else if (!dead && current !== "\0") {
      current = now(current, movedOf(later));
    }
  }
  if (dead) {
    touched.gone = true;
  }
  return touched;
}

/**
 * What of a stroke can still be taken back. `since` says where its boxes are now and what others
 * have touched meanwhile. Whatever somebody else changed since stays, and `stays` says why.
 */
export function takeBack(
  tree: Tree,
  step: { readonly page?: string; readonly did: readonly Did[] },
  since: readonly Since[],
): TakenBack {
  const state: UndoState = {
    here: tree,
    changes: [],
    stays: [],
    undoMoved: [],
    restored: new Map(),
  };
  const ownMoved = step.did.map(ownMoveOf);
  const sinceMoved = since.map(movedOf);
  for (let at = step.did.length - 1; at >= 0; at--) {
    const item = step.did[at];
    if (!item || isNoOpDid(item)) {
      continue;
    }
    const subject = targetAtStep(item);
    let other = emptyOther();
    if (subject !== undefined) {
      other = otherTouchedOf(subject, at + 1, step, ownMoved, since, state.restored);
    } else if (item.done.do === "connect") {
      other.gone =
        otherTouchedOf(item.done.arrow.from, at + 1, step, ownMoved, since, state.restored).gone ||
        otherTouchedOf(item.done.arrow.to, at + 1, step, ownMoved, since, state.restored).gone;
    }
    const mapAfter: MapAddress = (addr) =>
      traceAddress(addr, at + 1, step.did, ownMoved, sinceMoved, state);
    const [rawFirst, ...rawMore] = item.back;
    if (rawFirst) {
      const first = mapChange(rawFirst, mapAfter);
      const mapFromHere: MapAddress = (addr) =>
        traceAddress(addr, at, step.did, ownMoved, sinceMoved, state);
      undoOne(state, at, mapChange(item.done, mapAfter), first, rawMore, mapFromHere, other);
    }
  }
  return { changes: state.changes, stays: state.stays };
}

function undoOne(
  state: UndoState,
  stepAt: number,
  mine: Change,
  first: Change,
  rawMore: readonly Change[],
  mapFromHere: MapAddress,
  other: OtherTouched,
): void {
  switch (first.do) {
    case "set":
      undoSet(state, mine, first, other);
      return;
    case "rename":
      undoRename(state, mine, first, other);
      return;
    case "move":
      undoMove(
        state,
        mine,
        first,
        rawMore.map((one) => mapChange(one, mapFromHere)),
        other,
      );
      return;
    case "remove":
      undoRemove(state, mine, first, other);
      return;
    case "add":
      undoAdd(state, stepAt, first, rawMore, mapFromHere);
      return;
    default:
      undoArrow(state, mine, first, other);
  }
}

function undoSet(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "set" }>,
  other: OtherTouched,
): void {
  const spot = entryAt(state.here, first.box);
  if (!spot || other.gone || mine.do !== "set") {
    state.stays.push(`${first.box} is gone`);
    return;
  }
  const keys = [...new Set([...Object.keys(mine.facts), ...(mine.not ?? [])])] as (keyof Facts)[];
  const still = keys.filter(
    (key) => !other.facts.has(key) && isSame(spot.box[key], mine.facts[key]),
  );
  if (still.length < keys.length) {
    const kept = keys.filter((key) => !still.includes(key));
    state.stays.push(`${kept.join(", ")} of ${first.box}`);
  }
  if (still.length === 0) {
    return;
  }
  const facts = Object.fromEntries(
    Object.entries(first.facts).filter(([key]) => still.includes(key as keyof Facts)),
  ) as Facts;
  const not = (first.not ?? []).filter((key) => still.includes(key));
  const candidate: Change = { do: "set", box: first.box, facts, ...(not.length > 0 && { not }) };
  const answer = change(state.here, [candidate]);
  const after = entryAt(answer.tree, first.box)?.box;
  const others = [
    ...new Set([...Object.keys(spot.box), ...(after ? Object.keys(after) : [])]),
  ] as (keyof Box)[];
  const clobbers =
    !after ||
    others.some((key) => !still.includes(key as keyof Facts) && !isSame(after[key], spot.box[key]));
  if (answer.wrong.length > 0 || clobbers) {
    if (still.length === keys.length) {
      state.stays.push(first.box);
    }
    return;
  }
  state.here = answer.tree;
  state.changes.push(candidate);
}

function undoRename(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "rename" }>,
  other: OtherTouched,
): void {
  const isMine =
    !other.gone && !other.renamed && mine.do === "rename" && nameIn(first.box) === mine.name;
  if (!isMine || !tryChange(state, first)) {
    state.stays.push(`the name of ${first.box}`);
  }
}

function undoMove(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "move" }>,
  more: readonly Change[],
  other: OtherTouched,
): void {
  const changedParent = (mine.do === "move" ? (mine.into ?? "") : "") !== (first.into ?? "");
  const blocked = other.gone || (changedParent && other.movedParent);
  const isMine = !blocked && mine.do === "move" && around(first.box) === (mine.into ?? "");
  if (!isMine) {
    state.stays.push(`where ${first.box} is`);
    return;
  }
  const { place: _place, ...anywhere } = first;
  if (!tryChange(state, first) && !tryChange(state, { ...anywhere, place: "last" })) {
    state.stays.push(`where ${first.box} is`);
    return;
  }
  const backAt = join(first.into ?? around(first.box), nameIn(first.box));
  for (const extra of more) {
    if (extra.do === "set") {
      tryChange(state, { ...extra, box: backAt });
    }
  }
}

function undoRemove(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "remove" }>,
  other: OtherTouched,
): void {
  const spot = entryAt(state.here, first.box);
  if (!spot || mine.do !== "add") {
    return;
  }
  if (other.gone) {
    state.stays.push(first.box);
    return;
  }
  const touchedByOther = other.renamed || other.movedParent || other.facts.size > 0;
  const hasArrows = state.here.arrows.some(
    ({ from, to }) => isIn(from, first.box) || isIn(to, first.box),
  );
  if (touchedByOther || !isSame(spot.box, mine.box) || hasArrows || !tryChange(state, first)) {
    state.stays.push(first.box);
  }
}

function undoAdd(
  state: UndoState,
  stepAt: number,
  first: Extract<Change, { readonly do: "add" }>,
  rawMore: readonly Change[],
  mapFromHere: MapAddress,
): void {
  const { place: _place, ...anywhere } = first;
  if (!tryChange(state, first) && !tryChange(state, { ...anywhere, place: "last" })) {
    state.stays.push(`${first.box.name} can't come back`);
    return;
  }
  state.restored.set(stepAt, {
    path: join(first.into ?? "", first.box.name),
    undoAt: state.undoMoved.length,
  });
  for (const raw of rawMore) {
    const extra = mapChange(raw, mapFromHere);
    if (extra.do === "connect") {
      const taken = state.here.arrows.some(
        (arrow) => arrow.from === extra.arrow.from && arrow.to === extra.arrow.to,
      );
      if (!taken) {
        tryChange(state, extra);
      }
    }
  }
}

function undoArrow(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "connect" | "disconnect" }>,
  other: OtherTouched,
): void {
  const label = `the arrow ${first.arrow.from} -> ${first.arrow.to}`;
  const current = state.here.arrows.find(
    (arrow) => arrow.from === first.arrow.from && arrow.to === first.arrow.to,
  );
  if (mine.do === "connect") {
    if (!current) {
      if (first.do === "connect") {
        state.stays.push(label);
      }
      return;
    }
    if (other.gone || current.does !== mine.arrow.does || !tryChange(state, first)) {
      state.stays.push(label);
    }
    return;
  }
  if (current) {
    if (current.does !== first.arrow.does) {
      state.stays.push(label);
    }
    return;
  }
  if (!tryChange(state, first)) {
    state.stays.push(label);
  }
}
