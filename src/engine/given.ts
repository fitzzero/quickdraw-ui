// What code gave to a list of boxes: to the page, or to one row. From that follows which boxes are
// there right now, and what they say.
import type { Choice, Each, Field, Files, Press, Slider, Toggle } from "#draw/needs";
import { choiceKit } from "#engine/choice-kit";
import type { Columns } from "#engine/columns";
import { isMarked, type OwnWords } from "#engine/marks";
import { type Cell, type Cells, isRolling, type Scope, wordsOf } from "#engine/page";
import type { Rect } from "#engine/shape";
import type { Color } from "#skin/skin";
import { isMistake, isOpenChoice, isSearchChoice, isUsed, statesOf } from "#bones/tree";

export { isMarked, type MarksKit, type OwnWords, type Stretch } from "#engine/marks";
/** How far something is from its place, in pixels of the page, and how much one sees of it, from 0 to 1. */
export interface Glide {
  readonly x: number;
  readonly y: number;
  readonly much: number;
  /** It lies over all that have a lower one. At rest, that's 0. */
  readonly level?: number;
}
/** It's at its place, and one sees all of it. */
export const HERE: Glide = { x: 0, y: 0, much: 1 };
/** A list of boxes with its values. Every array has a place for each box, by its number. */
export interface Part {
  /** They're others when the page puts on another skin. */
  list: Cells;
  /** What `fill` got, or what the function of a row gave. */
  values: unknown;
  /** What code gave to each box. */
  readonly given: unknown[];
  readonly isThere: boolean[];
  /** What a box says: what the drawing says, or what code gave. */
  readonly words: string[];
  /** Where each box is and how big, as `layOut` found out. All of it counts from the list's corner. */
  readonly x: number[];
  readonly y: number[];
  readonly w: number[];
  readonly h: number[];
  /** How often a box came, went, or got other words, or a field another height by them. */
  changes: number;
  /** How often `layOut` found another place or size for a box. Whoever drew it before that does it again. */
  moves: number;
  /** Where a row stands in the box of all rows. */
  left: number;
  top: number;
  /** Which row it is in its list. It's -1 once the row is gone. */
  number: number;
  /** By which items one knows it, the outermost first. A page has none, and no two rows of a list have the same. */
  key: string;
  /** All rows of its list are equally high, whatever is in them. So this one cuts off what has no room. */
  isCut: boolean;
  /** Where one sees a row that is on its way, counted from there. Without it, it has arrived. */
  glide: Glide | undefined;
  /** What stands at a box that is scrolled away, such as a menu whose button nobody sees. So nobody sees it either. */
  readonly away: Set<number>;
  /**
   * For whatever stands at a box in the rows of a list: the row that somebody has pressed, by the number of what stands
   * there. When that row is in a list of another row, the outer one comes first.
   */
  readonly rowsFor: Map<number, readonly Part[]>;
  /** The menus outside of this row that are open for it right now, by their numbers on the page. */
  readonly open: Set<number>;
  /** The words of these boxes have a color from code. */
  inks?: Map<number, Color>;
  /** The columns of the tables in here, by the number of their box, as `layOut` found out. */
  columns?: Map<number, Columns>;
  /** For a row that stands in a table: the columns of that. */
  lined?: Columns | undefined;
  /** What code gave to a box in which some of the words stand out. `words` has all of them without that. */
  readonly marks: (OwnWords | undefined)[];
  /** Whether any visible box in this part has an `onRead` function right now. */
  hasRead?: boolean;
}
/** A box, by the part that it's in and its number there. */
export interface Spot {
  readonly part: Part;
  readonly at: number;
}
export const newPart = (list: Cells): Part => ({
  list,
  values: undefined,
  ...{ given: [], isThere: [], words: [], marks: [] },
  ...{ x: [], y: [], w: [], h: [] },
  ...{ changes: 0, moves: 0, left: 0, top: 0, number: 0, key: "" },
  ...{ isCut: false, glide: undefined },
  ...{ away: new Set(), rowsFor: new Map(), open: new Set() },
  hasRead: false,
});

/** Where a box stands in its part, once that is laid out. */
export const rectOf = ({ x, y, w, h }: Part, at: number): Rect => ({
  ...{ x: x[at] ?? 0, y: y[at] ?? 0 },
  ...{ wide: w[at] ?? 0, high: h[at] ?? 0 },
});

