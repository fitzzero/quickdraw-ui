// How far above the board a page begins, or below it, for whoever looks from the side.
import { floorsOn } from "#board/in-front";
import { common, type Point, type Rect, spanOf } from "#board/rect";
import { heightsOn } from "#board/stands-out";
import type { Camera } from "#board/turn";
import { type Pane, rectOnPane, type View } from "#board/view";
import type { Tree } from "#bones/tree";
import { STEP } from "#engine/heights";
import { rectOn, type Sheet } from "#web/board/sheets";

const known = new WeakMap<Tree, ReadonlyMap<string, number>>();
/** `all` has every page, and can have more. A picture of a part, and whatever is in a hand, always lies on the board. */
export function floorOf(all: readonly Sheet[], { name, laid, picture, isHeld }: Sheet): number {
  const { tree } = laid;
  const floors = known.get(tree) ?? floorsFrom(tree, all);
  known.set(tree, floors);
  return picture || isHeld ? 0 : (floors.get(name) ?? 0);
}
function floorsFrom(tree: Tree, all: readonly Sheet[]): ReadonlyMap<string, number> {
  const pages = new Map(all.flatMap((one) => (one.picture || one.isHeld ? [] : [[one.name, one]])));
  return floorsOn(tree, (name) => {
    const page = pages.get(name);
    return page ? heightsOn(page.laid).top : 0;
  });
}
/** How high the lowest page floats. */
export const lowestOf = (all: readonly Sheet[]): number =>
  Math.min(...all.map((sheet) => floorOf(all, sheet)).filter((floor) => floor > 0));
/**
 * Says of a part of the flat window whether a page that floats covers any of it, where the arrows lie, for whoever looks from
 * there. All layers are parallel. So what a page covers is a rectangle again, only larger, and further away from the point
 * below the eye.
 */
export function coveredBy(
  all: readonly Sheet[],
  { view, pane }: { readonly view: View; readonly pane: Pane },
  { eye: [across, down, above], rise, most }: Camera,
): (rect: Rect) => boolean {
  const by = view.zoom * rise;
  const eye: Point = [pane.wide / 2 + across, pane.high / 2 + down];
  const covers = all.flatMap((sheet): readonly Rect[] => {
    const floor = floorOf(all, sheet);
    if (floor <= 0 || floor * by > most) {
      return [];
    }
    const rect = rectOnPane(view, pane, rectOn(sheet));
    const highest = Math.min((floor + heightsOn(sheet.laid).top) * by, most);
    const ways = [floor * by, highest].map((height): Rect => {
      const larger = (above - STEP * by) / (above - height);
      const [x, y] = [rect.x - eye[0], rect.y - eye[1]];
      return {
        ...{ x: eye[0] + x * larger, y: eye[1] + y * larger },
        ...{ wide: rect.wide * larger, high: rect.high * larger },
      };
    });
    return [spanOf(ways)];
  });
  return (rect) => covers.some((page) => common(page, rect) > 0);
}
