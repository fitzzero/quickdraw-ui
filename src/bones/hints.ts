// What somebody should know about a drawing, although nothing in it is wrong or left out.
import { partOf } from "#bones/address";
import type { Each, Fail } from "#bones/resolve";
import { statesWithin } from "#bones/shown-as";
import { asOf, type Box, type Tree } from "#bones/tree";
import { nearestOf } from "#bones/words";

/**
 * Says which boxes show a part in a state that nothing in there knows. They keep saying it: somebody can still draw that
 * state, or has only just taken its last box away.
 */
export const hintTo =
  (fail: Fail): Each =>
  (tree, { box, path }, of) => {
    const what = unknownState(tree, box);
    if (what !== undefined) {
      fail({ box: path, what, of });
    }
  };
export function unknownState(tree: Tree, box: Box): string | undefined {
  const [as, { same }] = [asOf(box), box];
  if (same === undefined || as.length === 0) {
    return undefined;
  }
  const known = statesWithin(tree, partOf(tree, box));
  const other = as.find((one) => !known.includes(one));
  if (other === undefined) {
    return undefined;
  }
  const guess = nearestOf(other, known);
  const ask = guess === undefined ? "" : `. Did you mean "${guess}"?`;
  return `nothing in "${same}" is only in "${other}"${ask}`;
}
