// Card tracks and line widths that both the engine and the HTML twin share before the engine loads.
import type { Way } from "#bones/place";
import { type Cell, type Cells, isHollow, isLifted, isRowList } from "#engine/page";

/** A row that is just as wide as what is in it has room for that, however a browser rounds. */
export const TINY = 0.05;

export const padsOf = ({ look, foot = 0 }: Cell, way: Way): number =>
  way === 0 ? look.padX * 2 + look.lead + look.tail : look.padY * 2 + foot;
/** No box gets smaller than its padding, unless that stands one step further in. */
export const slimmest = (cell: Cell, way: Way): number => (isHollow(cell) ? 0 : padsOf(cell, way));
/** The size that the drawing gives it, but no less than its padding. */
export const givenSize = (cell: Cell, way: Way): number =>
  Math.max(cell.size[way], slimmest(cell, way));

/** How wide a box that takes the rest of a line in a wrapping row wants to be at least. */
export function leastRest(cell: Cell): number {
  const own = (isRowList(cell) ? cell.rows?.cells[0] : undefined) ?? cell;
  return Math.max(own.size[0] >= 0 ? givenSize(own, 0) : 0, cell.wants ?? 0);
}
/** Whether a box or a list in a row fills the width of its line. */
export const fillsLine = (cell: Cell): boolean =>
  Boolean(
    cell.box.rest || (isRowList(cell) && cell.box.wraps === true && cell.pitch !== undefined),
  );

/** How many cards of at least `wide` pixels fit beside each other in `room`, capped at `limit`. */
export function colsIn(
  room: number,
  wide: number,
  gap: number,
  limit = Number.POSITIVE_INFINITY,
): number {
  const free = Math.max(0, room);
  const step = Math.min(free, wide) + gap;
  const fit = step <= 0 ? 1 : Math.max(1, Math.floor((free + TINY + gap) / step));
  return limit > 0 ? Math.min(limit, fit) : fit;
}

/** A uniform card grid in a wrapping row, where a partial last line keeps the width of the cards above it. */
export interface Grid {
  readonly wide: number;
  readonly teller: Cell;
  readonly isRest: boolean;
}
export function gridOf(cell: Cell, list?: Cells): Grid | undefined {
  return isRowList(cell) ? listGridOf(cell) : boxGridOf(cell, list);
}
const canGrid = ({ isWide, lined, column }: Cell): boolean => Boolean(isWide && !lined && !column);
function listGridOf(cell: Cell): Grid | undefined {
  const teller = canGrid(cell) && cell.box.wraps === true ? cell.rows?.cells[0] : undefined;
  if (!teller) {
    return undefined;
  }
  if (cell.box.rest === true) {
    const wide = leastRest(teller);
    return wide > 0 && teller.sits[0] === "fill" ? { wide, teller, isRest: true } : undefined;
  }
  const wide = cell.pitch !== undefined && teller.size[0] >= 0 ? givenSize(teller, 0) : 0;
  return wide > 0 ? { wide, teller, isRest: false } : undefined;
}
function boxGridOf(cell: Cell, list?: Cells): Grid | undefined {
  if (!canGrid(cell) || !cell.holds || cell.box.wraps !== true || !list) {
    return undefined;
  }
  const kids: Cell[] = [];
  for (let at = cell.at + 1; at < cell.end; at = (list.cells[at] as Cell).end) {
    const kid = list.cells[at] as Cell;
    if (!isLifted(kid)) {
      kids.push(kid);
    }
  }
  const [first] = kids;
  const wide = first ? leastRest(first) : 0;
  return first && wide > 0 && kids.every((kid) => isUniformCard(kid, wide))
    ? { wide, teller: first, isRest: true }
    : undefined;
}
const isUniformCard = (kid: Cell, wide: number): boolean =>
  !kid.rows &&
  kid.box.rest === true &&
  kid.sits[0] === "fill" &&
  !kid.box.placed &&
  leastRest(kid) === wide;

/** Whether a `many` list in a wrapping row flattens its items directly beside sibling boxes. */
export const isFlatList = (cell: Cell, around: Cell | undefined): boolean =>
  isRowList(cell) &&
  !isLifted(cell) &&
  around?.box.wraps === true &&
  !around.lined &&
  !cell.column &&
  !cell.box.rest &&
  cell.pitch === undefined &&
  !cell.box.placed;
