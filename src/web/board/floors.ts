// How far above the board a page begins, or below it, for whoever looks from the side.
import { floorsOn } from "#board/in-front";
import { heightsOn } from "#board/stands-out";
import type { Tree } from "#bones/tree";
import type { Sheet } from "#web/board/sheets";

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
