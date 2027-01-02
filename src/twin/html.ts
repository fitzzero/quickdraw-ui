// A page as HTML, laid out by the browser: the twin. Every box of the drawing has its element,
// always. One that isn't there right now is hidden. This file only writes text and knows no
// browser, so a build or a server can use it too.
import { isInput, type Kind } from "#bones/tree";
import { hasBox } from "#engine/colors";
import { isLabel, isPlainName, isSpoken } from "#engine/heard";
import { isOn, type Part, typedIn } from "#engine/given";
import { choiceKit, sliderKit, tableKit } from "#engine/kits";
import {
  canSort,
  type Cell,
  type Cells,
  hasCheck,
  hasInput,
  isHollow,
  isLifted,
  isRolling,
  isScroller,
  isSlider,
  type Page,
} from "#engine/page";
import { idIn, readHtml, typingOf, valueOf } from "#twin/field";
import { imageHtml, namesOf, toldIn } from "#twin/image";
import { listOf, placeOf, type RowsAt } from "#twin/lists";
import {
  type Attributes,
  clean,
  hintIn,
  isInTable,
  mark,
  saidOf,
  tablistSays,
  written,
} from "#twin/says";

export { imageHtml, imageOf, namesOf, tableHtml, TOLD } from "#twin/image";
export { FIRST, firstOf, indexOf, keyOf, listNameOf, placeOf, roomBefore } from "#twin/lists";
export { type Attributes, canChange, clean, isSafe, saidOf, written } from "#twin/says";

/** Writes the rows of a list. */
export type RowsOf = (list: Cell, part: Part) => string;
/** What only a page as text needs. While a page runs, the player does all of that by itself. */
export interface Ahead {
  /** Writes what code draws into a box, or behind the page whose box this is. Nothing for all others. */
  readonly still: (part: Part, cell: Cell) => string;
  /** The rows that such a page has of a list. */
  readonly rowsAt: RowsAt;
}
interface Writing {
  readonly part: Part;
  readonly rowsOf: RowsOf;
  readonly ahead: Ahead | undefined;
  /** The main title of the page. All others come after it. */
  readonly title: Cell | undefined;
  /** Which boxes stand for `<main>`, `<header>`, `<footer>` and `<nav>`, by their number. */
  readonly places: ReadonlyMap<number, string>;
  readonly isRow: boolean;
  /** Which row of its table it is. Only a long one says so. */
  readonly index?: number | undefined;
}
const NO_PLACES: ReadonlyMap<number, string> = new Map();

/** What goes into the element that holds the page. */
export function pageHtml({ cells }: Page, part: Part, rowsOf: RowsOf, ahead?: Ahead): string {
  const title = mainTitleOf(part);
  const writing = { part, rowsOf, ahead, title, places: placesOf(cells), isRow: false };
  return boxHtml(writing, first(part.list));
}
interface InList {
  /** So much is for others above it that aren't there, in pixels. */
  readonly room?: number;
  /** Which row of its table the first one of the list is. */
  readonly index?: number | undefined;
  readonly ahead?: Ahead;
}
/** One row of a list that has so many. */
export function rowHtml(
  part: Part,
  rowsOf: RowsOf,
  list: Cell,
  count: number,
  { room = 0, index, ahead }: InList = {},
): string {
  const nth = index === undefined ? undefined : index + part.number;
  const about = { part, rowsOf, ahead, title: undefined, places: NO_PLACES, isRow: true };
  const inside = boxHtml({ ...about, index: nth }, first(part.list));
  const margin = room > 0 ? { style: `margin-top:${room}px` } : {};
  return `<div class="r"${written({ ...placeOf(part, list, count), ...margin })}>${inside}</div>`;
}
const cellAt = ({ cells }: Cells, at: number): Cell => cells[at] as Cell;
const first = (list: Cells): Cell => cellAt(list, 0);
const isInLifted = (cells: readonly Cell[], cell: Cell): boolean => {
  const around = cells[cell.up];
  return isLifted(cell) || (around !== undefined && isInLifted(cells, around));
};
/** In a row of a table, it's a cell. Or whoever goes from title to title would have to go through all columns. */
const isTitle = ({ box, holds, column }: Cell): boolean =>
  box.kind === "title" && !holds && !column;
/** One that somebody can press is a button for whoever listens, and no title. And of one with only a sign, nobody hears. */
function isHeard(part: Part, cell: Cell): boolean {
  const { role, "aria-hidden": hidden } = saidOf(part, cell);
  return role === undefined && hidden === undefined;
}
/**
 * The first title that is there right now and says something, but for those in what lies on top. A name can still be on its way, and
 * without it, the title that it stands in says nothing. Rows are parts of their own.
 */
