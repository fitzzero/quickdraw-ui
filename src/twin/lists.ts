// What a list says to whoever can't see it, and how many of its rows a page begins with. When those are the rows of a table, or stand
// in its columns, the table says all of that (roles.ts).
import { isOpenChoice } from "#bones/tree";
import type { Item } from "#draw/needs";
import { isOn, type Part, rowsOf } from "#engine/given";
import { hasLabel, heardName, isMute } from "#engine/heard";
import { idOf, isLong, keyIn } from "#engine/list";
import { choiceKit } from "#engine/choice-kit";
import { type Cell, type Cells, isInHanging } from "#engine/page";
import { tableKit } from "#engine/table-kit";
import { toldBy, wrongIn } from "#twin/field";

type Said = Readonly<Record<string, string | undefined>>;
/** The rows of a list, whoever has them. */
export type RowsAt = (part: Part, list: Cell) => readonly Part[];
/** How high all rows of a long list are together that aren't there yet. */
export const BELOW = "--qd-below";
/** By this, the head of a column says that the rows of its table are sorted by it, and which way. */
export const SORTED = "data-sorted";

/**
 * Whether a row is the one that somebody has chosen, in a table as in every other list. Chrome only tells a screen reader that a row is
 * selected when all cells are stops for the keys, as in a spreadsheet. That it's the current one, every browser tells.
 */
export const chosenOf = (part: Part, cell: Cell): Said => ({
  "aria-current":
    cell.box.kind === undefined && isOn(cell, part.given[cell.at]) ? "true" : undefined,
});

/** Whether the rows of a list are those of a table, or stand in its columns. */
export const isLinedUp = ({ rows, column }: Cell): boolean => {
  const [first] = rows?.cells ?? [];
  return (column ?? first?.lined ?? first?.isBetween) !== undefined;
};

/** The key of a row, for whoever has no list but only its items. */
export const keyOf = (home: Part, item: Item): string => keyIn(home, idOf(item));

/** So many rows of a long list are in a page as text: more than most screens show at once. */
export const FIRST = 24;
/** The number of the first of those. What opens at its end has the last ones. */
export const firstOf = (list: Cells, cell: Cell, count: number): number =>
  isInHanging(list, cell) ? Math.max(0, count - FIRST) : 0;
/** Which row it is, and of how many. A browser counts only those that exist. */
export const placeOf = (row: Part, list: Cell, count: number): Said => {
  if (list.isListOption) {
    return choiceKit().twin?.optionPlaceOf(row, list, count) ?? {};
  }
  if (isOpenChoice(list.box)) {
    return {};
  }
  const isOne = isLong(list, count);
  return isLinedUp(list)
    ? (tableKit().roles?.outsideIn(row, list, count) ?? {})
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
export function listNameOf(part: Part, cell: Cell): Said {
  if (cell.isListOption) {
    return choiceKit().twin?.choiceListNameOf(part, cell) ?? {};
  }
  if (isOpenChoice(cell.box)) {
    const isLabelled = hasLabel(part, cell);
    return {
      "aria-label": isLabelled ? undefined : heardName(part, cell),
      ...toldBy(part, cell),
      ...wrongIn(part.given[cell.at]),
    };
  }
  return isLinedUp(cell)
    ? {}
    : {
        "aria-label": rowsOf(part, cell)?.says ?? cell.box.name,
        "aria-hidden": isMute(part, cell) ? "true" : undefined,
      };
}
export function listOf(part: Part, cell: Cell): Said {
  if (isOpenChoice(cell.box)) {
    return {
      role: cell.box.several ? "group" : "radiogroup",
      ...listNameOf(part, cell),
    };
  }
  const count = rowsOf(part, cell)?.items?.length ?? 0;
  const below = isLong(cell, count) ? count - firstOf(part.list, cell, count) - FIRST : 0;
  const room = `${below * (cell.pitch ?? 0)}px`;
  if (cell.isListOption) {
    return choiceKit().twin?.choiceListboxOf(part, cell, room) ?? {};
  }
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
  !list.box.wraps && isLong(list, count) ? number * (list.pitch ?? 0) : 0;
/** Which row of its table the first one of a list is, where only some of them are there. Otherwise nobody has to count them. */
export const indexOf = (part: Part, cell: Cell): number | undefined =>
  tableKit().roles?.indexOf(part, cell);
