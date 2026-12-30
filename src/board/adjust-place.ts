// The changes for another place in the box around it: one of nine, or all of the room. They end up as the same words as
// those of a hand that carries the box there.
import type { Change } from "#bones/act";
import type { Sits, Way } from "#bones/place";
import type { Facts } from "#bones/tree";
import { columnOf, type There, thereIn } from "#board/about";
import { saidIn, SIZES } from "#board/adjust-size";
import { again, isSmallCell } from "#board/again";
import { Draft } from "#board/draft";
import { hasContent, isAsTable, type Kid, type Laid, rectOf } from "#board/lay";
import { other, size } from "#board/rect";
import { placeFor } from "#board/size";

export { sized } from "#board/adjust-size";
export type Spot = "start" | "middle" | "end";
type Cell = There["cell"];

/**
 * What takes the rest can't stand in the middle beside that: one word for the middle would mean both ways. Only a small one
 * in a row stands there without a word. And a row of a table is as wide as that, so it can only be higher up or further down.
 */
export const canStandAt = (
  { cell, box, home }: Pick<There, "cell" | "box" | "home">,
  spots: readonly [across: Spot, down: Spot],
): boolean =>
  isAsTable(cell)
    ? spots[0] === "start"
    : !box.rest || !home || isSmallCell(cell, home.along) || spots[other(home.along)] !== "middle";
/** What takes the rest has no place along the others, so there it stays that. */
export function placed(
  laid: Laid,
  path: string,
  spots: readonly [across: Spot, down: Spot],
): readonly Change[] {
  const there = thereIn(laid, path);
  const draft = new Draft();
  if (there?.home && there.kid) {
    placeAmong(draft, laid, there.home.along, there.kid, spots);
  } else if (there) {
    const at = placeFor(...spots);
    draft.set(path, { ...keeps(laid, there, 0), ...keeps(laid, there, 1), ...(at && { at }) });
  }
  return draft.changes;
}
function placeAmong(
  draft: Draft,
  laid: Laid,
  along: Way,
  kid: Kid,
  spots: readonly [across: Spot, down: Spot],
): void {
  const { cell, box, path } = kid;
  const way = other(along);
  const [long, wide] = [spots[along], spots[way]];
  // In a table, a box without a word is as wide as its column. And only the head says which of them takes the rest.
  const [column, isOpen] = [columnOf(laid, cell), isAsColumn(laid, cell)];
  const isRest = box.rest === true && column?.isTeller !== false;
  const stand = {
    along: long === "start" && !isOpen ? "fill" : long,
    ...{ across: acrossOthers(cell, along, long, wide), isFull: false },
  } as const;
  const { now, not = [] } = again(kid, along, stand, isRest);
  const kept = { ...keeps(laid, kid, way), ...(isOpen && !isRest && keeps(laid, kid, along)) };
  draft.settle(path, box, { now: { ...now, ...kept }, not });
}
/** At the start, no word is needed for what has a size. And a small one in a row needs none for the middle. */
function acrossOthers(cell: Cell, along: Way, long: Spot, wide: Spot): Sits {
  const isPlain = isSmallCell(cell, along)
    ? wide === "middle"
    : wide === "start" && long === "start" && cell.size[other(along)] >= 0;
  return isPlain || isAsTable(cell) ? "fill" : wide;
}
/** Whether a box in a table gets as wide as its column when nothing says where it stands in there. */
const isAsColumn = (laid: Laid, cell: Cell): boolean =>
  cell.column !== undefined && (cell.size[0] < 0 || columnOf(laid, cell) !== undefined);
/** An empty box that fills the room would be gone without that. So it keeps the size that it has now. */
const keeps = (laid: Laid, { cell }: Pick<There, "cell">, way: Way): Facts =>
  cell.size[way] < 0 && cell.sits[way] === "fill" && !hasContent(cell)
    ? { [SIZES[way]]: Math.max(1, Math.round(size(rectOf(laid.part, cell.at), way))) }
    : {};

/**
 * It fills all the room that it's in: across, or both ways when it lies on top, and in a column of a table. One at the bottom
 * stays down there.
 */
export function filled(laid: Laid, path: string): readonly Change[] {
  const { box, home, kid } = thereIn(laid, path) ?? {};
  const draft = new Draft();
  if (home && kid) {
    const { cell } = kid;
    // Not in the middle, because that one word would mean both ways.
    const along = cell.sits[home.along] === "end" && !cell.column ? "end" : "fill";
    const stand = { along, across: "fill", isFull: true } as const;
    const { now, not = [] } = again(kid, home.along, stand, kid.box.rest === true);
    const isNarrow = cell.column !== undefined && !isAsColumn(laid, cell);
    draft.settle(path, kid.box, { now, not: isNarrow ? [...not, "wide"] : not });
  } else if (box) {
    draft.set(path, {}, saidIn(box, ["at", "wide", "high", "lines"]));
  }
  return draft.changes;
}
