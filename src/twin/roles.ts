// What a table says to whoever can't see it: that it's one, how many rows it has, and which boxes are its cells. A browser knows
// that of `<table>` by itself. But all of its boxes are drawn like any others, and so are their elements.
import { isPicture } from "#bones/place";
import { isUsed } from "#bones/tree";
import { handsOf, isOn, type Part, rowsOf } from "#engine/given";
import { isMute, isPlainName, isSpoken } from "#engine/heard";
import { isLong } from "#engine/list";
import { type Cell, type Cells, isInHanging } from "#engine/page";
import { BELOW, NTH } from "#twin/table";

type Said = Readonly<Record<string, string | undefined>>;

/** Whether a box stands in a table, and only puts its rows or their boxes in order. */
export const isInTable = ({ table, lined, isBetween, column }: Cell): boolean =>
  (table ?? lined ?? isBetween ?? column) !== undefined;
/**
 * Whether a box in a row has something to say about itself: that it's a button, or a picture, or nothing at all. Then its cell is
 * another element around it. That one is always there, so each row has as many as all others.
 */
export const isWrapped = ({ box, holds, needed, table }: Cell): boolean =>
  isUsed(box.kind) ||
  isPicture(box.kind) ||
  box.onlyIn !== undefined ||
  table !== undefined ||
  needed?.own.includes("onPress") === true ||
  (!holds && box.words !== undefined && !isSpoken(box.words));
/** What such an element is: that of a cell, or the one around it. */
export const cellRole = ({ column }: Cell): string => (column?.isHead ? "columnheader" : "cell");
/** What a box is by itself in a table. */
export function roleOf(cell: Cell): string | undefined {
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
/** Whether a row is the one that somebody has chosen. In a table, one hears that it's selected. */
function chosenOf(part: Part, cell: Cell): Said {
  const is = cell.box.kind === undefined && isOn(cell, part.given[cell.at]) ? "true" : undefined;
  return cell.lined ? { "aria-selected": is } : { "aria-current": is };
}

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
/** Which row of all it is, or the first one of a list. */
export function indexOf(part: Part, cell: Cell): number | undefined {
  const counts = countsIn(part, tableAround(part.list, cell));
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
  ...chosenOf(part, cell),
  ...(isInCell(cell) ? {} : sortOf(part, cell)),
  // For the rows of a list, their list knows it.
  ...(cell.lined && cell.up >= 0 && { "aria-rowindex": indexOf(part, cell)?.toString() }),
});
/** What the element around a row of a list says, when that stands in a table. Its row says the rest itself. */
const outsideIn = (row: Part, list: Cell, count: number): Said =>
  list.column
    ? {
        ...{ role: cellRole(list), style: `${NTH}:${row.number}` },
        ...sortOf(row, row.list.cells[0] as Cell),
      }
    : { "data-nth": isLong(list, count) ? String(row.number + 1) : undefined };
/** Whether the rows of a list are those of a table, or stand in its columns. */
export const isLinedUp = ({ rows, column }: Cell): boolean => {
  const [first] = rows?.cells ?? [];
  return (column ?? first?.lined ?? first?.isBetween) !== undefined;
};

// --- a list, whether its rows are those of a table or not

/** So many rows of a long list are in a page as text: more than most screens show at once. */
export const FIRST = 24;
/** The number of the first of those. What opens at its end has the last ones. */
export const firstOf = (list: Cells, cell: Cell, count: number): number =>
  isInHanging(list, cell) ? Math.max(0, count - FIRST) : 0;
/** Which row it is, and of how many. A browser counts only those that exist. */
export const placeOf = (row: Part, list: Cell, count: number): Said => {
  const isOne = isLong(list, count);
  return isLinedUp(list)
    ? outsideIn(row, list, count)
    : {
        role: "listitem",
        "aria-posinset": isOne ? String(row.number + 1) : undefined,
        "aria-setsize": isOne ? String(count) : undefined,
      };
};

/**
 * What a list is called for whoever can't see it. One of which nobody can hear anything isn't there for them. And one with the
 * rows of a table is no list for them.
 */
export const listNameOf = (part: Part, cell: Cell): Said =>
  isLinedUp(cell)
    ? {}
    : {
        "aria-label": rowsOf(part, cell)?.says ?? cell.box.name,
        "aria-hidden": isMute(part, cell) ? "true" : undefined,
      };
/** A long list begins with its first rows, and with room for all others. So its scroll bar is right at once. */
export function listOf(part: Part, cell: Cell): Said {
  const count = rowsOf(part, cell)?.items?.length ?? 0;
  const below = isLong(cell, count) ? count - firstOf(part.list, cell, count) - FIRST : 0;
  const room = `${below * (cell.pitch ?? 0)}px`;
  const isRows = isLinedUp(cell);
  const more = isRows ? `;${BELOW}:${room}` : "";
  return {
    role: isRows ? undefined : "list",
    ...listNameOf(part, cell),
    style: room === "0px" ? undefined : `padding-bottom:${room}${more}`,
  };
}
/** So much room is for the rows before the first one that the page has. In a list that isn't long, nobody leaves any. */
export const roomBefore = (list: Cell, { number }: Part, count: number): number =>
  isLong(list, count) ? number * (list.pitch ?? 0) : 0;
