// What code gave to a list of boxes: to the page, or to one row. From that follows which boxes are
// there right now, and what they say.
import type { Rows } from "#draw/needs";
import { type Cell, type Cells, wordsOf } from "#engine/page";

/** A list of boxes with its values. Every array has a place for each box, by its number. */
export interface Part {
  readonly list: Cells;
  /** The objects of `fill`, by the number of their scope. */
  readonly objects: unknown[];
  /** What code gave to a box itself. */
  readonly given: unknown[];
  readonly isThere: boolean[];
  /** What a box says: what the drawing says, or what code gave. */
  readonly words: string[];
  /** Where each box is and how big, as `layOut` found out. All of it counts from the list's corner. */
  readonly x: number[];
  readonly y: number[];
  readonly w: number[];
  readonly h: number[];
  /** Where a row stands in the box of all rows. */
  left: number;
  top: number;
}
export const newPart = (list: Cells): Part => ({
  list,
  ...{ objects: [], given: [], isThere: [], words: [] },
  ...{ x: [], y: [], w: [], h: [] },
  ...{ left: 0, top: 0 },
});

/** Takes what `fill` or a row's function gave. The arrays stay the same, so that this leaves nothing behind. */
export function take(part: Part, values: unknown): void {
  const { list, objects, given, isThere, words } = part;
  const { cells, scopes } = list;
  for (const [scope, { up, key }] of scopes.entries()) {
    objects[scope] = up < 0 ? values : valueAt(objects[up], key);
  }
  for (const { at, scope, needed } of cells) {
    const isWhole = scopes[scope]?.cell === at;
    given[at] = isWhole ? objects[scope] : needed && valueAt(objects[scope], needed.key);
  }
  for (const cell of cells) {
    isThere[cell.at] = isShown(cells, given, cell);
    words[cell.at] = saysOf(cell, given[cell.at]);
  }
}

type Values = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Values =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const valueAt = (object: unknown, key: string): unknown =>
  isObject(object) ? object[key] : undefined;

/** Whether a box is there: it itself, the one it's in or lies over, and the one it's written in. */
function isShown(cells: readonly Cell[], given: readonly unknown[], cell: Cell): boolean {
  const { at, up, within, box } = cell;
  const [around, writtenIn] = [cells[up], cells[within]];
  if (!isGiven(cell, given[at])) {
    return false;
  }
  if (writtenIn && box.onlyIn !== undefined && !isIn(given[within], box.onlyIn)) {
    return false;
  }
  return (
    (!around || isShown(cells, given, around)) &&
    (!writtenIn || within === up || isShown(cells, given, writtenIn))
  );
}
/** Whether code wants it to be there. A list without rows isn't, or it would leave a gap. */
function isGiven({ rows, up, needed }: Cell, given: unknown): boolean {
  if (rows) {
    return isObject(given) && Array.isArray(given["items"]) && given["items"].length > 0;
  }
  if (up < 0 || needed?.group !== "on top") {
    return true;
  }
  return given === undefined ? needed.isOptional : given !== null && given !== false;
}
/** Whether a box is in a state. Code says it as `is`, or alone when the box needs nothing else. */
function isIn(given: unknown, state: string): boolean {
  const is = isObject(given) ? given["is"] : given;
  return is === state || (Array.isArray(is) && is.includes(state));
}
function saysOf({ box, needed }: Cell, given: unknown): string {
  // Alone, a text is the words of a title or a text. For a link it's where that leads.
  const says = isObject(given) ? given["says"] : needed?.own[0] === "says" ? given : undefined;
  return typeof says === "string" ? says : wordsOf(box);
}

/** What `each` gave to a list. */
export const rowsOf = ({ given }: Part, { at, rows }: Cell): Rows<unknown> | undefined =>
  rows && isObject(given[at]) ? (given[at] as unknown as Rows<unknown>) : undefined;
/** Whether a box can be pressed right now. `null` says that it can't. */
export const canPress = (given: unknown): boolean =>
  given !== null && !(isObject(given) && given["onPress"] === null);
