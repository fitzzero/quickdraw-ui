// A page as HTML, laid out by the browser: the twin. Every box of the drawing has its element,
// always. One that isn't there right now is hidden. This file only writes text and knows no
// browser, so a build or a server can use it too.
import { isPicture, type Sits } from "#bones/place";
import { isUsed, type Kind } from "#bones/tree";
import { hasBox } from "#engine/colors";
import { faceOf, letterIn } from "#engine/face";
import { heardName, isMute, isPlainName, isSpoken, isToldInside, isUnit } from "#engine/heard";
import { handsOf, isOff, isOn, type Part, typedIn } from "#engine/given";
import { sketchOf } from "#engine/sketch";
import {
  type Cell,
  type Cells,
  isHollow,
  isLifted,
  isRolling,
  isScroller,
  nameAt,
  nameOf,
  type Page,
} from "#engine/page";
import {
  cellRole,
  isInTable,
  isWrapped,
  listOf,
  placeOf,
  roleOf,
  rowsSay,
  sortOf,
} from "#twin/roles";
import { canSort, heightsIn, type RowsAt, sharedIn, slotsOf, SORTED } from "#twin/table";

export { indexOf, listNameOf, placeOf } from "#twin/roles";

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
    !isInTable(cell) &&
    !isInLifted(cells, cell) &&
    !isInMany(cells, cell);
  const main = cells.find((cell) => isPlain(cell) && cell.box.name === "Main") ?? cells[0];
  const found = new Map<number, string>(main && !main.table ? [[main.id, "main"]] : []);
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