function mainTitleOf(part: Part): Cell | undefined {
  const { cells } = part.list;
  return cells.find(
    (cell) =>
      isTitle(cell) &&
      part.isThere[cell.at] === true &&
      isSpoken(part.words[cell.at]) &&
      !isInLifted(cells, cell) &&
      isHeard(part, cell),
  );
}
/**
 * What `aria-level` says for each title of a page, by the number of its box. While the page runs, another one can become
 * the main title, but an element can't change its tag. Where that is right already, there is nothing to say.
 */
export function levelsOf(
  part: Part,
  tagAt: (at: number) => string,
): readonly (readonly [at: number, level: string | undefined])[] {
  const main = mainTitleOf(part);
  return part.list.cells.filter(isTitle).map((cell) => {
    const level = cell === main ? "1" : "2";
    const isRight = tagAt(cell.at) === `h${level}` || !isHeard(part, cell);
    return [cell.at, isRight ? undefined : level];
  });
}
const isInMany = (cells: readonly Cell[], cell: Cell): boolean => {
  const around = cells[cell.up];
  return cell.box.many === true || (around !== undefined && isInMany(cells, around));
};
const PLACES = [
  ["Main", "main"],
  ["Nav", "nav"],
  ["Header", "header"],
  ["Footer", "footer"],
] as const;
const isStrictlyIn = ({ at, end }: Cell, cell: Cell): boolean => cell.at > at && cell.at < end;
function placesOf(cells: readonly Cell[]): ReadonlyMap<number, string> {
  const isPlain = (cell: Cell): boolean =>
    cell.up >= 0 &&
    (cell.box.kind === undefined || cell.box.kind === "screen") &&
    !cell.tablist &&
    !cell.tabpanel &&
    !isInTable(cell) &&
    !isInLifted(cells, cell) &&
    !isInMany(cells, cell);
  const main = cells.find((cell) => isPlain(cell) && cell.box.name === "Main") ?? cells[0];
  const found = new Map<number, string>(main ? [[main.id, "main"]] : []);
  const blocked = cells.filter(
    (cell) => cell === main || (cell.up >= 0 && cell.box.kind === "screen"),
  );
  for (const [name, tag] of PLACES.slice(1)) {
    const cell = cells.find(
      (one) =>
        isPlain(one) &&
        one.box.name === name &&
        !found.has(one.id) &&
        (name === "Nav" || !blocked.some((around) => isStrictlyIn(around, one))),
    );
    if (cell) {
      found.set(cell.id, tag);
      if (name === "Nav") {
        blocked.push(cell);
      }
    }
  }
  return found;
}

