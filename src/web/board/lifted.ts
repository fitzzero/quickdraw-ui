// How high above the board one sees something, and where in the window that is from the side.
import { cornersOf } from "#board/keep";
import { rectOf } from "#board/lay";
import { holds, type Point, type Rect, spanOf } from "#board/rect";
import { heightsNow } from "#web/board/seen";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** How high above the board one sees the upper face of a box. */
export function faceOf(surface: Surface, path = ""): number {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  if (!sheet) {
    return 0;
  }
  const { foot, thick } = heightsNow(sheet);
  const at = sheet.glide.numberOf(path);
  return (foot[at] ?? 0) + (thick[at] ?? 0);
}
/** How high whatever one sees at this point of the board is from the side: the highest box there, or the board itself. */
export function heightAt(surface: Surface, at: Point): number {
  const sheet = surface.camera && surface.sheetAt(at);
  return sheet ? heightOn(sheet, [at[0] - sheet.at[0], at[1] - sheet.at[1]]) : 0;
}
/** The same for a point of a page. */
export function heightOn(sheet: Sheet, point: Point): number {
  const { foot, thick } = heightsNow(sheet);
  const { page, part } = sheet.laid;
  return page.cells.reduce((highest, { at, isBare }) => {
    const isThere = !isBare && part.isThere[at] && holds(rectOf(part, at), point);
    return isThere ? Math.max(highest, (foot[at] ?? 0) + (thick[at] ?? 0)) : highest;
  }, 0);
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
