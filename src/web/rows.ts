// Rows that can be pressed. A whole list is one stop for the Tab key, and from there the arrows go on. Or
// a keyboard would have to walk through every row to get past them. A long list doesn't have all of its
// rows, so here a row is found by its number.
import { handsOf, type Part } from "#engine/given";
import { type List, MOST } from "#engine/list";
import { type Cell, isLifted } from "#engine/page";
import { isUsed, looksLikeField } from "#bones/tree";
import { type Attributes, saidOf } from "#twin/html";
import type { Twin } from "#web/twin";

/** Whether this is the element around a row. */
export const isRow = (element: Element): boolean => element.className === "r";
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
    // A table only scrolls when its columns have no room. Until then, it's no stop.
    const canMove = !cells[at]?.table || twin.fields.tables?.isCut(part, at);
    const wanted = !canMove || hasStop(twin, part, at + 1, cells[at]?.end) ? "-1" : "0";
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
    const { onPress } = handsOf(part.given[at]);
    return typeof onPress === "function" || part.marks[at]?.hasLinks === true;
  }
  const { href, disabled } = saidOf(part, cell);
  return box.kind === "link"
    ? href !== undefined
    : disabled === undefined && (!looksLikeField(box.kind) || !holds);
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

/** The row that has this number in a list by now, or else its last one. In a long list, it comes right now. */
export function rowNow(twin: Twin, list: Element, number: number): HTMLElement | undefined {
  const home = twin.boxAt(list);
  const count = (home && twin.listAt(home.part, home.at)?.count) ?? 0;
  return home && count > 0 ? twin.rowTo(home, Math.min(number, count - 1)) : undefined;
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

/** How much room there is above a row, for others that aren't there. */
const rooms = new WeakMap<Part, number>();
const pixels = (room: number): string => (room > 0 ? `${room}px` : "");
/** What isn't there of a list is room. A screen reader has nothing to skip then, and a scroll bar is right. */
export function makeRoom(
  box: HTMLElement,
  { rows, count, pitch }: List,
  outsideOf: (row: Part) => HTMLElement | undefined,
): void {
  let number = 0;
  for (const row of rows) {
    const room = (row.number - number) * pitch;
    if ((rooms.get(row) ?? 0) !== room) {
      rooms.set(row, room);
      (outsideOf(row) as HTMLElement).style.marginTop = pixels(room);
    }
    number = row.number + 1;
  }
  const below = pixels((count - number) * pitch);
  if (box.style.paddingBottom !== below) {
    box.style.paddingBottom = below;
  }
}

/** Whoever goes on from something that nobody can use any more doesn't come back to it with Tab. */
const letGo = ({ currentTarget: left }: Event): void => {
  if (left instanceof Element && !left.matches("[data-press],[data-used]")) {
    left.removeAttribute("tabindex");
  }
};
/** Gives an element what it says about itself. Says whether any of that is different now. */
export function setAll(element: Element, attributes: Attributes): boolean {
  let isOther = false;
  for (const [name, value] of Object.entries(attributes)) {
    const before = element.getAttribute(name);
    // Which row Tab goes to is nothing that code gives. And without this, whatever has the focus right now would lose it.
    const isOurs = value !== undefined || element.matches(":focus");
    const stays = name === "tabindex" && before !== null && isOurs;
    if (stays && value === undefined) {
      element.addEventListener("blur", letGo, { once: true });
    }
    if (before !== (value ?? null) && !stays) {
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
