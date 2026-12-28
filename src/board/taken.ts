// A look of a part that somebody takes from beside it: the box that shows the part like that, as long as only a hand has it, and
// what everybody else hears once it's on a page.
import type { Change } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { type Box, type Facts, isSame, packedStates, type Tree } from "#bones/tree";
import { freeName } from "#board/fit";
import type { Look } from "#lab/looks";

/** What somebody takes: this part, as one sees it in this look. */
export interface Taken {
  readonly part: string;
  readonly look: Pick<Look, "states">;
}
/** A drawing with one page more, and the address of the box in there. */
export interface InHand {
  readonly tree: Tree;
  readonly path: string;
}
/** The usual look needs no word. And for what lies on top in a look, there is none. */
export const statesOf = ({ look: { states } }: Taken): Facts["as"] =>
  packedStates([...states.values()].flatMap(({ is }) => is ?? []));

export function handWith(tree: Tree, taken: Taken): InHand {
  const page = freeName("Hand", tree.boxes);
  const as = statesOf(taken);
  const box: Box = {
    ...{ name: nameIn(taken.part), same: taken.part },
    ...(as !== undefined && { as }),
  };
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

/** One always sees the part in these states there from now on. Without any, the app says it again. */
export function showsAs(tree: Tree, path: string, as: Facts["as"]): readonly Change[] {
  if (isSame(entryAt(tree, path)?.box.as, as)) {
    return [];
  }
  return [
    {
      do: "set",
      box: path,
      ...(as === undefined ? { facts: {}, not: ["as"] } : { facts: { as } }),
    },
  ];
}
