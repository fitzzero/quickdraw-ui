// A page as HTML, laid out by the browser: the twin. Every box of the drawing has its element,
// always. One that isn't there right now is hidden. This file only writes text and knows no
// browser, so a build or a server can use it too.
import { canPress, type Part } from "#engine/given";
import type { Sits } from "#bones/place";
import { type Cell, type Cells, isLifted, isScroller, nameOf, type Page } from "#engine/page";

/** Writes the rows of a list. */
export type RowsOf = (list: Cell, part: Part) => string;
interface Writing {
  readonly part: Part;
  readonly rowsOf: RowsOf;
  /** The number of the page's title. All others come after it. */
  readonly title: number;
}

/** What goes into the element that holds the page. */
export function pageHtml({ cells }: Page, part: Part, rowsOf: RowsOf): string {
  const isTitle = (cell: Cell): boolean => cell.box.kind === "title" && !isInLifted(cells, cell);
  return boxHtml({ part, rowsOf, title: cells.find(isTitle)?.id ?? -1 }, first(part.list));
}
/** One row of a list. */
export const rowHtml = (part: Part, rowsOf: RowsOf): string =>
  `<div class="r" role="listitem">${boxHtml({ part, rowsOf, title: -1 }, first(part.list))}</div>`;

const cellAt = ({ cells }: Cells, at: number): Cell => cells[at] as Cell;
const first = (list: Cells): Cell => cellAt(list, 0);
const isInLifted = (cells: readonly Cell[], cell: Cell): boolean => {
  const around = cells[cell.up];
  return isLifted(cell) || (around !== undefined && isInLifted(cells, around));
};

const MARKS: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
const clean = (text: string): string => text.replace(/[&<>"]/g, (mark) => MARKS[mark] ?? mark);
/** An address that a link can lead to. One such as `javascript:` would run whatever stands in it. */
const isSafe = (to: string): boolean => {
  const scheme = /^\s*([^/?#]*?):/.exec(to)?.[1];
  return scheme === undefined || /^(https?|mailto|tel)$/i.test(scheme);
};

function boxHtml(writing: Writing, cell: Cell): string {
  const { part } = writing;
  const tag = tagOf(cell, writing);
  const start = `<${[tag, ...attributesOf(writing, cell)].join(" ")}>`;
  if (tag === "input") {
    return start;
  }
  if (cell.rows) {
    return `${start}${part.isThere[cell.at] ? writing.rowsOf(cell, part) : ""}</${tag}>`;
  }
  const inside = cell.holds ? insideOf(writing, cell) : wrap(cell, wordsIn(writing, cell));
  return `${start}${inside}</${tag}>`;
}
function tagOf({ id, up, box, holds, isShared }: Cell, { title }: Writing): string {
  switch (box.kind) {
    case "screen":
      return up < 0 ? "main" : "section";
    case "title":
      return holds ? "div" : id === title ? "h1" : "h2";
    case "text":
      return holds ? "div" : "p";
    case "button":
    case "toggle":
      return "button";
    case "link":
      return "a";
    case "field":
      // Where it shares the rest, its room stands one step further in, as for every other box.
      return isShared || holds ? "div" : "input";
    default:
      return "div";
  }
}
/** What stands in a box that holds no others. */
function wordsIn({ part }: Writing, cell: Cell): string {
  const { kind } = cell.box;
  if (kind === "field") {
    return `<input class="in" ${fieldAttributes(part, cell).join(" ")}>`;
  }
  return kind === "picture" || kind === "model" ? "" : clean(part.words[cell.at] ?? "");
}
/** Where boxes share the rest or scroll, what is inside of them stands a step further in. */
function wrap(cell: Cell, inside: string): string {
  if (isScroller(cell)) {
    const name = clean(cell.box.name);
    // It takes the focus, or nobody could scroll it with the keyboard.
    return `<div class="v" tabindex="0" role="group" aria-label="${name}"><div class="in">${inside}</div></div>`;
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
      over += `<dialog class="o"${labelOf(writing, kid)}${isThere[at] ? " open" : ""}>${boxHtml(writing, kid)}</dialog>`;
    } else {
      over += `<div class="o"${isThere[at] ? "" : " hidden"}>${boxHtml(writing, kid)}</div>`;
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
function labelOf({ part }: Writing, dialog: Cell): string {
  const { cells } = part.list;
  const inside = cells.slice(dialog.at, dialog.end);
  const title = inside.find(({ at, box }) => box.kind === "title" && part.words[at] !== "");
  return ` aria-label="${clean((title && part.words[title.at]) ?? dialog.box.name)}"`;
}

function attributesOf(writing: Writing, cell: Cell): string[] {
  const { part } = writing;
  const { id, at, box, named, rows } = cell;
  const { kind } = box;
  const isHidden = part.isThere[at] !== true && !isLifted(cell);
  return [
    `class="b${id}"`,
    ...(named ? [`data-${named}="${clean(nameOf(box))}"`] : []),
    ...(isHidden ? ["hidden"] : []),
    ...(rows ? ['role="list"', `aria-label="${clean(box.name)}"`] : []),
    ...(kind === "picture" || kind === "model"
      ? ['role="img"', `aria-label="${clean(box.name)}"`]
      : []),
    ...(tagOf(cell, writing) === "input" ? fieldAttributes(part, cell) : []),
    ...controlAttributes(part, cell),
  ];
}
/** Whether a button, a link or a toggle can be used right now, and how it stands. */
function controlAttributes(part: Part, { at, box: { kind } }: Cell): string[] {
  const given = part.given[at];
  const values = typeof given === "object" && given !== null ? given : {};
  if (kind === "button") {
    return ['type="button"', ...(canPress(given) ? [] : ["disabled"])];
  }
  if (kind === "toggle") {
    return [
      'type="button"',
      'role="switch"',
      `aria-checked="${"on" in values && values.on === true}"`,
    ];
  }
  if (kind === "link") {
    const to = "to" in values ? values.to : given;
    return typeof to === "string" && isSafe(to) ? [`href="${clean(to)}"`] : [];
  }
  return [];
}
/** What a field says while it's empty is also its name for whoever can't see it. */
function fieldAttributes(part: Part, { at, box }: Cell): string[] {
  const given = part.given[at];
  const value = typeof given === "object" && given !== null && "value" in given ? given.value : "";
  const says = clean(part.words[at] || box.name);
  return [
    'size="1"',
    'autocomplete="off"',
    `placeholder="${says}"`,
    `aria-label="${says}"`,
    ...(typeof value === "string" && value !== "" ? [`value="${clean(value)}"`] : []),
  ];
}
