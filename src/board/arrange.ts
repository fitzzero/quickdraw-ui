// Where everything lies on a board. Whoever drew a page has put it somewhere. All others, such as those of an
// agent or of a text, find a place by themselves. And nothing lies on anything else: a page that has grown
// pushes down what is below it, for as long as it's that long.
import { end, type Point, type Rect } from "#board/rect";
import { PAGE_GAP, WORDS_GAP } from "#board/view";

export interface Sized {
  readonly name: string;
  readonly wide: number;
  readonly high: number;
  /** It's a sentence, and no page. */
  readonly isWords?: boolean;
}
interface Placed extends Sized, Rect {}
/** The room beside a page, and the one below it, where the name of the next one stands. */
const [BESIDE, BELOW] = [90, 130];

/** The places of all pages, and of what else has a place, by their names. */
export function arrange(
  all: readonly Sized[],
  places: ReadonlyMap<string, Point>,
): ReadonlyMap<string, Point> {
  const own = all.flatMap(({ name, ...size }) => {
    const at = places.get(name);
    return at ? [{ x: at[0], y: at[1], ...size }] : [];
  });
  return apart(all, own.length === 0 ? inRows(all) : besideOthers(all, places, own));
}
/** Goes from above to below, and moves down whatever would lie on something that has its place already. */
function apart(
  all: readonly Sized[],
  places: ReadonlyMap<string, Point>,
): ReadonlyMap<string, Point> {
  const wanted = all.map((one): Placed => {
    const [x, y] = places.get(one.name) ?? [0, 0];
    return { ...one, x, y };
  });
  const byHeight = (one: Rect, two: Rect): number => one.y - two.y || one.x - two.x;
  const there: Placed[] = [];
  for (const one of wanted.sort(byHeight)) {
    // Those above come first. So whatever pushes it further down leaves it free of the ones before.
    const y = there.reduce((now, other) => below({ ...one, y: now }, other), one.y);
    there.push({ ...one, y });
    there.sort(byHeight);
  }
  return new Map(there.map(({ name, x, y }) => [name, [x, y] as const]));
}
/** How far down something has to be so that it doesn't lie on this other one. Mostly it doesn't. */
function below(one: Placed, other: Placed): number {
  // Two sentences may be as near to each other as somebody likes.
  if (one.isWords && other.isWords) {
    return one.y;
  }
  const [, gap] = one.isWords || other.isWords ? WORDS_GAP : PAGE_GAP;
  const isBeside = one.x >= end(other, 0) || end(one, 0) <= other.x;
  const isApart = one.y >= end(other, 1) + gap - 0.01 || end(one, 1) + gap <= other.y + 0.01;
  return isBeside || isApart ? one.y : end(other, 1) + gap;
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
