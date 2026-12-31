// How high above the board one sees something, and where in the window that is from the side.
import { cornersOf } from "#board/keep";
import { rectOf } from "#board/lay";
import { center, holds, type Point, type Rect, shareInto, shrink, spanOf } from "#board/rect";
import { putIn } from "#board/spot";
import { type High, standsAt } from "#board/turn";
import { heightsNow } from "#web/board/seen";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { highOn, nowOf, rectAt, standsOn } from "#web/board/turned";

export type { High };
/** Where a box is on its page. One that nobody finds there is on none. */
function boxOf(surface: Surface, path: string): readonly [sheet: Sheet, at: number] | undefined {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const at = sheet?.glide.numberOf(path) ?? -1;
  return sheet && at >= 0 ? [sheet, at] : undefined;
}
/**
 * How high above the board one sees the upper face of a box, or how high on the turned box on which it stands. Whatever else
 * has a name lies on the board: sentences and arrows, also an arrow that begins with the name of a box.
 */
export function faceOf(surface: Surface, path = ""): High {
  const box = boxOf(surface, path);
  return box ? faceOn(surface, ...box) : 0;
}
function faceOn({ sheets }: Surface, sheet: Sheet, at: number): High {
  const { foot, thick } = heightsNow(sheet);
  return highOn(sheets.all, sheet, at, (foot[at] ?? 0) + (thick[at] ?? 0));
}
/**
 * How high above the board the middle of a box is, also of one that stands turned. Whatever stands beside a box is as flat as
 * the board, and so high above it. On the level of a turned box, a point beside that is soon behind the eye.
 */
export function levelBeside(surface: Surface, path: string): number {
  const box = boxOf(surface, path);
  if (!box) {
    return 0;
  }
  const [sheet, at] = box;
  const middle = center(rectAt(sheet, at, nowOf(sheet)), 0);
  return standsAt(middle, faceOn(surface, sheet, at), surface.camera?.open ?? 0)[1];
}
/** A point has no size. And so far from its edge it's still on a box for everybody, also once it's rounded to a tenth. */
const [POINT, INSIDE] = [{ wide: 0, high: 0 }, 0.1];
/**
 * Which point of a box is here in the window, as if that lay flat. Where one sees the thin side of its slab, the level of its
 * face is already beside it, and for a box that stands turned that can be far away. So there, it's the point of its edge where
 * one's look gets into the slab.
 */
export function pointOn(surface: Surface, path: string, at: Point): Point {
  const [high, box] = [faceOf(surface, path), boxOf(surface, path)];
  const point = surface.pointAt(at, high);
  if (!surface.camera || !box || typeof high === "number") {
    return point;
  }
  const [sheet, nth] = box;
  const rect = shrink(rectAt(sheet, nth, nowOf(sheet)), INSIDE);
  const { thick } = heightsNow(sheet);
  const [toX, toY] = surface.pointAt(at, { ...high, height: high.height - (thick[nth] ?? 0) });
  const share = shareInto(rect, point, [toX, toY]) ?? 0;
  const [x, y] = point;
  return putIn(POINT, rect, [x + (toX - x) * share, y + (toY - y) * share]);
}
/** Of several boxes on one page the highest, or the page itself when they aren't all on the same turned box. */
export function highestOf(surface: Surface, paths: readonly string[]): string | undefined {
  const all = paths.flatMap((path) => {
    const [sheet, at] = boxOf(surface, path) ?? [];
    const { foot = [], thick = [] } = sheet ? heightsNow(sheet) : {};
    return sheet && at !== undefined
      ? [{ path, on: standsOn(sheet, at), high: (foot[at] ?? 0) + (thick[at] ?? 0) }]
      : [];
  });
  const [first, ...others] = all.sort((one, two) => two.high - one.high);
  return first && others.some(({ on }) => on !== first.on) ? first.path.split(".")[0] : first?.path;
}
/** How high whatever one sees at this point of the board is from the side: the highest box there, or the board itself. */
export function heightAt(surface: Surface, at: Point): High {
  const sheet = surface.camera && surface.sheetAt(at);
  if (!sheet) {
    return 0;
  }
  const { foot, thick } = heightsNow(sheet);
  const { goal, part } = sheet.glide;
  const point: Point = [at[0] - sheet.at[0], at[1] - sheet.at[1]];
  const highOf = (k: number): number => (foot[k] ?? 0) + (thick[k] ?? 0);
  const highest = goal.page.cells.reduce((most, { at: k, isBare }) => {
    const isThere = !isBare && part.isThere[k] && holds(rectOf(part, k), point);
    return isThere && highOf(k) > highOf(most) ? k : most;
  }, 0);
  return faceOn(surface, sheet, highest);
}
/**
 * Where one sees the corners of this from here, the upper right one second. It's a rectangle from the front, so high above
 * the board.
 */
export function cornersAside(
  { angle, pane, view }: Pick<Surface, "angle" | "pane" | "view">,
  rect: Rect,
  high: High,
): readonly Point[] {
  const { camera, height } = angle.through(pane, view, high);
  return cornersOf(rect).map((at) => angle.seenIn(pane, at, height, camera));
}
/** The part of the window in which one sees it. From the front, that's the same rectangle. */
export const rectSeen = (surface: Surface, rect: Rect, high: High): Rect =>
  surface.camera
    ? spanOf(cornersAside(surface, rect, high).map(([x, y]) => ({ x, y, wide: 0, high: 0 })))
    : rect;
