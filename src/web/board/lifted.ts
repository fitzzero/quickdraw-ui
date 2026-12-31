// How high above the board one sees something, and where in the window that is from the side.
import { cornersOf } from "#board/keep";
import { rectOf } from "#board/lay";
import { holds, type Point, type Rect, spanOf } from "#board/rect";
import { floorOf } from "#web/board/floors";
import { heightsNow } from "#web/board/seen";
import type { Surface } from "#web/board/surface";

/**
 * How high above the board one sees the upper face of a box. Whatever else has a name lies on the board: sentences and arrows,
 * also an arrow that begins with the name of a box.
 */
export function faceOf(surface: Surface, path = ""): number {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const at = sheet?.glide.numberOf(path) ?? -1;
  if (!sheet || at < 0) {
    return 0;
  }
  const { foot, thick } = heightsNow(sheet);
  return floorOf(surface.sheets.all, sheet) + (foot[at] ?? 0) + (thick[at] ?? 0);
}
/** How high whatever one sees at this point of the board is from the side: the highest box there, or the board itself. */
export function heightAt(surface: Surface, at: Point): number {
  const sheet = surface.camera && surface.sheetAt(at);
  if (!sheet) {
    return 0;
  }
  const { foot, thick } = heightsNow(sheet);
  const { goal, part } = sheet.glide;
  const point: Point = [at[0] - sheet.at[0], at[1] - sheet.at[1]];
  const highest = goal.page.cells.reduce((most, { at: k, isBare }) => {
    const isThere = !isBare && part.isThere[k] && holds(rectOf(part, k), point);
    return isThere ? Math.max(most, (foot[k] ?? 0) + (thick[k] ?? 0)) : most;
  }, 0);
  return floorOf(surface.sheets.all, sheet) + highest;
}
/**
 * Where one sees the corners of this from here, the upper right one second. It's a rectangle from the front, so high above
 * the board.
 */
export const cornersAside = (
  { angle, pane, view }: Pick<Surface, "angle" | "pane" | "view">,
  rect: Rect,
  height: number,
): readonly Point[] => cornersOf(rect).map((at) => angle.seenIn(pane, at, height * view.zoom));
/** The part of the window in which one sees it. From the front, that's the same rectangle. */
export const rectSeen = (surface: Surface, rect: Rect, height: number): Rect =>
  surface.camera
    ? spanOf(cornersAside(surface, rect, height).map(([x, y]) => ({ x, y, wide: 0, high: 0 })))
    : rect;