/**
 * Takes what `fill` or a row's function gave. Says which boxes came, went, or say something else now.
 */
export function take(part: Part, values: unknown): readonly number[] {
  const { list, given, isThere, words, marks } = part;
  const { cells } = list;
  part.values = values;
  for (const cell of cells) {
    given[cell.at] = alwaysWrong(cell, givenTo(list, values, cell.at));
  }
  const changed: number[] = [];
  let hasRead = false;
  for (const cell of cells) {
    const { at } = cell;
    const isNow = isShown(part, cell);
    const value = given[at];
    hasRead ||= isNow && isObject(value) && typeof value["onRead"] === "function";
    const own = isMistake(cell.box) ? mistakeIn(cell, given) : ownOf(part, cell, value);
    const says = typeof own === "string" ? own : saysOf(cell, own);
    // Nearly all words are plain ones, and there are thousands of them. So whatever is only for the others waits behind this.
    const isOther = (isMarked(own) || marks[at] !== undefined) && mark(part, cell, own);
    if (isThere[at] !== isNow || words[at] !== says || isOther) {
      changed.push(at);
      isThere[at] = isNow;
      words[at] = says;
    }
  }
  part.hasRead = hasRead;
  part.changes += Math.min(1, changed.length);
  return changed;
}

type Values = Readonly<Record<string, unknown>>;
export const isObject = (value: unknown): value is Values =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const valueAt = (object: unknown, key: string): unknown =>
  isObject(object) ? object[key] : undefined;

/**
 * Where a page always shows a field with something wrong, that counts whatever code says. Only the words for it can still come from there.
 * Of an object, all else stays as it is: what stands in a field can be looked up when somebody asks.
 */
function alwaysWrong({ isWrong: isAlways }: Cell, given: unknown): unknown {
  if (!isAlways || isWrong(given)) {
    return given;
  }
  // Alone, a text is the words of a field that nobody can use.
  const own = typeof given === "string" ? { says: given } : handsOf(given);
  return Object.create(own, { wrong: { value: true, enumerable: true } }) as unknown;
}
/** What code gives to one box, out of the values for its whole page or row. */
export function givenTo(
  list: Pick<Cells, "cells" | "scopes">,
  values: unknown,
  at: number,
): unknown {
  const { cells, scopes } = list;
  const cell = cells[at];
  if (cell?.choiceAt !== undefined) {
    return givenTo(list, values, cell.choiceAt);
  }
  const { scope = 0, needed } = cell ?? {};
  const object = objectOf(scopes, values, scope);
  return scopes[scope]?.cell === at ? object : needed && valueAt(object, needed.key);
}
/** Where code speaks about a box: an object of `fill`, and the name in there. A page and a row themselves stand in none. */
export function placeIn(
  { cells, scopes }: Cells,
  values: unknown,
  at: number,
): readonly [object: unknown, name: string] {
  const { scope = 0, needed } = cells[at] ?? {};
  const { up = -1, key = "", cell } = scopes[scope] ?? {};
  return cell === at
    ? [up < 0 ? undefined : objectOf(scopes, values, up), key]
    : [objectOf(scopes, values, scope), needed?.key ?? ""];
}
/** An object of `fill`, by the number of its scope. */
function objectOf(scopes: readonly Scope[], values: unknown, scope: number): unknown {
  const { up = -1, key = "" } = scopes[scope] ?? {};
  return up < 0 ? values : valueAt(objectOf(scopes, values, up), key);
}