const MARKS: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
export const clean = (text: string): string =>
  text.replace(/[&<>"]/g, (mark) => MARKS[mark] ?? mark);
/** An address that a link can lead to. One such as `javascript:` would run whatever stands in it. */
const isSafe = (to: string): boolean => {
  const scheme = /^\s*([^/?#]*?):/.exec(to)?.[1];
  return scheme === undefined || /^(https?|mailto|tel)$/i.test(scheme);
};

function boxHtml(writing: Writing, cell: Cell): string {
  const { part, ahead, index } = writing;
  const tag = tagOf(cell, writing);
  const still = ahead?.still(part, cell) ?? "";
  const about = {
    ...attributesOf(tag, part, cell),
    ...(ahead && sharedIn(part, cell, spacersOf, ahead.rowsAt)),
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
      // Whoever copies two rows gets two lines. Between two paragraphs, there would be an empty one.
      return holds ? "div" : isTitle(cell) ? (cell === title ? "h1" : "h2") : isRow ? "span" : "p";
    case "field":
      // Where it shares the rest, its room stands one step further in, as for every other box. So does a field for
      // many lines: a browser makes that as wide as the words in it, and its box doesn't care.
      return holds || isHollow(cell) ? "div" : "input";
    default:
      return "div";
  }
}
/** What stands in a box that holds no others. */
function wordsIn({ part }: Writing, cell: Cell): string {
  const { kind } = cell.box;
  if (isRolling(cell)) {
    const text = typedIn(cell, part.given[cell.at]);
    // A browser leaves out a first line that is empty, unless there is one more.
    const start = text.startsWith("\n") ? "\n" : "";
    return `<textarea class="in" rows="1"${written(saidOf(part, cell))}>${start}${clean(text)}</textarea>`;
  }
  if (kind === "field") {
    return `<input class="in"${written({ ...FIELD, ...saidOf(part, cell), ...valueOf(part, cell) })}>`;
  }
  if (kind === "picture" || kind === "model") {
    return imageHtml(part, cell) + tableHtml(sketchOf(part, cell)?.table?.());
  }
  return clean(part.words[cell.at] ?? "");
}
/** What code draws there, as a table. Nobody sees it, and a screen reader goes through it cell by cell. */
export const tableHtml = (table: string | undefined): string =>
  table === undefined ? "" : `<div${written(TOLD)}>${table}</div>`;
export const TOLD: Attributes = {
  class: "qd-told",
  style:
    "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap",
};
export function imageHtml(part: Part, cell: Cell): string {
  const image = imageOf(part, cell);
  return image ? `<img${written(image)}>` : "";
}
/**
 * The picture that code gives to a box, if it has an address. Only this way a screen reader says that it's one, and whoever
 * presses it for long or with the other button gets what they always get. It isn't a lazy one: Safari would load those once
 * more while the engine waits for the same picture. And a long list only has the rows around what one sees.
 */
export function imageOf(part: Part, cell: Cell): Attributes | undefined {
  const { src, says = "", isWhole = false } = faceOf(part, cell) ?? {};
  return src === undefined
    ? undefined
    : {
        alt: says === "" ? says : heardName(part, cell),
        // The engine can only draw what its server lets it read. And with this, both ask for the same.
        crossorigin: "anonymous",
        "data-fit": isWhole ? "whole" : undefined,
        src,
      };
}
/**
 * Where boxes share the rest or scroll, what is inside of them stands a step further in, and so do the words in the head of a
 * column. `style` is for a table's own.
 */
function wrap(cell: Cell, inside: string, style?: string): string {
  if (isScroller(cell)) {
    const { name, scrolls } = cell.box;
    const role = cell.isBetween ? "rowgroup" : "group";
    const about = {
      class: scrolls ? "v" : "w",
      ...(scrolls && !isPlainName(name) && { role, "aria-label": name }),
      ...(!cell.table && { style }),
    };
    const own = written({ class: "in", ...(cell.table && { style }) });
    return `<div${written(about)}><div${own}>${inside}</div></div>`;
  }
  if (!canSort(cell) && (!cell.isShared || (!cell.holds && cell.box.kind === "field"))) {
    return inside;
  }
  const tag = cell.holds ? "div" : "span";
  return `<${tag} class="in">${inside}</${tag}>`;
}

/** The boxes in a box, then those that lie over it. */
function insideOf(writing: Writing, cell: Cell): string {
  const { part, ahead } = writing;
  const { list, isThere } = part;
  const spacers = cell.lined ? NO_SPACERS : spacersOf(list, cell);
  let flow = cell.lined ? cellsIn(writing, cell) : "";
  let over = "";
  for (let at = cell.at + 1; at < cell.end; at = cellAt(list, at).end) {
    const kid = cellAt(list, at);
    if (!isLifted(kid)) {
      flow += kid.column ? "" : `${spacers.has(at) ? SPACER : ""}${boxHtml(writing, kid)}`;
    } else if (kid.isDialog) {
      const label = { "aria-label": labelOf(writing.part, kid), open: mark(isThere[at] === true) };
      over += `<dialog class="o" tabindex="-1" aria-modal="true"${written(label)}>${boxHtml(writing, kid)}</dialog>`;
    } else {
      const kind = kid.stands ? "o n" : "o";
      over += `<div class="${kind}"${isThere[at] ? "" : " hidden"}>${boxHtml(writing, kid)}</div>`;
    }
  }
  const hasRows = cell.table !== undefined || (cell.isBetween === true && isScroller(cell));
  const style = hasRows && ahead ? heightsIn(part, cell, spacersOf, ahead.rowsAt) : undefined;
  return wrap(cell, flow + (spacers.has(cell.end) ? SPACER : ""), style) + over;
}
/**
 * The boxes in a row of a table. What says something about itself, such as a button, has a cell around it. Those that stand in
 * one column are in one cell.
 */
const cellsIn = (writing: Writing, row: Cell): string =>
  slotsOf(writing.part.list, row)
    .map((kids) => {
      const [one, ...others] = kids;
      const inside = kids.map((kid) => boxHtml(writing, kid)).join("");
      const isPlain = one.rows !== undefined || (others.length === 0 && !isWrapped(one));
      const about = {
        class: others.length > 0 ? `c c${one.id}` : "c",
        role: cellRole(one),
        ...sortOf(writing.part, one),
      };
      return isPlain ? inside : `<div${written(about)}>${inside}</div>`;
    })
    .join("");
const NO_SPACERS: ReadonlySet<number> = new Set();
const SPACER = '<i class="s"></i>';
/**
 * Before which boxes a spacer stands, and whether one stands at the end: that's the number behind
 * the last box. A box in the middle or at the end takes everything behind it along, and it does so
 * even while it isn't there. Nothing jumps when it comes or goes.
 */
function spacersOf(list: Cells, cell: Cell): ReadonlySet<number> {
  const found = new Set<number>();
  let side: Sits = "start";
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

/** By their names. `undefined` means that an element doesn't have this one. */
export type Attributes = Readonly<Record<string, string | undefined>>;
export function written(attributes: Attributes): string {
  let text = "";
  for (const name of Object.keys(attributes)) {
    const value = attributes[name];
    if (value !== undefined) {
      text += value === "" ? ` ${name}` : ` ${name}="${clean(value)}"`;
    }
  }
  return text;
}
/** One that is there or isn't, and says nothing else. */
const mark = (is: boolean): string | undefined => (is ? "" : undefined);

function attributesOf(tag: string, part: Part, cell: Cell): Attributes {
  const { id, at, box, rows } = cell;
  // Where a field shares the rest, the input in it says all of that.
  const isAround = box.kind === "field" && tag !== "input";
  return {
    class: `b${id}`,
    id: cell.isMenu ? idOf(id) : undefined,
    ...namesOf(part, cell),
    hidden: mark(part.isThere[at] !== true && !isLifted(cell)),
    ...(tag === "button" && { type: "button" }),
    ...(tag === "input" && { ...FIELD, ...valueOf(part, cell) }),
    ...(rows ? listOf(part, cell) : isAround ? {} : saidOf(part, cell)),
  };
}
/** By this, a button names its menu. */
const idOf = (id: number): string => `qd-${id}`;
/**
 * What a style sheet writes into a box: its name, if the skin shows those, or the letter that stands there until its
 * picture has come.
 */
export function namesOf(part: Part, cell: Cell): Attributes {
  const face = faceOf(part, cell);
  const nameIf = (place: Cell["named"]): string | undefined =>
    nameAt(cell) === place && !face ? nameOf(cell.box) : undefined;
  return {
    ...{ "data-edge": nameIf("edge"), "data-top": nameIf("top"), "data-middle": nameIf("middle") },
    "data-letter": (face && letterIn(face.letter)) || undefined,
  };
}
const FIELD: Attributes = { size: "1", autocomplete: "off" };
/** Only for the beginning. From then on a browser takes what stands in a field from somewhere else. */
const valueOf = ({ given }: Part, cell: Cell): Attributes => ({
  value: typedIn(cell, given[cell.at]) || undefined,
});

/**
 * Whether any of that can change while the page runs. Of a picture, one hears nothing when its name stands beside it, and of a
 * sign such as "%" only when a number does.
 */
export const canChange = ({ needed, box }: Cell): boolean =>
  needed !== undefined || isPicture(box.kind) || isUnit(box);
/**
 * What an element says about its box beside the words, as far as code can change it. For a field
 * that's the input, wherever it stands.
 */
export function saidOf(part: Part, cell: Cell): Attributes {
  const { at, box, holds } = cell;
  const [says = "", name] = [part.words[at], heardName(part, cell)];
  const sign = canSort(cell) ? { [SORTED]: handsOf(part.given[at]).sorted } : {};
  if (!isUsed(box.kind)) {
    return { ...pressOf(part, cell, says, name), ...sign };
  }
  // Without words, the name of the box is better than nothing in a field, also for whoever sees it.
  const hint = says.trim() === "" ? box.name : says;
  const isTold = holds ? name === box.name && isToldInside(part, cell) : name === says;
  return {
    ...usedOf(part, cell, hint, name),
    ...labelIf(box.kind === "field" || !isTold, name),
    ...sign,
  };
}
/** Whether the menu of a button is open, and which one that is. The drawing says that it belongs to it. */
function menuOf({ isThere, open }: Part, { menus }: Cell): Attributes {
  const isOpen = menus?.some(({ id, at }) => (at === undefined ? open.has(id) : isThere[at]));
  const alone = menus?.filter(({ isOne }) => isOne) ?? [];
  return menus
    ? {
        "aria-expanded": String(isOpen === true),
        "aria-controls": alone.map(({ id }) => idOf(id)).join(" ") || undefined,
      }
    : {};
}
/** What somebody can use says how it is right now, too. */
function usedOf(part: Part, cell: Cell, hint: string, name: string): Attributes {
  const given = part.given[cell.at];
  const { onEnter, onType, to = "" } = handsOf(given);
  const isTurned = isOn(cell, given);
  const disabled = mark(isOff(cell, given));
  switch (cell.box.kind) {
    case "field":
      return {
        // One that grows is one line high while it's empty, and Safari would end a line where the words do.
        placeholder: cell.upTo === undefined ? hint : hint.replaceAll(/\s+/g, " "),
        "aria-label": name,
        // On a phone, some keyboards would only go on to the next field.
        enterkeyhint: onEnter && "go",
        ...(onType === null ? WAITING : { ...TYPING, disabled }),
      };
    case "toggle":
      return { role: "switch", "aria-checked": String(isTurned), disabled };
    case "link":
      return {
        href: isSafe(to) && to !== "" && disabled === undefined ? to : undefined,
        "aria-current": isTurned ? "page" : undefined,
        // Without an address, a browser takes it for words.
        ...(disabled === undefined ? NO_LINK : DEAD_LINK),
        ...menuOf(part, cell),
      };
    default:
      return { "aria-pressed": isTurned ? "true" : undefined, ...menuOf(part, cell), disabled };
  }
}
/**
 * Code has turned a field off, and somebody may be in it. A real `disabled` would take the focus and the cursor away, and
 * close the keyboard of a phone.
 */
const WAITING: Attributes = { readonly: "", "aria-disabled": "true", disabled: undefined };
const TYPING: Attributes = { readonly: undefined, "aria-disabled": undefined };
const NO_MENU: Attributes = { "aria-expanded": undefined, "aria-controls": undefined };
const DEAD_LINK: Attributes = { role: "link", "aria-disabled": "true" };
const NO_LINK: Attributes = { role: undefined, "aria-disabled": undefined };
/** What stands in an element is its name already. */
const labelIf = (is: boolean, name: string): Attributes => ({
  "aria-label": is ? name : undefined,
});
/** What somebody drew as a picture, or as a solid thing. No words stand in there. */
const isDrawn = ({ box, holds }: Cell): boolean => !holds && isPicture(box.kind);
/** Whether its element says that it's a picture. One that code gives has another element in there for that. */
function isShown(part: Part, cell: Cell, says: string | undefined): boolean {
  const face = faceOf(part, cell);
  return face ? face.src === undefined && says !== undefined : isDrawn(cell);
}
/** Whether a box can be pressed that is no button, and what somebody hears of any other one beside its words. */
function pressOf(part: Part, cell: Cell, says: string, name: string): Attributes {
  const { at, holdsUsed, up } = cell;
  const canPress = typeof handsOf(part.given[at]).onPress === "function";
  const isSilent = isMute(part, cell);
  const isImage = !isSilent && isShown(part, cell, says === "" ? undefined : says);
  const role = roleOf(cell);
  // Nobody would find a button inside of a button. And in a table, a row that one can press is still a row.
  const isButton = canPress && !holdsUsed && role === undefined;
  return {
    ...labelIf(isImage || (isButton && !isTold(part, cell, says, name)), name),
    role: role ?? (isButton ? "button" : isImage ? "img" : undefined),
    "aria-hidden": isSilent ? "true" : undefined,
    ...rowsSay(part, cell),
    ...(cell.menus && (isButton ? menuOf(part, cell) : NO_MENU)),
    // Of all rows, Tab goes to one, and the player says which.
    tabindex: canPress ? (up < 0 ? "-1" : "0") : undefined,
    "data-press": mark(canPress),
    ...sketchedIn(part, cell, name),
  };
}
/** Whether what stands in a box says its name already. */
const isTold = (part: Part, cell: Cell, says: string, name: string): boolean =>
  cell.holds ? isToldInside(part, cell) : !isDrawn(cell) && name === says;
/**
 * Whether somebody uses what code draws there, or it hears of a finger. What they use by its own keys is no picture, and what
 * stands in it can be read. When it does neither and lies on top, every hand goes through it to what is below.
 */
function sketchedIn(part: Part, cell: Cell, name: string): Attributes {
  const sketch = sketchOf(part, cell);
  const { isUsed: isTaken = false, isPointed = false } = sketch ?? {};
  const about = {
    ...{ "data-used": mark(isTaken), "data-pointed": mark(isPointed) },
    "data-through": mark(isLifted(cell) && sketch !== undefined && !isTaken && !isPointed),
  };
  return isTaken ? { ...about, role: "group", tabindex: "0", "aria-label": name } : about;
}
