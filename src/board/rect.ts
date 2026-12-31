// Rectangles on a page, measured across (0) and down (1) by the same functions.
import type { Way } from "#bones/place";
import type { Point, Rect } from "#engine/shape";

export type { Point, Rect, Way };
/** A thin line from one point to another, and what stands beside it. */
export type Span = readonly [x: number, y: number, toX: number, toY: number, says?: string];
const BOTH = [0, 1] as const;

export const other = (way: Way): Way => (way === 0 ? 1 : 0);
export const start = ({ x, y }: Rect, way: Way): number => (way === 0 ? x : y);
export const size = ({ wide, high }: Rect, way: Way): number => (way === 0 ? wide : high);
export const end = (rect: Rect, way: Way): number => start(rect, way) + size(rect, way);
export const center = (rect: Rect, way: Way): number => start(rect, way) + size(rect, way) / 2;
export const area = ({ wide, high }: Rect): number => wide * high;

/** The rectangle between two corners, whichever of them comes first. */
export const between = ([ax, ay]: Point, [bx, by]: Point): Rect => ({
  x: Math.min(ax, bx),
  y: Math.min(ay, by),
  wide: Math.abs(ax - bx),
  high: Math.abs(ay - by),
});
/** The same rectangle, but in one direction it goes from here to there. */
export const stretch = (rect: Rect, way: Way, from: number, to: number): Rect =>
  way === 0 ? { ...rect, x: from, wide: to - from } : { ...rect, y: from, high: to - from };
/** Smaller by this much on every side, but never by more than a quarter of it. */
export function shrink({ x, y, wide, high }: Rect, by: number): Rect {
  const [across, down] = [Math.min(by, wide / 4), Math.min(by, high / 4)];
  return { x: x + across, y: y + down, wide: wide - across * 2, high: high - down * 2 };
}

/** How much two of them share in one direction. */
export const meet = (one: Rect, two: Rect, way: Way): number =>
  Math.max(0, Math.min(end(one, way), end(two, way)) - Math.max(start(one, way), start(two, way)));
/** How much of the first one's side the second one covers, from 0 to 1. */
export const shareAcross = (one: Rect, two: Rect, way: Way): number =>
  meet(one, two, way) / Math.max(1, size(one, way));
/** How many pixels both of them cover. */
export const common = (one: Rect, two: Rect): number => meet(one, two, 0) * meet(one, two, 1);
/** How much of the first one lies in the second one, from 0 to 1. */
export const share = (one: Rect, two: Rect): number =>
  area(one) === 0 ? 0 : common(one, two) / area(one);

/** Whether a point lies in it, or not further away than `by`. */
export const holds = (rect: Rect, point: Point, by = 0): boolean =>
  BOTH.every((way) => point[way] >= start(rect, way) - by && point[way] <= end(rect, way) + by);
/** Whether the first one lies in the second one, and stays away from its edges by this much. */
export const isDeepIn = (one: Rect, two: Rect, by: Point): boolean =>
  BOTH.every(
    (way) => start(one, way) > start(two, way) + by[way] && end(one, way) < end(two, way) - by[way],
  );
/** So much of the way from one point to another is done where it gets into this one, from 0 to 1. It can also go past that. */
export function shareInto(rect: Rect, from: Point, to: Point, by = 0): number | undefined {
  let [first, last] = [0, 1];
  for (const way of BOTH) {
    const long = to[way] - from[way] || 1e-9;
    const one = (start(rect, way) - by - from[way]) / long;
    const two = (end(rect, way) + by - from[way]) / long;
    [first, last] = [Math.max(first, Math.min(one, two)), Math.min(last, Math.max(one, two))];
  }
  return first <= last ? first : undefined;
}
/** How far the four edges of two rectangles are apart, half of it all. */
export const distance = (one: Rect, two: Rect): number =>
  (apart(one, two, 0) + apart(one, two, 1)) / 2;
const apart = (one: Rect, two: Rect, way: Way): number =>
  Math.abs(start(one, way) - start(two, way)) + Math.abs(end(one, way) - end(two, way));
/** The smallest one that holds all of these. */
export function spanOf(rects: readonly Rect[]): Rect {
  const from = (way: Way): number => Math.min(...rects.map((rect) => start(rect, way)));
  const to = (way: Way): number => Math.max(...rects.map((rect) => end(rect, way)));
  return { x: from(0), y: from(1), wide: to(0) - from(0), high: to(1) - from(1) };
}
