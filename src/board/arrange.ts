// Where each page lies on a board. Whoever drew one has put it somewhere. All others, such as those of an
// agent or of a text, find a place by themselves.
import { end, type Point, type Rect } from "#board/rect";

export interface Sized {
  readonly name: string;
  readonly wide: number;
  readonly high: number;
}
/** The room beside a page, and the one below it, where the name of the next one stands. */
const [BESIDE, BELOW] = [90, 130];

/** The places of all pages, by their names. */
export function arrange(
  pages: readonly Sized[],
  places: ReadonlyMap<string, Point>,
): ReadonlyMap<string, Point> {
  const own = pages.flatMap(({ name, ...size }) => {
    const at = places.get(name);
    return at ? [{ x: at[0], y: at[1], ...size }] : [];
  });
  return own.length === 0 ? inRows(pages) : besideOthers(pages, places, own);
}
/** Nobody has put any of them anywhere: rows, in the order of the drawing, about as wide as a window. */
function inRows(pages: readonly Sized[]): ReadonlyMap<string, Point> {
  const area = pages.reduce((sum, { wide, high }) => sum + (wide + BESIDE) * (high + BELOW), 0);
  const most = Math.max(1500, Math.sqrt(area * 1.7));
  const found = new Map<string, Point>();
  let [x, y, row] = [0, 0, 0];
  for (const { name, wide, high } of pages) {
    if (x > 0 && x + wide > most) {
      [x, y, row] = [0, y + row + BELOW, 0];
    }
    found.set(name, [x, y]);
    x += wide + BESIDE;
    row = Math.max(row, high);
  }
  return found;
}
/** Beside the page that comes before it in the drawing, or as near to that as there is room. */
function besideOthers(
  pages: readonly Sized[],
  places: ReadonlyMap<string, Point>,
  own: readonly Rect[],
): ReadonlyMap<string, Point> {
  const found = new Map<string, Point>();
  const taken = [...own];
  let next: Point = [own[0]?.x ?? 0, own[0]?.y ?? 0];
  for (const { name, wide, high } of pages) {
    const at = places.get(name);
    const rect = { x: next[0], y: next[1], wide, high };
    const [x, y] = at ?? freeBeside(rect, taken);
    if (!at) {
      taken.push({ ...rect, x, y });
    }
    found.set(name, [x, y]);
    next = [x + wide + BESIDE, y];
  }
  return found;
}
/** Goes to the right until nothing is in the way. */
function freeBeside(rect: Rect, taken: readonly Rect[]): Point {
  const other = taken.find(
    (one) =>
      rect.x < end(one, 0) + BESIDE / 2 &&
      end(rect, 0) + BESIDE / 2 > one.x &&
      rect.y < end(one, 1) + BELOW / 2 &&
      end(rect, 1) + BELOW / 2 > one.y,
  );
  return other ? freeBeside({ ...rect, x: end(other, 0) + BESIDE }, taken) : [rect.x, rect.y];
}
