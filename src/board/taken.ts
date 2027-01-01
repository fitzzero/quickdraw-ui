// A look of a part that somebody takes from beside it: the box that shows the part like that, as long as only a hand has it, and
// what everybody else hears once it's on a page.
import type { Change } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { type Box, type Facts, packedStates, type Tree } from "#bones/tree";
import { freeName } from "#board/fit";
import { isLikeLook } from "#board/keep-only";
import { statesNow } from "#board/states";
import type { Look } from "#lab/looks";

/** What somebody takes: this part, always in these states. */
export interface Taken {
  readonly part: string;
  readonly as: Facts["as"];
}
/** The part as one sees it in this look. The usual one needs no word. And for what lies on top in a look, there is none. */
export function takenFrom(tree: Tree, part: string, { states }: Pick<Look, "states">): Taken {
  const isIt = (as: readonly string[]): boolean => isLikeLook(tree, part, as, states);
  const all = [...states.keys()].flatMap((path) => statesNow(tree, states, path));
  // One that needs another one brings that along, and only to where it needs it. So now and then, less says it better.
  const less = [...states.values()].flatMap(({ is }) => is ?? []);
  return { part, as: packedStates(!isIt(all) && isIt(less) ? less : all) };
}
/** A drawing with one page more, and the address of the box in there. */
export interface InHand {
  readonly tree: Tree;
  readonly path: string;
}
export function handWith(tree: Tree, { part, as }: Taken): InHand {
  const page = freeName("Hand", tree.boxes);
  const box: Box = { name: nameIn(part), same: part, ...(as !== undefined && { as }) };
  return {
    tree: { ...tree, boxes: [...tree.boxes, { name: page, kind: "screen", inside: [box] }] },
    path: join(page, box.name),
  };
}
/** Whether a page can show it. No part can be in itself, nor in a page that it shows. */
export function canShow(tree: Tree, page: string, { part }: Taken): boolean {
  const name = freeName(nameIn(part), entryAt(tree, page)?.box.inside ?? []);
  return change(tree, [{ do: "add", into: page, box: { name, same: part } }]).wrong.length === 0;
}
/** The same changes for everybody else. For them it's a new box, and it was never anywhere. */
export function forAll({ tree, path }: InHand, changes: readonly Change[]): readonly Change[] {
  const hand = around(path);
  const all: Change[] = [];
  let [now, at] = [tree, path];
  for (const one of changes) {
    const box = entryAt(now, at)?.box;
    if (one.do === "move" && one.box === at && box) {
      const { into = "", place } = one;
      all.push({ do: "add", into, box, ...(place && { place }) });
      at = join(into, box.name);
    } else if (one.do === "rename" && one.box === at && isIn(at, hand)) {
      // It has got its name on the way.
      at = join(hand, one.name);
    } else {
      all.push(one);
    }
    now = change(now, [one]).tree;
  }
  return all;
}
