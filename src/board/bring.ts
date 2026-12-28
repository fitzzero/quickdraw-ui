// Somebody takes a look of a part and puts it into a page. From then on, that page shows the part, always in this state. A hand
// carries it like any other box: as if it came from a page that only this hand knows. A box that shows the part already is
// only in another state then, and no second one comes beside it.
import type { Change } from "#bones/act";
import { around, entryAt, find, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { type Box, type Facts, isSame, packedStates, type Tree } from "#bones/tree";
import { drop } from "#board/drop";
import { freeName } from "#board/fit";
import { type Laid, pathOf, rectOf } from "#board/lay";
import { type Carry, plainly, type Reading } from "#board/reading";
import { holds, type Point } from "#board/rect";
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
const statesOf = ({ look: { states } }: Taken): Facts["as"] =>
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
/** The same changes for everybody else. For them it's a new box, and it was never anywhere. */
function forAll({ tree, path }: InHand, changes: readonly Change[]): readonly Change[] {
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

/** What it means to let go of it here, and the changes for that. */
export function bringTo(laid: Laid, taken: Taken, carry: Omit<Carry, "box">): Reading | undefined {
  const there = showing(laid, taken.part, carry.at);
  if (there !== undefined) {
    return plainly(laid, "inside", showsAs(laid.tree, there, statesOf(taken)), there);
  }
  const held = handWith(laid.tree, taken);
  const reading = drop({ ...laid, tree: held.tree }, { ...carry, box: held.path });
  return reading && { ...reading, changes: forAll(held, reading.changes) };
}
/** The box below the hand that shows this part, also through another one. */
function showing({ tree, page, part }: Laid, name: string, hand: Point): string | undefined {
  const isIt = ({ same }: Box): boolean =>
    same !== undefined && (same === name || isIt(find(tree, same).box));
  return page.cells
    .filter(({ at }) => part.isThere[at] && holds(rectOf(part, at), hand))
    .map(({ at }) => pathOf(page, at))
    .filter((path) => {
      const box = entryAt(tree, path)?.box;
      return box !== undefined && isIt(box);
    })
    .at(-1);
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
