// Where a box stands among its neighbors, and what goes along when it's somewhere else.
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { keep, withAddresses, withInside, within } from "#bones/anew";
import { onPage } from "#bones/on-page";
import { afterFew, renewed } from "#bones/remembered";
import { pointsOf } from "#bones/resolve";
import type { Box, Entry, Tree } from "#bones/tree";

type Boxes = readonly Box[];

/** The boxes in this one. "" is the top level. */
export const listIn = (tree: Tree, into: string): Boxes =>
  into === "" ? tree.boxes : (entryAt(tree, into)?.box.inside ?? []);

/** The tree with something else in the place of one box. */
export function edit(tree: Tree, path: string, anew: (box: Box) => Box): Tree {
  const own = nameIn(path);
  return within(tree, around(path), (list) =>
    list.map((box) => (box.name === own ? anew(box) : box)),
  );
}

/** Where a box goes among its neighbors. A neighbor that's gone means "last". */
export type Where = "first" | "last" | { readonly after: string } | { readonly before: string };

/** The list with a box in its place. */
export function put(list: Boxes, into: string, box: Box, place: Where = "last"): Boxes {
  const k = placeFor(list, into, box, place);
  return [...list.slice(0, k), box, ...list.slice(k)];
}
function placeFor(list: Boxes, into: string, box: Box, place: Where): number {
  if (place === "first") {
    return 0;
  }
  if (place !== "last") {
    const [beside, k] = "after" in place ? [place.after, 1] : [place.before, 0];
    const at = list.findIndex(({ name }) => join(into, name) === beside);
    if (at !== -1) {
      return at + k;
    }
  }
  // What lies on top takes no room, so it stays behind everything that does.
  const onTop = [...list].reverse().findIndex(({ over }) => over === undefined);
  return box.over !== undefined || onTop === -1 ? list.length : list.length - onTop;
}
/** The exact place of a box: behind which one it stands. */
export function placeOf(tree: Tree, path: string): "first" | { readonly after: string } {
  const [into, own] = [around(path), nameIn(path)];
  const list = listIn(tree, into);
  const before = list[list.findIndex(({ name }) => name === own) - 1];
  return before ? { after: join(into, before.name) } : "first";
}

const isPointing = ({ over, same, near, for: field }: Box): boolean =>
  (over ?? same ?? near ?? field) !== undefined;
/** The boxes of a page that lie over, stand beside or repeat others, or are for them. */
const pointingOn = afterFew((page): readonly Entry[] => [...onPage(page).those(isPointing)]);
/** The boxes that lie over, stand beside or repeat the one at this address, or one inside it, or are for it. */
export function pointingInto(tree: Tree, path: string): readonly Entry[] {
  const isIt = (box: Box): boolean =>
    isPointing(box) && pointsOf(box).some(({ to }) => isIn(to, path));
  return tree.boxes.flatMap(
    (page) => pointingOn(page)?.filter(({ box }) => isIt(box)) ?? [...onPage(page).those(isIt)],
  );
}

/** Once a box is somewhere else, everything that pointed to it or into it points there. */
export function follow(before: Tree, after: Tree, from: string, to: string): Tree {
  if (from === to) {
    return after;
  }
  const now = (path: string): string => (isIn(path, from) ? to + path.slice(from.length) : path);
  // All of them at once. One after the other, each would copy the whole list that it stands in.
  const all = new Set(pointingInto(before, from).map(({ path }) => now(path)));
  const pages = new Set([...all].map((path) => path.split(".", 1)[0]));
  const anew = (list: Boxes, into: string): Boxes =>
    keep(
      list.map((box) => {
        const path = join(into, box.name);
        const own = all.has(path) ? withAddresses(box, now) : box;
        return own.inside ? withInside(own, anew(own.inside, path)) : own;
      }),
      list,
    );
  const boxes = keep(
    after.boxes.map((top) => (pages.has(top.name) ? (anew([top], "")[0] ?? top) : top)),
    after.boxes,
  );
  const arrows = before.arrows.map((arrow) =>
    isIn(arrow.from, from) || isIn(arrow.to, from)
      ? { ...arrow, from: now(arrow.from), to: now(arrow.to) }
      : arrow,
  );
  return { boxes: renewed(boxes, after.boxes), arrows: keep(arrows, before.arrows) };
}
