// How wide the columns of a table are, and where each of them begins. Its head says a number, `rest`, or nothing: then a
// column is as wide as the widest thing in it, for as long as there's room for all of them. A browser shares that out the same
// way, by the tracks that src/twin/table.ts writes.
import type { Part } from "#engine/given";
import { fine, padsOf, sum } from "#engine/laying";
import { type Cell, isRowList, showsWords } from "#engine/page";
import { shareOut } from "#engine/shares";
import { NO_ROWS } from "#engine/table";

/** What stands in the columns of a table. Whoever has a browser asks that. */
export interface Measured {
  /** How wide the widest thing in each column is by itself. Below zero, nothing at all is there. */
  readonly most: readonly number[];
  /** How narrow each of them can get: its longest word. */
  readonly least: readonly number[];
  /** How many columns each list has that stands in a row, by the number of its box. */
  readonly counts: ReadonlyMap<number, number>;
}
/** The columns as they are now. */
export interface Columns extends Pick<Measured, "counts"> {
  readonly wide: readonly number[];
  /** Where each of them begins, counted from the first one. */
  readonly left: readonly number[];
}
/** How wide a column is by what the drawing says. Without a word, that follows from what is in it. */
export type Says = "rest" | number | undefined;

/**
 * Whether somebody has drawn a row so low that it only has room for one line. Then no word in it goes on in another one, because that
 * would lie over the next row. So no column gets narrower than what stands in such a row.
 */
export const isLow = ({ size: [, high], look: { padY, words } }: Cell): boolean =>
  high >= 0 && high - padY * 2 < words.line * 2;
/** Whether a cell's clamped lines fit inside a low table row, so its column can narrow past natural width. */
export function fitsClampIn(row: Cell, cell: Cell, cells: readonly Cell[]): boolean {
  const room = row.size[1] - row.look.padY * 2;
  if (cell.clamp !== undefined) {
    return cell.clamp * cell.look.words.line + cell.look.padY * 2 <= room;
  }
  if (!cell.holdsClamp) {
    return false;
  }
  let hasClamped = false;
  for (let at = cell.at + 1; at < cell.end; at++) {
    const kid = cells[at];
    if (!kid || kid.box.over !== undefined) {
      if (kid) at = kid.end - 1;
      continue;
    }
    if (kid.clamp !== undefined) {
      hasClamped = true;
      if (kid.clamp * kid.look.words.line + kid.look.padY * 2 > room) {
        return false;
      }
    } else if (showsWords(kid) && kid.gives !== false) {
      return false;
    }
  }
  return hasClamped;
}
/** So many columns stand before a box of a row. */
export const startOf = ({ column }: Pick<Cell, "column">, counts: Measured["counts"]): number =>
  (column?.nth ?? 0) + sum((column?.lists ?? []).map((list) => counts.get(list) ?? 0));
/** So many of them it takes itself. */
export const spanOf = (
  cell: Pick<Cell, "rows" | "id" | "box">,
  counts: Measured["counts"],
): number => (isRowList(cell) ? (counts.get(cell.id) ?? 0) : 1);

/**
 * Which box says how wide a column is. The head counts, also when it says nothing. Only where it has no box, or where there is
 * no head, that's the first row that says something. Where several boxes of a row share a column, one that is there counts before
 * those in other states. When none of them is there, the column still stays as it was drawn.
 */
export function tellersIn(
  { list, isThere }: Pick<Part, "list" | "isThere">,
  table: Cell,
  counts: Measured["counts"],
): readonly (Cell | undefined)[] {
  const found: (Cell | undefined)[] = [];
  for (const { at, cells, isHead } of table.table?.rows ?? []) {
    // The boxes in a list have numbers of their own, and each of its rows has other states. So nobody asks those.
    const isAway = (cell: Cell): boolean => list.cells[at]?.rows === undefined && !isThere[cell.at];
    const own = isThere[at] ? cells : [];
    for (const cell of [...own.filter((one) => !isAway(one)), ...own.filter(isAway)]) {
      const start = startOf(cell, counts);
      for (let nth = start; nth < start + spanOf(cell, counts); nth++) {
        if (isHead || saidBy(cell) !== undefined) {
          found[nth] ??= cell;
        }
      }
    }
  }
  return found;
}
/** What the drawing says about each column. */
export const saysOf = (...of: Parameters<typeof tellersIn>): readonly Says[] =>
  Array.from(tellersIn(...of), (cell) => cell && saidBy(cell));
