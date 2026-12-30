// A page as HTML, laid out by the browser: the twin. Every box of the drawing has its element,
// always. One that isn't there right now is hidden. This file only writes text and knows no
// browser, so a build or a server can use it too.
import { isPicture, type Sits } from "#bones/place";
import { isUsed, type Kind } from "#bones/tree";
import { hasBox } from "#engine/colors";
import { faceOf, letterIn } from "#engine/face";
import { heardName, isMute, isPlainName, isSpoken, isToldInside, isUnit } from "#engine/heard";
import { isLong } from "#engine/list";
import {
  handsOf,
  holdsMore,
  isOff,
  isOn,
  type Part,
  rowsOf as itemsOf,
  typedIn,
} from "#engine/given";
import { type OwnSketch, sketchOf } from "#engine/sketch";
import {
  type Cell,
  type Cells,
  isHollow,
  isInHanging,
  isLifted,
  isRolling,
  isScroller,
  nameAt,
  nameOf,
  type Page,
} from "#engine/page";
import { HIGH } from "#twin/shown";

/** So many rows of a long list are in a page as text: more than most screens show at once. */
export const FIRST = 24;
/** The number of the first of those. What opens at its end has the last ones. */
export const firstOf = (list: Cells, cell: Cell, count: number): number =>
  isInHanging(list, cell) ? Math.max(0, count - FIRST) : 0;
/** Writes the rows of a list. */
export type RowsOf = (list: Cell, part: Part) => string;
/** Writes what code draws into a box, or behind the page whose box this is. Nothing for all others. */
export type Stills = (part: Part, cell: Cell) => string;
interface Writing {
  readonly part: Part;
  readonly rowsOf: RowsOf;
  /** Only a page as text needs this. While a page runs, the player writes them by itself. */
  readonly stills: Stills | undefined;
  /** The main title of the page. All others come after it. */
  readonly title: Cell | undefined;
  /** Which boxes stand for `<main>`, `<header>`, `<footer>` and `<nav>`, by their number. */
  readonly places: ReadonlyMap<number, string>;
  readonly isRow: boolean;
}
const NO_PLACES: ReadonlyMap<number, string> = new Map();

/** What goes into the element that holds the page. */
export function pageHtml({ cells }: Page, part: Part, rowsOf: RowsOf, stills?: Stills): string {
  const title = mainTitleOf(part);
  const writing = { part, rowsOf, stills, title, places: placesOf(cells), isRow: false };
  return boxHtml(writing, first(part.list));
}
/** One row of a list that has so many. `room` is for others above it that aren't there, in pixels. */
export function rowHtml(
  part: Part,
  rowsOf: RowsOf,
  list: Cell,
  count: number,
  room = 0,
  stills?: Stills,
): string {
  const writing = { part, rowsOf, stills, title: undefined, places: NO_PLACES, isRow: true };
  const inside = boxHtml(writing, first(part.list));
  const about = {
    ...placeOf(part, list, count),
    style: room > 0 ? `margin-top:${room}px` : undefined,
  };
  return `<div class="r" role="listitem"${written(about)}>${inside}</div>`;
}
/** Which row it is, and of how many. A browser counts only those that exist. */
export const placeOf = ({ number }: Part, list: Cell, count: number): Attributes => {
  const isOne = isLong(list, count);
  return {
    "aria-posinset": isOne ? String(number + 1) : undefined,
    "aria-setsize": isOne ? String(count) : undefined,
  };
};

const cellAt = ({ cells }: Cells, at: number): Cell => cells[at] as Cell;
const first = (list: Cells): Cell => cellAt(list, 0);
const isInLifted = (cells: readonly Cell[], cell: Cell): boolean => {
  const around = cells[cell.up];
  return isLifted(cell) || (around !== undefined && isInLifted(cells, around));
};
const isTitle = ({ box, holds }: Cell): boolean => box.kind === "title" && !holds;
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

