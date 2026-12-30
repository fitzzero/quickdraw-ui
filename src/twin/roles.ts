// What a table says to whoever can't see it: that it's one, how many rows it has, and which boxes are its cells. A browser knows
// that of `<table>` by itself. But all of its boxes are drawn like any others, and so are their elements.
import { isPicture } from "#bones/place";
import { isUsed } from "#bones/tree";
import { handsOf, type Part, rowsOf } from "#engine/given";
import { isPlainName, isSpoken } from "#engine/heard";
import { isLong } from "#engine/list";
import type { Cell, Cells } from "#engine/page";
import { written } from "#twin/html";
import { NTH, slotsOf } from "#twin/table";

type Said = Readonly<Record<string, string | undefined>>;

/**
 * Whether a box in a row has something to say about itself: that it's a button, or a picture, or nothing at all. Then its cell is
 * another element around it. That one is always there, so each row has as many as all others.
 */
const isWrapped = ({ box, holds, needed, table }: Cell): boolean =>
  isUsed(box.kind) ||
  isPicture(box.kind) ||
  box.onlyIn !== undefined ||
  table !== undefined ||
  needed?.own.includes("onPress") === true ||
  (!holds && box.words !== undefined && !isSpoken(box.words));
/** What such an element is: that of a cell, or the one around it. */
const cellRole = ({ column }: Cell): string => (column?.isHead ? "columnheader" : "cell");
/** What a box is by itself in a table. */
function roleOf(cell: Cell): string | undefined {
  const { table, lined, column, rows, up } = cell;
  // In a list, that's what stands around each of its rows.
  const isCell = column !== undefined && up >= 0 && rows === undefined;
  return table
    ? "table"
    : lined
      ? "row"
      : isCell && !column.isShared && !isWrapped(cell)
        ? cellRole(cell)
        : undefined;
}

/** By which column code says that the rows are sorted, and which way. The one that has the role says it. */
export function sortOf({ given }: Part, { at, column }: Cell): Said {
  const { sorted } = handsOf(given[at]);
  const ways = { up: "ascending", down: "descending" };
  return column?.isHead ? { "aria-sort": sorted && ways[sorted] } : {};
}
/** Whether another element around a box has its role: its cell, or the row of a list that it is. */
export const isInCell = (cell: Cell): boolean =>
  cell.up < 0 || cell.column?.isShared === true || isWrapped(cell);
// --- a long list has only some of its rows

/** The table that a box of this list stands in, if it does. */
function tableAround({ cells }: Cells, { at }: Cell): Cell | undefined {
  let around = cells[at];
  while (around && !around.table) {
    around = cells[around.up];
  }
  return around;
}
/** How many rows there are of each kind in a table, or nothing when all of them exist. A screen reader counts those itself. */
function countsIn(
  part: Part,
  table: Cell | undefined,
): readonly (readonly [at: number, count: number])[] {
  const { cells } = part.list;
  const lists = (table?.table?.rows ?? []).filter(({ at }) => part.isThere[at]);
  const counts = lists.map(({ at }) => {
    const cell = cells[at] as Cell;
    return [at, cell.rows ? (rowsOf(part, cell)?.items?.length ?? 0) : 1] as const;
  });
  const isSome = counts.some(([at, count]) => isLong(cells[at] as Cell, count));
  // With lists in lists, nobody could count them without making all of them.
  const isPlain = lists.every(({ at }) => !cells[at]?.rows || cells[at]?.rows?.cells[0]?.lined);
  return isSome && isPlain ? counts : [];
}
/** Which row of all it is, or the first one of a list. A list in a row has columns, or whatever stands in one of them. */
export function indexOf(part: Part, cell: Cell): number | undefined {
  const table = tableAround(part.list, cell);
  const isRow = table?.table?.rows.some(({ at }) => at === cell.at) === true;
  const counts = isRow ? countsIn(part, table) : [];
  const before = counts.filter(([at]) => at < cell.at).map(([, count]) => count);
  return counts.length > 0 ? before.reduce((all, one) => all + one, 1) : undefined;
}
/** What a table says about itself. */
function tableSays(part: Part, cell: Cell): Said {
  const count = countsIn(part, cell).reduce((all, [, one]) => all + one, 0);
  const { name } = cell.box;
  return {
    "aria-label": isPlainName(name) ? undefined : name,
    "aria-rowcount": count > 0 ? String(count) : undefined,
  };
}
/** All that a box says about the rows of a table: as the table itself, or as one of them. */
export const rowsSay = (part: Part, cell: Cell): Said => ({
  ...(cell.table && tableSays(part, cell)),
  ...(isInCell(cell) ? {} : sortOf(part, cell)),
  // For the rows of a list, their list knows it.
  ...(cell.lined && cell.up >= 0 && { "aria-rowindex": indexOf(part, cell)?.toString() }),
});
/** The same, and what it is there. */
export const saysIn = (part: Part, cell: Cell): Said => ({
  role: roleOf(cell),
  ...rowsSay(part, cell),
});
/** What the element around a row of a list says, when that stands in a table. Its row says the rest itself. */
export const outsideIn = (row: Part, list: Cell, count: number): Said =>
  list.column
    ? {
        ...{ role: cellRole(list), style: `${NTH}:${row.number}` },
        ...sortOf(row, row.list.cells[0] as Cell),
      }
    : { "data-nth": isLong(list, count) ? String(row.number + 1) : undefined };
/**
 * The boxes in a row of a table, as text, or nothing for any other box. What says something about itself, such as a button, has a cell around it. Those that stand
 * in one column are in one cell.
 */
export const cellsIn = (part: Part, row: Cell, write: (kid: Cell) => string): string =>
  (row.lined ? slotsOf(part.list, row) : [])
    .map((kids) => {
      const [one, ...others] = kids;
      const inside = kids.map(write).join("");
      const isPlain = one.rows !== undefined || (others.length === 0 && !isWrapped(one));
      const about = {
        class: others.length > 0 ? `c c${one.id}` : "c",
        role: cellRole(one),
        ...sortOf(part, one),
      };
      return isPlain ? inside : `<div${written(about)}>${inside}</div>`;
    })
    .join("");