function boxHtml(writing: Writing, cell: Cell): string {
  const { part, ahead, index } = writing;
  const tag = tagOf(cell, writing);
  const still = ahead?.still(part, cell) ?? "";
  const about = {
    ...attributesOf(tag, part, cell),
    ...(ahead && tableKit().sheet?.sharedIn(part, cell, spacersOf, ahead.rowsAt)),
    ...(index !== undefined && { "aria-rowindex": String(index) }),
  };
  const own = isApart(part, cell) ? { style: APART } : {};
  const said = cell.box.kind === "screen" ? own : { "data-picture": "there" };
  const start = `<${tag}${written(still === "" ? about : { ...about, ...said })}>`;
  if (tag === "input") {
    return start;
  }
  if (cell.rows) {
    return `${start}${part.isThere[cell.at] ? writing.rowsOf(cell, part) : ""}</${tag}>`;
  }
  const inside = cell.holds
    ? insideOf({ ...writing, index: undefined }, cell) + still
    : wrap(cell, wordsIn(writing, cell) + still);
  return `${start}${inside}</${tag}>`;
}
/** When a page has a ground of its own, what is behind it lies on that, and not below it. */
export const isApart = (part: Part, cell: Cell): boolean => cell.up < 0 && hasBox(part, cell);
export const APART = "isolation:isolate";
const SIMPLE_TAGS: Partial<Record<Kind, string>> = {
  button: "button",
  toggle: "button",
  link: "a",
};
function tagOf(cell: Cell, { title, places, isRow }: Writing): string {
  const { id, up, box, holds } = cell;
  const place = places.get(id);
  if (place) {
    return place;
  }
  if (hasCheck(cell)) {
    return "label";
  }
  if (!box.kind) {
    return "div";
  }
  const simple = SIMPLE_TAGS[box.kind];
  if (simple) {
    return simple;
  }
  switch (box.kind) {
    case "screen":
      return up >= 0 ? "section" : "div";
    case "title":
    case "text":
      return wordsTag(cell, title, isRow);
    case "field":
      // Where it shares the rest, its room stands one step further in, as for every other box. So does a field for
      // many lines: a browser makes that as wide as the words in it, and its box doesn't care. And on a day, something lies.
      return holds || isHollow(cell) ? "div" : "input";
    default:
      return "div";
  }
}
/** Whoever copies two rows gets two lines. Between two paragraphs, there would be an empty one. */
function wordsTag(cell: Cell, title: Cell | undefined, isRow: boolean): string {
  if (isLabel(cell)) {
    return "label";
  }
  const own = isTitle(cell) ? (cell === title ? "h1" : "h2") : isRow ? "span" : "p";
  return cell.holds ? "div" : own;
}
function checkHtml(part: Part, cell: Cell): string {
  const words = part.marks[cell.at]?.html ?? clean(part.words[cell.at] ?? "");
  const isRadio = cell.isOption === true && cell.box.kind !== "tick";
  const cut = part.key.lastIndexOf(".");
  const groupKey = cut < 0 ? "" : part.key.slice(0, cut);
  const own = {
    type: isRadio ? "radio" : "checkbox",
    name: isRadio && cell.group ? idIn({ key: groupKey }, cell.group.id) : undefined,
    ...saidOf(part, cell),
    checked: mark(isOn(cell, part.given[cell.at])),
  };
  return `<span class="in">${words}</span><input class="e"${written(own)}>`;
}
/** What somebody types in, in one line or in many. */
function fieldHtml({ part, ahead }: Writing, cell: Cell): string {
  const says = { ...typingOf(part.list, cell), ...saidOf(part, cell) };
  if (isRolling(cell)) {
    const text = typedIn(cell, part.given[cell.at]);
    // A browser leaves out a first line that is empty, unless there is one more.
    const start = text.startsWith("\n") ? "\n" : "";
    return `<textarea class="in" rows="1"${written(says)}>${start}${clean(text)}</textarea>`;
  }
  const own = { ...says, ...valueOf(part, cell, ahead !== undefined) };
  const read = cell.picks ? readHtml(part, cell, clean(hintIn(part, cell))) : "";
  return `<input class="in" size="1"${written(own)}>${read}`;
}
/** What stands in a box that holds no others. */
function wordsIn(writing: Writing, cell: Cell): string {
  const [{ part, ahead }, { kind }] = [writing, cell.box];
  if (hasCheck(cell)) {
    return checkHtml(part, cell);
  }
  if (kind === "field") {
    return fieldHtml(writing, cell);
  }
  if (kind === "choice") {
    const says = written(saidOf(part, cell));
    return choiceKit().twin?.choiceHtml(part, cell, says, ahead !== undefined) ?? "";
  }
  if (isSlider(cell)) {
    return sliderKit().twin?.sliderHtml(part, cell, written(saidOf(part, cell))) ?? "";
  }
  if (kind === "picture" || kind === "model") {
    return imageHtml(part, cell) + toldIn(part, cell);
  }
  return part.marks[cell.at]?.html ?? clean(part.words[cell.at] ?? "");
}
/**
 * Where boxes share the rest or scroll, what is inside of them stands a step further in, and so do the words in the head of a
 * column. `more` is for a table and its rows.
 */
function wrapScroller(cell: Cell, inside: string, more: Attributes): string {
  const { name, scrolls } = cell.box;
  const isNamed = scrolls !== undefined && !isPlainName(name) && !cell.tablist && !cell.tabpanel;
  const onInner = Boolean(cell.table || cell.tablist);
  const about = {
    class: scrolls ? "v" : "w",
    ...(isNamed && { role: "group", "aria-label": name }),
    ...(!onInner && more),
  };
  const own = written({ class: "in", ...(onInner && more) });
  return `<div${written(about)}><div${own}>${inside}</div></div>`;
}
function wrap(cell: Cell, inside: string, more: Attributes = {}): string {
  if (isScroller(cell)) {
    return wrapScroller(cell, inside, more);
  }
  if (!canSort(cell) && cell.clamp === undefined && (!cell.isShared || hasInput(cell))) {
    return inside;
  }
  const tag = cell.holds ? "div" : "span";
  return `<${tag}${written({ class: "in", ...(cell.clamp !== undefined && { dir: "auto" }), ...(cell.tablist && more) })}>${inside}</${tag}>`;
}
function moreInsideOf({ part, ahead }: Writing, cell: Cell): Attributes {
  const { roles, sheet } = tableKit();
  return {
    ...(cell.table && roles?.tableSays(part, cell)),
    ...(cell.tablist && tablistSays(cell)),
    ...(cell.isBetween && { role: "rowgroup" }),
    style: ahead && sheet?.heightsInside(part, cell, spacersOf, ahead.rowsAt),
  };
}

