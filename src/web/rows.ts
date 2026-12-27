// Rows that can be pressed. A whole list is one stop for the Tab key, and from there the arrows go on. Or
// a keyboard would have to walk through every row to get past them. A long list doesn't have all of its
// rows, so here a row is found by its number.
import { handsOf, type Part } from "#engine/given";
import { MOST } from "#engine/list";
import { type Cell, isLifted } from "#engine/page";
import { isUsed } from "#bones/tree";
import { type Attributes, saidOf } from "#twin/html";
import type { Twin } from "#web/twin";

/** The list that a row stands in, if it's a row. */
const listOf = (row: Element): Element | null =>
  row.parentElement?.className === "r" ? row.parentElement.parentElement : null;

/** The row that Tab goes to. */
const stopIn = (list: Element): HTMLElement | null =>
  list.querySelector(':scope>.r>[data-press][tabindex="0"]');

/** Makes sure that Tab goes to one of the rows: to the one from before, or else to the first that one sees. */
export function setStop(list: Element, seen: readonly Element[]): void {
  if (!stopIn(list)) {
    const rows = [...list.querySelectorAll(":scope>.r>[data-press]")];
    const stop = rows.find((row) => seen.includes(row)) ?? rows[0];
    stop?.setAttribute("tabindex", "0");
  }
}
/**
 * What scrolls is a stop for Tab itself, for as long as nobody can use anything in it. Or a keyboard could never move it.
 * Some browsers do that by themselves, but not all of them.
 */
export function setStops(twin: Twin, part = twin.part): void {
  const { cells, scrollers } = part.list;
  for (const at of scrollers) {
    const view = twin.scrollerAt(part, at);
    const wanted = hasStop(twin, part, at + 1, cells[at]?.end) ? "-1" : "0";
    if (view.getAttribute("tabindex") !== wanted) {
      view.setAttribute("tabindex", wanted);
    }
  }
  for (const { at, rows } of cells) {
    if (rows && rows.scrollers.length > 0) {
      twin.rowsAt(part, at).forEach((row) => setStops(twin, row));
    }
  }
}
/** Whether somebody can use one of these boxes right now. Whatever lies over them stands elsewhere. */
function hasStop(twin: Twin, part: Part, from = 0, to = part.list.cells.length): boolean {
  for (let at = from; at < to; ) {
    const cell = part.list.cells[at] as Cell;
    const isSeen = part.isThere[at] === true && !isLifted(cell);
    if (isSeen && (canUse(part, cell) || twin.rowsAt(part, at).some((row) => hasStop(twin, row)))) {
      return true;
    }
    at = isSeen ? at + 1 : cell.end;
  }
  return false;
}
/** Whether a box takes the focus right now. */
function canUse(part: Part, cell: Cell): boolean {
  const { at, box, holds } = cell;
  if (!isUsed(box.kind)) {
    return typeof handsOf(part.given[at]).onPress === "function";
  }
  const { href, disabled } = saidOf(part, cell);
  return box.kind === "link"
    ? href !== undefined
    : disabled === undefined && (box.kind !== "field" || !holds);
}
/** Tab comes back to the row that had the focus last. */
export function stopAt(row: HTMLElement): void {
  const list = listOf(row);
  if (list && row.tabIndex !== 0) {
    stopIn(list)?.setAttribute("tabindex", "-1");
    row.tabIndex = 0;
  }
}

/** Goes from one row to another, also to one that isn't there yet. Says whether the key is one for that. */
export function goFrom(twin: Twin, row: HTMLElement, key: string): boolean {
  const [here, home] = [twin.boxAt(row), twin.boxAt(listOf(row))];
  const list = home && twin.listAt(home.part, home.at);
  if (!here || !list) {
    return false;
  }
  const { number } = here.part;
  const isAcross = home.part.list.cells[home.at]?.along === 0;
  const [back, on] = isAcross ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
  const way = new Map([
    [back, [number - 1, -1]],
    [on, [number + 1, 1]],
    ["Home", [0, 1]],
    ["End", [list.count - 1, -1]],
  ] as const).get(key);
  if (!way) {
    return false;
  }
  const [first, by] = way;
  // Some rows can't be pressed. Those that aren't there have to be made to find that out, so it ends somewhere.
  let left = MOST;
  for (let at = first; left > 0 && at >= 0 && at < list.count; at += by) {
    left -= Number(!list.there.has(at));
    const next = twin.rowTo(home, at);
    if (next?.matches("[data-press]")) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: "nearest", inline: "nearest" });
      break;
    }
  }
  // Now somebody sees others, and those from the way there can go.
  twin.reach();
  return true;
}

/**
 * Who gets the focus when somebody presses this, and its row is gone after that: the same box in the row
 * that takes its place, or in the last one. Without any other row, it's the list.
 */
export function heirOf(twin: Twin, element: Element): () => Element | null {
  const row = element.closest(".r");
  const list = row?.parentElement ?? null;
  const home = twin.boxAt(list);
  const number = twin.boxAt(row?.firstElementChild)?.part.number ?? 0;
  return () => {
    const last = (home && twin.listAt(home.part, home.at)?.count) ?? 0;
    const next = home && twin.rowTo(home, Math.min(number, last - 1));
    return next?.parentElement?.querySelector(`.${element.className}`) ?? list;
  };
}

/** What one sees of a list, counted from its top in pixels of the page. Half a pixel more is no harm. */
export function sightOf(list: Element, { root, zoom }: Twin): readonly [from: number, to: number] {
  const start = list.getBoundingClientRect().top;
  let { top, bottom } = root.getBoundingClientRect();
  for (
    let view = list.closest(".v,.w");
    view;
    view = view.parentElement?.closest(".v,.w") ?? null
  ) {
    const rect = view.getBoundingClientRect();
    [top, bottom] = [Math.max(top, rect.top), Math.min(bottom, rect.bottom)];
  }
  return [(top - start) / zoom - 1, (bottom - start) / zoom + 1];
}

/** Gives an element what it says about itself. Says whether any of that is different now. */
export function setAll(element: Element, attributes: Attributes): boolean {
  let isOther = false;
  for (const [name, value] of Object.entries(attributes)) {
    const before = element.getAttribute(name);
    // Which row Tab goes to is nothing that code gives.
    const isStop = name === "tabindex" && before !== null && value !== undefined;
    if (before !== (value ?? null) && !isStop) {
      isOther = true;
      if (value === undefined) {
        element.removeAttribute(name);
      } else {
        element.setAttribute(name, value);
      }
    }
  }
  return isOther;
}
