// New trees out of old ones. Only what is on the way to a change becomes a new object, and
// everything else is shared. So whoever compares sees at once what has stayed.
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { keep, withAddresses, withInside } from "#bones/resolve";
import { type Box, entriesOf, type Entry, type Tree } from "#bones/tree";

type Boxes = readonly Box[];

/** The boxes in this one. "" is the top level. */
export const listIn = (tree: Tree, into: string): Boxes =>
  into === "" ? tree.boxes : (entryAt(tree, into)?.box.inside ?? []);

/** The tree with another list in one box. "" is the top level. */
export function within(tree: Tree, into: string, anew: (list: Boxes) => Boxes): Tree {
  const go = (list: Boxes, [first, ...names]: readonly string[]): Boxes =>
    first === undefined
      ? anew(list)
      : list.map((box) =>
          box.name === first ? withInside(box, go(box.inside ?? [], names)) : box,
        );
  return { ...tree, boxes: go(tree.boxes, into === "" ? [] : into.split(".")) };
}

/** The tree with something else in the place of one box. */
export const edit = (tree: Tree, path: string, anew: (box: Box) => Box): Tree =>
  within(tree, around(path), (list) =>
    list.map((box) => (box.name === nameIn(path) ? anew(box) : box)),
  );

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
  const into = around(path);
  const list = listIn(tree, into);
  const before = list[list.findIndex(({ name }) => name === nameIn(path)) - 1];
  return before ? { after: join(into, before.name) } : "first";
}

const known = new WeakMap<Box, ReadonlyMap<Entry, readonly string[]>>();
/** The boxes on one page that lie over, stand beside or repeat others, with the addresses of those. */
function pointingOn(top: Box): ReadonlyMap<Entry, readonly string[]> {
  const before = known.get(top);
  if (before) {
    return before;
  }
  const all = entriesOf(top).map((entry) => {
    const { over, near = [], same } = entry.box;
    return [entry, [over ?? [], near.map(({ to }) => to), same ?? []].flat()] as const;
  });
  const pointing = new Map(all.filter(([, to]) => to.length > 0));
  known.set(top, pointing);
  return pointing;
}
/** The boxes that lie over, stand beside or repeat the one at this address, or one inside it. */
export const pointingInto = (tree: Tree, path: string): readonly Entry[] =>
  tree.boxes.flatMap((top) =>
    [...pointingOn(top)].flatMap(([entry, to]) =>
      to.some((address) => isIn(address, path)) ? [entry] : [],
    ),
  );

/** Once a box is somewhere else, everything that pointed to it or into it points there. */
export function follow(before: Tree, after: Tree, from: string, to: string): Tree {
  if (from === to) {
    return after;
  }
  const now = (path: string): string => (isIn(path, from) ? to + path.slice(from.length) : path);
  const { boxes } = pointingInto(before, from).reduce(
    (tree, { path }) => edit(tree, now(path), (box) => withAddresses(box, now)),
    after,
  );
  const arrows = before.arrows.map((arrow) =>
    isIn(arrow.from, from) || isIn(arrow.to, from)
      ? { ...arrow, from: now(arrow.from), to: now(arrow.to) }
      : arrow,
  );
  return { boxes, arrows: keep(arrows, before.arrows) };
}