/** The boxes in a box, then those that lie over it. */
function insideOf(writing: Writing, cell: Cell): string {
  const { part } = writing;
  const { list } = part;
  const spacers = cell.lined ? NO_SPACERS : spacersOf(list, cell);
  const spacer = cell.tablist ? TABLIST_SPACER : SPACER;
  let flow = tableKit().roles?.cellsIn(part, cell, (kid) => boxHtml(writing, kid)) ?? "";
  let over = "";
  for (let at = cell.at + 1; at < cell.end; at = cellAt(list, at).end) {
    const kid = cellAt(list, at);
    if (isLifted(kid)) {
      over += overHtml(writing, kid);
    } else if (!kid.column) {
      flow += `${spacers.has(at) ? spacer : ""}${boxHtml(writing, kid)}`;
    }
  }
  return (
    wrap(cell, flow + (spacers.has(cell.end) ? spacer : ""), moreInsideOf(writing, cell)) + over
  );
}
function overHtml(writing: Writing, cell: Cell): string {
  const { part } = writing;
  const isThere = part.isThere[cell.at] === true;
  if (cell.isDialog) {
    const label = { "aria-label": labelOf(part, cell), open: mark(isThere) };
    return `<dialog class="o" tabindex="-1" aria-modal="true"${written(label)}>${boxHtml(writing, cell)}</dialog>`;
  }
  const kind = cell.stands ? "o n" : "o";
  return `<div class="${kind}"${isThere ? "" : " hidden"}>${boxHtml(writing, cell)}</div>`;
}
const NO_SPACERS: ReadonlySet<number> = new Set();
const SPACER = '<i class="s"></i>';
const TABLIST_SPACER = '<i class="s" role="none"></i>';
/**
 * Before which boxes a spacer stands, and whether one stands at the end: that's the number behind
 * the last box. A box in the middle or at the end takes everything behind it along, and it does so
 * even while it isn't there. Nothing jumps when it comes or goes.
 */
function spacersOf(list: Cells, cell: Cell): ReadonlySet<number> {
  const found = new Set<number>();
  let side: Cell["sits"][number] = "start";
  for (let at = cell.at + 1; at < cell.end; at = cellAt(list, at).end) {
    const kid = cellAt(list, at);
    const sits = isLifted(kid) ? "start" : kid.sits[cell.along];
    if ((sits === "middle" && side === "start") || (sits === "end" && side !== "end")) {
      found.add(at);
      side = sits;
    }
  }
  return side === "middle" ? found.add(cell.end) : found;
}

/** What a dialog is called: by the first title in it, or else by its name in the drawing. */
export function labelOf({ list, words }: Part, dialog: Cell): string {
  const inside = list.cells.slice(dialog.at, dialog.end);
  const title = inside.find(({ at, box }) => box.kind === "title" && isSpoken(words[at]));
  return (title && words[title.at]) ?? dialog.box.name;
}

function attributesOf(tag: string, part: Part, cell: Cell): Attributes {
  const { id, at, box, rows } = cell;
  // Where a field shares the rest, the input in it says all of that. And in a choice, a slider or a tick, that's the element in which one
  // chooses.
  const isAround = (isInput(box.kind) && tag !== "input") || hasCheck(cell);
  const hasInnerId = isAround && cell.texts !== undefined;
  return {
    class: `b${id}`,
    // By this, a button names its menu, a tab or a fold what it shows, and a pane its tab.
    id:
      !hasInnerId &&
      (cell.isMenu || cell.isFolded || cell.tab !== undefined || cell.tabpanel !== undefined)
        ? idIn(part, id)
        : undefined,
    ...namesOf(part, cell),
    hidden: mark(part.isThere[at] !== true && !isLifted(cell)),
    ...(tag === "button" && { type: "button" }),
    ...(tag === "input" && {
      ...{ size: "1", ...typingOf(part.list, cell) },
      ...valueOf(part, cell),
    }),
    ...(rows ? listOf(part, cell) : isAround ? {} : saidOf(part, cell)),
  };
}