function saidBy(cell: Cell): Says {
  const own = widthBy(cell);
  return cell.column?.isRest ? "rest" : own >= 0 ? own : undefined;
}
/** So wide a box says that its column is, or -1. Those of a list say it for each of their columns. */
export function widthBy(cell: Cell): number {
  const { column, size } = (isRowList(cell) ? cell.rows?.cells[0] : undefined) ?? cell;
  return column?.wide ?? size[0];
}

/** So wide all columns are together, with what is between them. `sizeOf` says it for each of those that are there. */
export const allOf = (
  { most }: Pick<Measured, "most">,
  gap: number,
  sizeOf: (nth: number) => number,
): number => {
  const there = most.flatMap((size, nth) => (size < 0 ? [] : [sizeOf(nth)]));
  return sum(there) + gap * Math.max(0, there.length - 1);
};
/** So much room is beside all columns: around what is in the table, before the first one, behind the last one, and for a bar. */
export function besideIn(cell: Cell, { most }: Pick<Measured, "most">, bar: number): number {
  const { before, after, bars } = cell.table ?? NO_ROWS;
  return padsOf(cell, 0) + (most.length > 0 ? before + after + bars * bar : 0);
}
/** So wide the columns are when each of them has all the room that it wants. Those that take the rest are equally wide. */
export function wantedBy(measured: Measured, says: readonly Says[], gap: number): number {
  const { most } = measured;
  const widest = Math.max(0, ...most.filter((_, nth) => says[nth] === "rest"));
  return allOf(measured, gap, (nth) => {
    const said = says[nth];
    return said === "rest" ? widest : (said ?? most[nth] ?? 0);
  });
}
/** With less than this, the table scrolls to the side. */
export const leastBy = (measured: Measured, says: readonly Says[], gap: number): number =>
  allOf(measured, gap, (nth) => leastOf(measured, says, nth));
const leastOf = ({ least }: Measured, says: readonly Says[], nth: number): number => {
  const said = says[nth];
  return typeof said === "number" ? said : (least[nth] ?? 0);
};

/**
 * Shares some room out among the columns. Each gets the least that it needs. What is left goes to those that the drawing says
 * nothing about, in equal shares, until each has what it wants, and then to those that take the rest.
 */
export function columnsIn(
  room: number,
  measured: Measured,
  says: readonly Says[],
  gap: number,
): Columns {
  const { most, counts } = measured;
  const isThere = (nth: number): boolean => (most[nth] ?? -1) >= 0;
  const wide = most.map((_, nth) => (isThere(nth) ? leastOf(measured, says, nth) : 0));
  const free = (): number => room - allOf(measured, gap, (nth) => wide[nth] ?? 0);
  let open = most.flatMap((_, nth) => (isThere(nth) && says[nth] === undefined ? [nth] : []));
  for (let left = free(); left > TINY && open.length > 0; left = free()) {
    const share = left / open.length;
    for (const nth of open) {
      wide[nth] = Math.min((wide[nth] ?? 0) + share, Math.max(wide[nth] ?? 0, most[nth] ?? 0));
    }
    open = open.filter((nth) => (wide[nth] ?? 0) < (most[nth] ?? 0) - TINY);
  }
  const rests = most.flatMap((_, nth) => (isThere(nth) && says[nth] === "rest" ? [nth] : []));
  const taken = sum(rests.map((nth) => wide[nth] ?? 0));
  const shares = shareOut(
    fine(free() + taken),
    rests.map((nth) => wide[nth] ?? 0),
  );
  for (const [k, nth] of rests.entries()) {
    wide[nth] = shares[k] ?? 0;
  }
  let [next, isAfter] = [0, false];
  const left = wide.map((own, nth) => {
    const start = next + (isAfter && isThere(nth) ? gap : 0);
    next = start + own;
    isAfter ||= isThere(nth);
    return start;
  });
  return { wide, left, counts };
}
/** Less than a browser counts. */
const TINY = 1 / 128;

/** Whether two tables have the same columns. */
export const areSame = (one: Columns, other: Columns): boolean =>
  one === other ||
  (one.wide.length === other.wide.length &&
    one.wide.every((size, nth) => size === other.wide[nth] && one.left[nth] === other.left[nth]) &&
    one.counts.size === other.counts.size &&
    [...one.counts].every(([list, count]) => other.counts.get(list) === count));
