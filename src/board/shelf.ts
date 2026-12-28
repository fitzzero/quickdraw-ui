// Where all looks of a part stand on a board. Beside it they are half as large and in two lines, so all of them are about as
// high as the part itself. A flat one, such as a bar, has them below, and there they are as large as it is. Nobody draws them.
// So they never lie on anything, and nothing makes room for them.
import { end, type Rect, spanOf } from "#board/rect";
import { type Box, statesOf } from "#bones/tree";

export interface Size {
  readonly wide: number;
  readonly high: number;
}
export interface Shelf {
  /** How large they are, measured by the part. */
  readonly scale: number;
  /** Where each of them stands. */
  readonly rects: readonly Rect[];
}
/** From the part to the first of them, and from each to the next one. */
const [APART, GAP] = [34, 18];
/** The room above each of them. Its words stand in there. */
export const ABOVE = 44;
/** A part is flat when it's less than so many times as high as it's wide. */
const FLAT = 0.3;
/** One that is smaller than this in both directions has looks that are as large as it is. */
const SMALL = 400;
/** So wide such a line gets, and then the next one begins. */
const LINE = 1300;

/**
 * Beside the part, or below it when something is in the way there. `looks` says how large each of them is by itself, and
 * `others` is all that lies on the board. Nothing comes back when there isn't room for all of them.
 */
export function shelfFor(
  part: Rect,
  looks: readonly Size[],
  others: readonly Rect[],
): Shelf | undefined {
  return waysFor(part)
    .map((way) => way(part, looks))
    .find((shelf) => {
      const taken = takenBy(shelf);
      return !others.some((other) => isOn(taken, other));
    });
}
/** A board asks this for all of its parts, and does so while a hand is down. So it takes no function for each edge. */
const isOn = (one: Rect, two: Rect): boolean =>
  one.x < two.x + two.wide &&
  two.x < one.x + one.wide &&
  one.y < two.y + two.high &&
  two.y < one.y + one.high;
/** A part that lies on a board, and how large each of its looks is by itself. */
export interface Shelved extends Rect {
  readonly name: string;
  readonly looks: readonly Size[];
}
/**
 * The same for all parts of a board at once, by their names. The looks of one don't lie on those of another either. A part
 * that has none, or no room for them, isn't in there.
 */
export function shelvesFor(
  parts: readonly Shelved[],
  lying: readonly (Rect & { readonly name: string })[],
): ReadonlyMap<string, Shelf> {
  const shelves = new Map<string, Shelf>();
  const taken: Rect[] = [];
  for (const part of parts.filter(({ looks }) => looks.length > 0)) {
    const others = lying.filter(({ name }) => name !== part.name);
    const shelf = shelfFor(part, part.looks, [...others, ...taken]);
    if (shelf) {
      shelves.set(part.name, shelf);
      taken.push(takenBy(shelf));
    }
  }
  return shelves;
}
/** How much room a part takes with all its looks, where nothing is in the way. */
export function roomFor(part: Size, looks: readonly Size[]): Size {
  const rect = { x: 0, y: 0, ...part };
  const [way] = waysFor(part);
  if (looks.length === 0 || !way) {
    return part;
  }
  const { wide, high } = spanOf([rect, ...way(rect, looks).rects]);
  return { wide, high };
}
/**
 * So many looks a part has at the most: one for each state of a box in it and for whatever lies on top, and the usual one.
 * That's enough to keep some room for them, and takes much less than to find out which ones they are.
 */
export function mostLooks(part: Box): number {
  const countIn = ({ inside = [] }: Box): number => {
    const states = new Set(inside.flatMap(statesOf)).size;
    const tops = inside.filter(({ over }) => over !== undefined).length;
    return inside.reduce((sum, kid) => sum + countIn(kid), states + tops);
  };
  const count = countIn(part);
  return count > 0 ? count + 1 : 0;
}
/** With the words above them, and as far from anything else as from each other. */
function takenBy({ rects }: Shelf): Rect {
  const { x, y, wide, high } = spanOf(rects);
  return { x: x - GAP, y: y - ABOVE, wide: wide + GAP * 2, high: high + ABOVE + GAP };
}
type WayTo = (part: Rect, looks: readonly Size[]) => Shelf;
const isFlat = ({ wide, high }: Size): boolean => high < wide * FLAT;
const isSmall = ({ wide, high }: Size): boolean => Math.max(wide, high) < SMALL;
const waysFor = (part: Size): readonly WayTo[] =>
  isFlat(part) ? [below, beside] : [beside, below];

function beside(part: Rect, looks: readonly Size[]): Shelf {
  const { y, wide, high } = part;
  const at = [end(part, 0) + APART, y] as const;
  if (isFlat(part) || isSmall(part)) {
    const across = isFlat(part) ? 1 : Math.floor((LINE + GAP) / (wide + GAP));
    return { scale: 1, rects: inLines(at, looks, 1, across) };
  }
  const scale = Math.min(0.5, (high - ABOVE) / 2 / high);
  return { scale, rects: inLines(at, looks, scale, Math.ceil(looks.length / 2)) };
}
function below(part: Rect, looks: readonly Size[]): Shelf {
  const { x, wide } = part;
  const isWhole = isFlat(part) || isSmall(part);
  const scale = isWhole ? 1 : (wide - GAP) / 2 / wide;
  return { scale, rects: inLines([x, end(part, 1) + ABOVE], looks, scale, isWhole ? 1 : 2) };
}
/** So many of them in each line. A line is as high as the highest look in it. */
function inLines(
  [left, top]: readonly [x: number, y: number],
  looks: readonly Size[],
  scale: number,
  across: number,
): readonly Rect[] {
  let [x, y, high] = [left, top, 0];
  return looks.map((look, k) => {
    if (k > 0 && k % across === 0) {
      [x, y, high] = [left, y + high + ABOVE, 0];
    }
    const rect = { x, y, wide: look.wide * scale, high: look.high * scale };
    [x, high] = [end(rect, 0) + GAP, Math.max(high, rect.high)];
    return rect;
  });
}
