// Two boxes get a row together, or a column. Nobody drew it. It takes the place of what stood there
// before, and that goes into it.
import type { Where } from "#bones/edit";
import type { Way } from "#bones/place";
import type { Box, Facts } from "#bones/tree";
import type { Draft } from "#board/draft";
import type { Home } from "#board/home";
import { insideOf, type Kid, type Laid, pictureOf } from "#board/lay";
import type { Names } from "#board/names";
import { center, end, other, type Rect, size, start, stretch } from "#board/rect";
import { isAtEnd, placeFor, type Slot } from "#board/size";
import type { Cell } from "#engine/page";

/** One box, or several that follow each other. */
export type Run = readonly [Kid, ...Kid[]];
/** Something that is about to stand beside a run. */
export interface Pair {
  readonly home: Home;
  readonly run: Run;
  /** It comes behind them, and not before. */
  readonly isAfter: boolean;
  /** They take all the room of the row that it leaves. */
  readonly isRest: boolean;
  /** Nothing else is in their box. So that one becomes the row. */
  readonly isAll: boolean;
  /** The room that it gets. */
  readonly slot: Slot;
}

export function pairOf(laid: Laid, home: Home, run: Run, rect: Rect, slack: number): Pair {
  const { along, inner, cell, gap } = home;
  const way = other(along);
  const picture = pictureOfAll(laid, home, run);
  const isAfter = center(rect, way) > center(picture, way);
  const isAll = isAlone(laid, cell, run);
  const beside = { rect: picture, side: isAfter ? "start" : "end" } as const;
  const slot: Slot = {
    // A new row is only as high as they are.
    inner: isAll ? inner : stretch(inner, along, start(picture, along), end(picture, along)),
    ...{ along: way, gap, isTaken: false, canGrow: !isAll },
    ...(isAfter ? { before: beside } : { after: beside }),
  };
  // What fills its room gives some of it up. For words, the room of their letters is enough, unless
  // the new one stands at the far end.
  const fills = run.some((kid) => fillsRoom(kid, way, run.length === 1));
  const isShort = size(picture, way) < size(inner, way) - slack * 4;
  const isRest = fills && !(isShort && isAfter && !isAtEnd(rect, slot, slack));
  return { home, run, isAfter, isRest, isAll, slot: { ...slot, isTaken: isRest } };
}
/** Whether a box can go the other way, because nothing else is in there. */
const isAlone = ({ page }: Laid, { at, box }: Cell, run: Run): boolean =>
  insideOf(page, at).length === run.length &&
  !box.scrolls &&
  // One at the end of the free room gets a row down there. Otherwise nothing could come above it.
  (run.length > 1 || run[0].side === "start");
/** Whether it needs all the room across. In a group of several, a place there needs it as well. */
function fillsRoom({ cell: { sits, size: own } }: Kid, way: Way, isSingle: boolean): boolean {
  const isPlaced = sits[way] === "middle" || sits[way] === "end";
  return isPlaced ? !isSingle : sits[way] === "fill" && own[way] < 0;
}
/** Across, where they are to be seen. Along, from the first one to the last one. */
function pictureOfAll(laid: Laid, { along, inner }: Home, run: Run): Rect {
  const way = other(along);
  const last = run.at(-1) ?? run[0];
  const band = stretch(inner, along, start(run[0].rect, along), end(last.rect, along));
  const seen = run.map(({ cell }) => pictureOf(laid, cell.at));
  const from = Math.min(...seen.map((rect) => start(rect, way)));
  return stretch(band, way, from, Math.max(...seen.map((rect) => end(rect, way))));
}

/** Where something goes: into which box, to which place in there, and the room that it gets. */
export interface Spot {
  readonly path: string;
  readonly place: Where;
  readonly slot: Slot;
}
/** Writes down how they get their row, and says where in it the new one goes. */
export function makeRow(draft: Draft, pair: Pair, names: Names): Spot {
  const path = pair.isAll ? pair.home.path : newRow(draft, pair, names);
  const beside = pair.isAll ? turn(draft, pair, names) : gather(draft, pair, names, path);
  return { path, place: pair.isAfter ? { after: beside } : { before: beside }, slot: pair.slot };
}