/** Whether a box is there: it itself, the one it's in or lies over, the one it's written in, and those it stands at. */
function isShown(part: Part, cell: Cell): boolean {
  const { cells } = part.list;
  const { given } = part;
  const { at, up, within, box, stands = [] } = cell;
  const [around, writtenIn] = [cells[up], cells[within]];
  if (!isGiven(part, cell, given[at])) {
    return false;
  }
  if (writtenIn && !statesOf(box).every((state) => isIn(given[within], state))) {
    return false;
  }
  if (isMistake(box) && !mistakeIn(cell, given)?.trim()) {
    return false;
  }
  return (
    (!around || isShown(part, around)) &&
    (!writtenIn || within === up || isShown(part, writtenIn)) &&
    stands.every(({ at: [button] }) => isShown(part, cells[button] as Cell))
  );
}
/** Whether code wants it to be there. A list without rows isn't, or it would leave a gap. */
function isGiven(part: Part, cell: Cell, given: unknown): boolean {
  const { rows, up, needed, box } = cell;
  if (up < 0) {
    return true;
  }
  if (cell.choiceAt !== undefined || cell.rowChoice !== undefined) {
    return choiceKit().options?.isOptionsPartGiven(part, cell, given) ?? false;
  }
  if (rows) {
    return isRowsGiven(box, needed !== undefined, given);
  }
  if (needed?.group !== "on top") {
    return true;
  }
  return given === undefined ? needed.isOptional : given !== null && given !== false;
}
function isRowsGiven(box: Cell["box"], hasNeeded: boolean, given: unknown): boolean {
  if (isOpenChoice(box)) {
    return !hasNeeded || choiceKit().options?.hasOptions(given) === true;
  }
  return isObject(given) && Array.isArray(given["items"]) && given["items"].length > 0;
}
/** Whether a box is in a state. Code says it as `is`, or alone when the box needs nothing else. */
function isIn(given: unknown, state: string): boolean {
  const is = isObject(given) ? given["is"] : given;
  return is === state || (Array.isArray(is) && is.includes(state));
}
/**
 * What a text says that is there only while something is wrong with its field: what code says, or else what the drawing does. Nothing
 * comes back as long as nothing is wrong. Those words can come from a server, so whatever else that sends is no text of ours.
 */
function mistakeIn({ box, field = -1 }: Cell, given: readonly unknown[]): string | undefined {
  const { wrong } = handsOf(given[field]);
  return isWrong(given[field]) ? (typeof wrong === "string" ? wrong : wordsOf(box)) : undefined;
}
/** What code gave for the words of a box: alone, or beside something else. For a link, what stands alone is where that leads. */
const ownOf = (part: Part | undefined, cell: Cell, given: unknown): unknown => {
  if (cell.isOptionsStatus && part) {
    return choiceKit().options?.optionsStatusForCell(part, cell, given) ?? "";
  }
  const { needed } = cell;
  return isObject(given) && !isMarked(given)
    ? given["says"]
    : needed?.own[0] === "says"
      ? given
      : undefined;
};
const saysOf = ({ box }: Cell, own: unknown): string => (isMarked(own) ? own.says : wordsOf(box));
/** Keeps which words stand out, and says whether they're others than before. */
function mark({ marks }: Part, cell: Cell, own: unknown): boolean {
  const before = marks[cell.at];
  marks[cell.at] = marksIn(cell, own);
  return marks[cell.at]?.html !== before?.html;
}
/**
 * That's only for what one reads: what somebody uses is one thing. In a button or a link of the drawing, a link is only its words. A browser
 * that reads one in another tears the two apart, and nobody could press it there.
 */
function marksIn({ box, isInUsed }: Cell, own: unknown): OwnWords | undefined {
  if (!isMarked(own) || isUsed(box.kind)) {
    return undefined;
  }
  return isInUsed && own.hasLinks ? own.unlinked() : own;
}
/** The words of a box in which some stand out, as code gives them right now. */
export const marksOf = (cell: Cell, given: unknown): OwnWords | undefined =>
  marksIn(cell, ownOf(undefined, cell, given));
/** Whether something stands in a box that one can use by itself: another box, or a link in a text. Then all of it is no single button. */
export const holdsMore = ({ marks, isThere }: Part, { at, end, holdsUsed }: Cell): boolean =>
  holdsUsed ||
  marks.some((one, k) => k >= at && k < end && one?.hasLinks === true && isThere[k] === true);

/** What `each` gave to a list, or what an open choice gives to its options. */
export function rowsIn(cell: Cell, given: unknown, part?: Part): Each<unknown> | undefined {
  const { rows, box } = cell;
  if (!rows) {
    return undefined;
  }
  if (cell.isListOption) {
    return part ? choiceKit().options?.listRowsForCell(part, cell, given) : undefined;
  }
  if (isOpenChoice(box)) {
    return choiceKit().options?.openRowsOf(box, given);
  }
  return isObject(given) ? (given as unknown as Each<unknown>) : undefined;
}
export const rowsOf = (part: Part, cell: Cell): Each<unknown> | undefined =>
  rowsIn(cell, part.given[cell.at], part);

