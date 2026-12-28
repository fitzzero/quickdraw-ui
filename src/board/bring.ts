// Somebody takes a look of a part and puts it into a page. From then on, that page shows the part, always in this state. A hand
// carries it like any other box: as if it came from a page that only this hand knows.
import type { Change } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { type Box, packedStates, type Tree } from "#bones/tree";
import { freeName } from "#board/fit";
import type { Look } from "#lab/looks";

/** A drawing with one page more, and the address of the box in there. */
export interface InHand {
  readonly tree: Tree;
  readonly path: string;
}
/** A box that shows the part. The usual look needs no word, and for what lies on top in a look, there is none. */
export function handWith(tree: Tree, part: string, { states }: Pick<Look, "states">): InHand {
  const page = freeName("Hand", tree.boxes);
  const as = packedStates([...states.values()].flatMap(({ is }) => is ?? []));
  const box: Box = { name: nameIn(part), same: part, ...(as !== undefined && { as }) };
  return {
    tree: { ...tree, boxes: [...tree.boxes, { name: page, kind: "screen", inside: [box] }] },
    path: join(page, box.name),
  };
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