/** The new row stands where the first of them stood. */
function newRow(draft: Draft, { home, run, isRest }: Pair, names: Names): string {
  const [first, ...more] = run;
  if (more.length === 0) {
    unrest(draft, first, isRest);
  }
  const box = { ...emptyRow(names, other(home.along)), ...handedOver(run, home.along) };
  return draft.add(home.path, box, { before: first.path });
}
/** They go into the row. Several of them stay as they were, in a box of their own. */
function gather(draft: Draft, pair: Pair, names: Names, row: string): string {
  const { home, run, isRest } = pair;
  const [first, ...more] = run;
  if (more.length > 0) {
    return moveInto(draft, run, row, { ...emptyRow(names, home.along), ...restIf(isRest) });
  }
  const path = draft.move(first.path, row);
  const { facts, not } = leftTo(first, home.along);
  draft.set(path, { ...facts, ...restIf(isRest && !first.box.rest) }, not);
  return path;
}
/** Their box goes the other way from now on. */
function turn(draft: Draft, { home, run, isRest }: Pair, names: Names): string {
  const [first, ...more] = run;
  const { along, path } = home;
  if (more.length > 0) {
    const box = { ...emptyRow(names, along), ...restIf(isRest), ...stateFrom(first) };
    const all = moveInto(draft, run, path, box, { before: first.path });
    goTheWay(draft, home, other(along));
    return all;
  }
  unrest(draft, first, isRest);
  goTheWay(draft, home, other(along));
  draft.set(first.path, restIf(isRest && !first.box.rest));
  return first.path;
}

/** Puts some boxes into a new one, and returns its address. Their state stays with whatever holds them all. */
export function moveInto(
  draft: Draft,
  run: Run,
  into: string,
  box: Box,
  place?: { readonly before: string },
): string {
  const path = draft.add(into, box, place);
  for (const kid of run) {
    const to = draft.move(kid.path, path);
    draft.set(to, {}, kid.box.onlyIn === undefined ? [] : ["onlyIn"]);
  }
  return path;
}
/** Says how the boxes in a box follow each other from now on. */
export function goTheWay(draft: Draft, { path, along }: Home, way: Way): void {
  if (along !== way) {
    draft.set(path, way === 0 ? { row: true } : {}, way === 0 ? [] : ["row"]);
  }
}
/** A row or a column that somebody needs, but nobody drew. */
export const emptyRow = (names: Names, way: Way): Box => ({
  name: names.row(way),
  ...(way === 0 && { row: true }),
});
const restIf = (is: boolean): Facts => (is ? { rest: true } : {});
const stateFrom = ({ box: { onlyIn } }: Kid): Facts => (onlyIn === undefined ? {} : { onlyIn });
/** What took the rest one way and has a size the other way can't take it there. */
function unrest(draft: Draft, { path, box }: Kid, isRest: boolean): void {
  if (box.rest && !isRest) {
    draft.set(path, {}, ["rest"]);
  }
}

/** What a new box takes over from those that go into it: their place in the free room, and their state. */
export function handedOver(run: Run, along: Way): Facts {
  const [first, ...more] = run;
  const alone = more.length === 0 && isInMiddle(first) ? first : undefined;
  const placed = alone ?? run.find(({ cell }) => ["middle", "end"].includes(cell.sits[along]));
  const at = placed && (isInMiddle(placed) ? placed.box.at : placeOn(placed, along));
  return {
    // What takes the rest has no place. It's as big as all the room there is.
    ...(run.some(({ box }) => box.rest) ? { rest: true } : at !== undefined && { at }),
    ...stateFrom(first),
  };
}
/** What is left to one of them after that. */
function leftTo(
  kid: Kid,
  along: Way,
): { readonly facts: Facts; readonly not: readonly (keyof Facts)[] } {
  const { at, onlyIn } = kid.box;
  const stays = isInMiddle(kid) ? undefined : placeOn(kid, other(along));
  const isGone = at !== undefined && stays === undefined;
  return {
    facts: stays === undefined || stays === at ? {} : { at: stays },
    not: [
      ...(isGone ? (["at"] as const) : []),
      ...(onlyIn === undefined ? [] : (["onlyIn"] as const)),
    ],
  };
}
/** In the middle, the two of them stand in the middle together. So the row takes over all of its place. */
const isInMiddle = ({ cell }: Kid): boolean => cell.sits.includes("middle");
/** What its place says in this direction alone. */
const placeOn = ({ cell: { sits } }: Kid, way: Way): Facts["at"] =>
  way === 0 ? placeFor(sits[0], "fill") : placeFor("fill", sits[1]);