/** What somebody can do with a box, and what it shows about that. `fill` asked for the right ones. */
export interface Hands {
  readonly onPress?: Press;
  readonly to?: string;
  readonly value?: Field["value"] | Choice["value"];
  readonly options?: Choice["options"];
  readonly onChoose?: Choice["onChoose"];
  readonly onSearch?: Choice["onSearch"];
  readonly empty?: Choice["empty"];
  readonly waiting?: Choice["waiting"];
  readonly onMove?: Slider["onMove"];
  readonly step?: Slider["step"];
  readonly onType?: Field["onType"];
  readonly onEnter?: () => void;
  readonly onEscape?: () => void;
  readonly onLeave?: () => void;
  readonly on?: boolean;
  readonly sorted?: "up" | "down" | undefined;
  readonly called?: string;
  readonly wrong?: Field["wrong"];
  readonly shown?: boolean;
  readonly least?: Field["least"];
  readonly most?: Field["most"];
  readonly onFiles?: Files["onFiles"];
  readonly several?: Files["several"];
  readonly onToggle?: Toggle["onToggle"];
  readonly onClose?: Press;
  readonly onRead?: Press | undefined;
}
/** What code gave to a box, always as an object. Alone, a function is a press, and a text where a link leads. */
export function handsOf(given: unknown): Hands {
  if (isObject(given)) {
    return given as Hands;
  }
  if (typeof given === "function" || given === null) {
    return { onPress: given as Press };
  }
  return typeof given === "string" ? { to: given } : {};
}
/** Whether a box can be pressed right now. `null` says that it can't. */
export const canPress = (given: unknown): boolean => handsOf(given).onPress !== null;
/**
 * Whether nobody can use a box right now that is there for that. Code says so with `null`. And whatever the drawing
 * calls disabled stays that, until code gives it something to do. Without anything to choose from, nobody can choose either.
 */
export function isOff({ box, needed }: Cell, given: unknown): boolean {
  if (!isUsed(box.kind)) {
    return false;
  }
  // Alone, a text can also be the words that the drawing leaves out.
  const { onPress, to, onType, onToggle, onChoose, onFiles } =
    needed?.own[0] === "says" && !isObject(given) ? {} : handsOf(given);
  const all = [onPress, onType, onToggle, onChoose, onFiles];
  // On a board, there's no code that could give any.
  const isEmpty =
    box.kind === "choice" &&
    !isSearchChoice(box) &&
    needed !== undefined &&
    !choiceKit().options?.hasOptions(given);
  const isLeft = box.disabled === true && !to && !all.some(Boolean);
  return all.includes(null) || isEmpty || isLeft;
}
/** Whether something is wrong with what somebody has typed there, or with how a switch stands. Words that say nothing are none. */
export function isWrong(given: unknown): boolean {
  const { wrong } = handsOf(given);
  return typeof wrong === "string" ? wrong.trim() !== "" : Boolean(wrong);
}
function hasPaneState(given: unknown, state: string): boolean {
  if (isIn(given, state)) {
    return true;
  }
  const extra = isObject(given) ? given["with"] : undefined;
  return Array.isArray(extra) && extra.includes(state);
}
function isTabActive(
  { given, isThere }: Part,
  { paneAt, shows, states }: NonNullable<Cell["tab"]>,
): boolean {
  return (
    (states.length > 0 && states.every((state) => hasPaneState(given[paneAt], state))) ||
    isThere[shows] === true
  );
}
/** Whether a switch is on, or a button or a link the one that somebody has chosen. Code counts more than the drawing. */
export function isOn(cell: Cell, given: unknown, part?: Part): boolean {
  const { on } = handsOf(given);
  if (on !== undefined) {
    return on === true;
  }
  if (cell.tab && part) {
    if (isTabActive(part, cell.tab)) {
      return true;
    }
    const hasPeer = cell.tab.tabs.some((at) => {
      const peer = part.list.cells[at]?.tab;
      return peer !== undefined && isTabActive(part, peer);
    });
    return hasPeer ? false : cell.box.on === true;
  }
  return cell.box.on === true;
}
/**
 * What stands in a field. One line has no other one below it, and a browser leaves out whatever ends one by itself. And where somebody gives
 * files, nothing ever stands.
 */
export function typedIn(cell: Cell, given: unknown): string {
  const value = (cell.picks === "file" ? "" : (handsOf(given).value ?? "")) as string;
  return isRolling(cell) ? value.replaceAll(/\r\n?/g, "\n") : value.replaceAll(/[\r\n]/g, "");
}
