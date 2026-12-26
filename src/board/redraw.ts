// The tree after some changes, and nothing else. `change` makes the same tree. It also checks it, says
// what it did and finds what takes that back, which is too much for all the places that a box could
// take while a hand moves.
import type { Change } from "#bones/act";
import { around, isIn } from "#bones/address";
import { none, withFacts, within } from "#bones/anew";
import { change } from "#bones/change";
import { edit, pointingInto, put } from "#bones/edit";
import type { Box, Tree } from "#bones/tree";

export const redraw = (tree: Tree, changes: readonly Change[]): Tree =>
  changes.some((one) => one.do === "move" && isPointedTo(tree, one.box))
    ? change(tree, changes).tree
    : changes.reduce(redo, tree);

/** Whether an arrow or another box points to this one, or to one in it. Those go along, and `change` knows how. */
const isPointedTo = (tree: Tree, box: string): boolean =>
  tree.arrows.some(({ from, to }) => isIn(from, box) || isIn(to, box)) ||
  pointingInto(tree, box).length > 0;

function redo(tree: Tree, one: Change): Tree {
  if (one.do === "add") {
    const { into = "", box, place } = one;
    return within(tree, into, (list) => put(list, into, box, place));
  }
  if (one.do === "set") {
    const facts = { ...one.facts, ...none(one.not ?? []) };
    return edit(tree, one.box, (box) => withFacts(box, facts));
  }
  const moved = one.do === "move" && boxAt(tree, one.box);
  if (!moved) {
    return change(tree, [one]).tree;
  }
  const { box: path, into = around(path), place } = one;
  const left = within(tree, around(path), (list) => list.filter((box) => box !== moved));
  return within(left, into, (list) => put(list, into, moved, place));
}
/** Goes down by the names. `entryAt` would list the whole page first, for a tree that's gone in a moment. */
function boxAt({ boxes }: Tree, path: string): Box | undefined {
  let list = boxes;
  let box: Box | undefined;
  for (const name of path.split(".")) {
    box = list.find((one) => one.name === name);
    list = box?.inside ?? [];
  }
  return box;
}
