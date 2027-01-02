// What stands beside each other in a row. Mostly that's all of it. When the row wraps, or somebody has set larger letters,
// what has no room left goes on in a new line, and this finds the same lines and card tracks as a browser.
import type { Sits } from "#bones/place";
import { cellAt, gapsIn, type Line, most, type Node, sum } from "#engine/laying";
import { isLifted } from "#engine/page";
import { colsIn, type Grid, gridOf, isFlatList, TINY } from "#engine/wraps";

export { colsIn, type Grid, gridOf, isFlatList };

export const further = (one: Sits, other: Sits): Sits =>
  [one, other].includes("end") ? "end" : [one, other].includes("middle") ? "middle" : "start";

/**
 * Which boxes of a row stand beside each other. Whatever has no room there any more begins a new line, as in every browser,
 * and so does a spacer, although all that it takes is the gap that it gives back. `wideOf` says how wide a box is at least.
 */
export function linesIn(node: Node, room: number, wideOf: (kid: Node) => number): readonly Line[] {
  const { gap } = node.cell.look;
  const lines: Line[] = [];
  let [used, spacers, passed]: [number, number, number[]] = [0, 0, []];
  const end = (): void => {
    const sideOf = (some: number): Sits =>
      some === 0 ? "start" : some < spacers ? "middle" : "end";
    lines.at(-1)?.sides.push(...passed.map(sideOf));
    [spacers, passed] = [0, []];
  };
  for (const kid of inTurn(node)) {
    const wide = kid ? wideOf(kid) : -gap;
    used += gap + wide;
    if (lines.length === 0 || used > room + TINY) {
      end();
      used = wide;
      lines.push({ kids: [], sides: [] });
    }
    if (kid) {
      lines.at(-1)?.kids.push(kid);
      passed.push(spacers);
    } else {
      spacers += 1;
    }
  }
  end();
  return lines;
}
export const lineHigh = ({ kids }: Pick<Node, "kids">): number => most(kids.map((kid) => kid.high));
/** How high the boxes of a row are, or all of its lines together. */
export const rowHigh = (node: Node): number =>
  node.cell.wraps ? sum(node.lines.map(lineHigh)) + gapsIn(node.cell, node.lines) : lineHigh(node);
/**
 * The boxes of a row that are there, and nothing for each spacer that the twin writes between them. A box in the middle or at
 * the end takes everything behind it along, also while it isn't there itself.
 */
function* inTurn({ part: { list }, cell, kids }: Node): Generator<Node | undefined> {
  let [side, nth]: [Sits, number] = ["start", 0];
  for (let at = cell.at + 1; at < cell.end; at = cellAt(list, at).end) {
    const kid = cellAt(list, at);
    const next: Sits = isLifted(kid) ? side : further(side, kid.sits[0]);
    if (next !== side) {
      yield undefined;
    }
    side = next;
    const found = kids[nth]?.cell === kid ? kids[nth++] : undefined;
    if (found && isFlatList(kid, cell)) {
      yield* found.kids;
    } else if (found) {
      yield found;
    }
  }
  // Those of a list are its rows.
  yield* kids.slice(nth);
  if (side === "middle") {
    yield undefined;
  }
}
