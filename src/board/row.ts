// Rows that somebody needs, but nobody drew, and boxes that go into a new one.
import type { Way } from "#bones/place";
import type { Box, Facts } from "#bones/tree";
import type { Draft } from "#board/draft";
import type { Home } from "#board/home";
import { type Kid, saidBy } from "#board/lay";
import type { Names } from "#board/names";
import type { Run } from "#board/pair";
import { placeFor } from "#board/size";

/** A new row, or a new column. */
export const emptyRow = (names: Names, way: Way): Box => ({
  name: names.row(way),
  ...(way === 0 && { row: true }),
});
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
/** Says how the boxes in a box follow each other from now on. One that was meant to be a table and is empty can be a row, too. */
export function goTheWay(draft: Draft, { path, along, cell }: Home, way: Way): void {
  if (along !== way) {
    const table = cell.box.table ? (["table"] as const) : [];
    draft.set(path, way === 0 ? { row: true } : {}, way === 0 ? table : ["row"]);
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
/** What stands in the middle has its place in both directions at once. */
const isInMiddle = ({ cell }: Kid): boolean => saidBy(cell).includes("middle");
/** What its place says in this direction alone. */
export const placeOn = ({ cell: { sits } }: Kid, way: Way): Facts["at"] =>
  way === 0 ? placeFor(sits[0], "fill") : placeFor("fill", sits[1]);
export const stateFrom = ({ box: { onlyIn } }: Kid): Facts =>
  onlyIn === undefined ? {} : { onlyIn };