const MARKS: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
export const clean = (text: string): string =>
  text.replace(/[&<>"]/g, (mark) => MARKS[mark] ?? mark);
/** An address that a link can lead to. One such as `javascript:` would run whatever stands in it. */
export const isSafe = (to: string): boolean => {
  const scheme = /^([^/?#:]*):/.exec(to)?.[1];
  return scheme === undefined || /^\s*(https?|mailto|tel)$/i.test(scheme);
};

function boxHtml(writing: Writing, cell: Cell): string {
  const { part } = writing;
  const tag = tagOf(cell, writing);
  const still = writing.stills?.(part, cell) ?? "";
  const about = attributesOf(tag, part, cell);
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
    ? insideOf(writing, cell) + still
    : wrap(cell, wordsIn(writing, cell) + still);
  return `${start}${inside}</${tag}>`;
}
/**
 * What code draws stands in a frame over all of its box. Behind a page means above its ground, and below all of its boxes.
 * With an order of its own, the frame would be a picture for itself, and light in there would add to nothing. So it only says
 * by this name how deep all of that lies. `when` says that it's only for the day, or for the night.
 */
export const DEEP = "--qd-deep";
export const frameOf = (isBehind: boolean, high = 0, when = ""): Attributes => ({
  class: `qd-sketch${when}`,
  style: `position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none${isBehind ? `;${DEEP}:-1` : high > 0 ? `;${HIGH}:${Math.round(high)}px` : ""}`,
});
/** How high that is, when the box itself is as high as this. */
export const highOf = ({ size, look }: Cell, high: number): number =>
  size[1] < 0 ? high - 2 * look.padY : 0;
/** When a page has a ground of its own, what is behind it lies on that, and not below it. */
export const isApart = (part: Part, cell: Cell): boolean => cell.up < 0 && hasBox(part, cell);
export const APART = "isolation:isolate";
export const frameHtml = (inside: string, ...how: Parameters<typeof frameOf>): string =>
  `<div${written(frameOf(...how))}>${inside}</div>`;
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
      return holds ? "div" : cell === title ? "h1" : "h2";
    case "text":
      // Whoever copies two rows gets two lines. Between two paragraphs, there would be an empty one.
      return holds ? "div" : isRow ? "span" : "p";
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
  return part.marks[cell.at]?.html ?? clean(part.words[cell.at] ?? "");
}
/** What code draws there, as a table. Nobody sees it, and a screen reader goes through it cell by cell. */
export const tableHtml = (table: string | undefined): string =>
  table === undefined ? "" : `<div${written(TOLD)}>${table}</div>`;
export const TOLD: Attributes = {
  class: "qd-told",
  style:
    "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap",
};
/** What somebody can use behind a page has an element there as well: for the keys, and with its words for a screen reader. */
export const groupOf = (says: string): Attributes => ({
  ...{ class: "qd-behind", role: "group", "aria-label": says, tabindex: "0", "data-used": "" },
  style: "position:absolute;inset:0;pointer-events:none",
});
export const groupHtml = ({ says, table, ...sketch }: OwnSketch): string =>
  sketch.isUsed ? `<div${written(groupOf(says))}>${tableHtml(table?.())}</div>` : "";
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
/** Where boxes share the rest or scroll, what is inside of them stands a step further in. */
function wrap(cell: Cell, inside: string): string {
  if (isScroller(cell)) {
    if (!cell.box.scrolls) {
      return `<div class="w"><div class="in">${inside}</div></div>`;
    }
    const { name } = cell.box;
    const about = isPlainName(name) ? "" : written({ role: "group", "aria-label": name });
    return `<div class="v"${about}><div class="in">${inside}</div></div>`;
  }
  if (!cell.isShared || (!cell.holds && cell.box.kind === "field")) {
    return inside;
  }
  const tag = cell.holds ? "div" : "span";
  return `<${tag} class="in">${inside}</${tag}>`;
}

/** The boxes in a box, then those that lie over it. */
function insideOf(writing: Writing, cell: Cell): string {
  const { list, isThere } = writing.part;
  const spacers = spacersOf(list, cell);
  let flow = "";
  let over = "";
  for (let at = cell.at + 1; at < cell.end; at = cellAt(list, at).end) {
    const kid = cellAt(list, at);
    if (!isLifted(kid)) {
      flow += `${spacers.has(at) ? SPACER : ""}${boxHtml(writing, kid)}`;
    } else if (kid.isDialog) {
      const label = { "aria-label": labelOf(writing.part, kid), open: mark(isThere[at] === true) };
      over += `<dialog class="o" tabindex="-1" aria-modal="true"${written(label)}>${boxHtml(writing, kid)}</dialog>`;
    } else {
      const kind = kid.stands ? "o n" : "o";
      over += `<div class="${kind}"${isThere[at] ? "" : " hidden"}>${boxHtml(writing, kid)}</div>`;
    }
  }
  return wrap(cell, flow + (spacers.has(cell.end) ? SPACER : "")) + over;
}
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
function written(attributes: Attributes): string {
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
/** What a list is called for whoever can't see it. One of which nobody can hear anything isn't there for them. */
export const listNameOf = (part: Part, cell: Cell): Attributes => ({
  "aria-label": itemsOf(part, cell)?.says ?? cell.box.name,
  "aria-hidden": isMute(part, cell) ? "true" : undefined,
});
/** A long list begins with its first rows, and with room for all others. So its scroll bar is right at once. */
function listOf(part: Part, cell: Cell): Attributes {
  const count = itemsOf(part, cell)?.items?.length ?? 0;
  const below = isLong(cell, count) ? count - firstOf(part.list, cell, count) - FIRST : 0;
  const room = below * (cell.pitch ?? 0);
  return {
    ...{ role: "list", ...listNameOf(part, cell) },
    style: room > 0 ? `padding-bottom:${room}px` : undefined,
  };
}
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
  if (!isUsed(box.kind)) {
    return pressOf(part, cell, says, name);
  }
  // Without words, the name of the box is better than nothing in a field, also for whoever sees it.
  const hint = says.trim() === "" ? box.name : says;
  const isTold = holds ? name === box.name && isToldInside(part, cell) : name === says;
  return {
    ...usedOf(part, cell, hint, name),
    ...labelIf(box.kind === "field" || !isTold, name),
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
  const { at, holds, up } = cell;
  const canPress = typeof handsOf(part.given[at]).onPress === "function";
  const isSilent = isMute(part, cell);
  const isImage = !isSilent && isShown(part, cell, says === "" ? undefined : says);
  const isTold = holds ? isToldInside(part, cell) : !isDrawn(cell) && name === says;
  // Nobody would find a button inside of a button, and a link neither.
  const isButton = canPress && !holdsMore(part, cell);
  return {
    ...labelIf(isImage || (isButton && !isTold), name),
    role: isButton ? "button" : isImage ? "img" : undefined,
    "aria-hidden": isSilent ? "true" : undefined,
    ...(cell.menus && (isButton ? menuOf(part, cell) : NO_MENU)),
    // Of all rows, Tab goes to one, and the player says which.
    tabindex: canPress ? (up < 0 ? "-1" : "0") : undefined,
    "data-press": mark(canPress),
    ...sketchedIn(part, cell, name),
  };
}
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
