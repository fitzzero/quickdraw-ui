// Where pasted pages lie on a board, and what of all that somebody wants to see first.
import { arrange } from "#board/arrange";
import { MAX_PLACES } from "#board/check";
import { holds, type Point, spanOf } from "#board/rect";
import { laySpots, type Lies } from "#board/rows";
import { targetAtStep } from "#board/since";
import { freeNear, freeNearFor, type Going, PAGE_GAP, type Taken, WORDS_GAP } from "#board/view";
import type { Did } from "#bones/act";
import { entryAt } from "#bones/address";
import type { Tree } from "#bones/tree";

/** The page at this point of the board, if there is one. */
export const pageAt = (lies: Lies, at: Point): string | undefined =>
  laySpots(lies).find((spot) => !spot.note && holds(spot, at))?.key;

/** New pages stand in rows, as near to this point as there is room for all of them. `after` has them already. */
export function placesFor(
  lies: Lies,
  after: Tree,
  names: readonly string[],
  [x, y]: Point,
): Record<string, Point> {
  const sizes = names.map((name) => {
    const { wide, high } = lies.sizeOf(name, after);
    return { name, wide, high };
  });
  const rows = arrange(sizes, new Map());
  const rects = sizes.map(({ name, ...size }) => {
    const [left, top] = rows.get(name) ?? [0, 0];
    return { name, x: left, y: top, ...size };
  });
  const { wide, high } = spanOf(rects);
  const [left, top] = freeNear({ x: x - wide / 2, y: y - high / 2, wide, high }, takenIn(lies));
  return {
    ...othersIn(lies, names.length),
    ...Object.fromEntries(rects.map((rect) => [rect.name, [left + rect.x, top + rect.y] as const])),
  };
}
const takenIn = (lies: Lies): readonly Taken[] =>
  laySpots(lies).map((spot) => ({
    ...spot,
    ...{ gap: spot.note ? WORDS_GAP : PAGE_GAP, isWords: spot.note !== undefined },
  }));
/**
 * As long as nobody has put a page anywhere, all of them find their places by themselves. When new ones have some, the
 * others need theirs, too, or they would go somewhere else.
 */
function othersIn(lies: Lies, more: number): Record<string, Point> {
  const others = laySpots(lies).filter(({ key, note }) => !note && !lies.places.has(key));
  const isFew = others.length + more <= MAX_PLACES;
  return Object.fromEntries(
    (isFew ? others : []).map((one) => [one.key, [Math.round(one.x), Math.round(one.y)] as const]),
  );
}
/** Several that keep how they lie to each other, and near where they are, but on nothing else. */
export function settled<One extends Going>(
  lies: Lies,
  all: readonly One[],
): { readonly others: Record<string, Point>; readonly laid: readonly One[] } {
  const laid = freeNearFor(all, takenIn(lies)).map((one) => ({
    ...one,
    ...{ x: Math.round(one.x), y: Math.round(one.y) },
  }));
  return { others: othersIn(lies, all.length), laid };
}

/** What these changes are about: the first new page, or else the first new box, or the first one that changed. */
export function mainOf(did: readonly Did[], tree: Tree): string | undefined {
  const all = did.flatMap((one) => {
    const path = targetAtStep(one);
    const box = path === undefined ? undefined : entryAt(tree, path)?.box;
    return path !== undefined && box ? [{ path, box, isNew: one.done.do === "add" }] : [];
  });
  const page = all.find((one) => one.isNew && one.box.kind === "screen");
  return (page ?? all.find((one) => one.isNew) ?? all[0])?.path;
}
