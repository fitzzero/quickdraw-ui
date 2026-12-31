// How high above the board one sees something, and where in the window that is from the side.
import { cornersOf } from "#board/keep";
import { rectOf } from "#board/lay";
import { holds, type Point, type Rect, spanOf } from "#board/rect";
import type { High } from "#board/turn";
import { heightsNow } from "#web/board/seen";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { highOn, standsOn } from "#web/board/turned";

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
