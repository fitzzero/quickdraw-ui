// Rows that can be pressed. A whole list is one stop for the Tab key, and from there the arrows go on. Or
// a keyboard would have to walk through every row to get past them. A long list doesn't have all of its
// rows, so here a row is found by its number.
import { handsOf, type Part, type Spot } from "#engine/given";
import { type List, MOST } from "#engine/list";
import { type Cell, isLifted } from "#engine/page";
import { colsIn, gridOf } from "#engine/wraps";
import { isInput, isUsed } from "#bones/tree";
import { type Attributes, saidOf } from "#twin/html";
import { lying } from "#web/angles";
import { focusFirst, isGone } from "#web/focus";
import { Scroller } from "#web/scroller";
import type { Twin } from "#web/twin";

/** Whether this is the element around a row. */
export const isRow = (element: Element): boolean => element.className === "r";
/** Whether `target` is a tab button inside a tablist. */
export const isTab = (target: EventTarget | null): target is HTMLElement =>
  target instanceof HTMLElement && target.getAttribute("role") === "tab";
const ROW_PRESS = "[data-press],button:enabled,a[href]";
/** Whether `target` is a pressable row element that arrow keys step from. */
export const isRowStop = (target: EventTarget | null): target is HTMLElement =>
  target instanceof HTMLElement &&
  (target.matches("[data-press]") ||
    (target.parentElement?.className === "r" && target.matches(ROW_PRESS)));
export const isKeyStop = (target: EventTarget | null): target is HTMLElement =>
  isTab(target) || isRowStop(target);
/** Which row number a server-rendered or previous `.r` element holds. */
export const nthOf = (outside: Element, fallback: number): number =>
  Number(
    outside.getAttribute("aria-posinset") ?? outside.getAttribute("data-nth") ?? fallback + 1,
  ) - 1;
/** Updates column counts and positions for all connected long wrapped lists. */
export function fitLists(
  twin: Twin,
  longs: ReadonlyMap<List, Spot>,
  outsideOf: (row: Part) => HTMLElement | undefined,
): void {
  for (const [list, { part, at }] of longs) {
    const cell = part.list.cells[at];
    const box = twin.elementAt(part, at);
    if (cell?.box.wraps && box.isConnected) {
      makeRoom(box, cell, list, outsideOf, twin.zoom);
    }
  }
}
/** The list that a row stands in, if it's a row. */
const listOf = (row: Element): Element | null =>
  row.parentElement?.className === "r" ? row.parentElement.parentElement : null;

/** The row that Tab goes to. */
const stopIn = (list: Element): HTMLElement | null =>
  list.querySelector(':scope>.r>[data-press][tabindex="0"]');

/** Makes sure that Tab goes to one of the rows: to the one from before, or else to the first that one sees. */
export function setStop(list: Element, seen: readonly Element[]): void {
  if (list.getAttribute("role") === "listbox") {
    return;
  }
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
    const canMove =
      !cells[at]?.isOptions && (!cells[at]?.table || twin.fields.tables?.isCut(part, at));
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
    if (
      isSeen &&
      (canUse(part, cell) ||
        (!cell.isListOption && twin.rowsAt(part, at).some((row) => hasStop(twin, row))))
    ) {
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
    : disabled === undefined && (!isInput(box.kind) || !holds);
}
/** Tab comes back to the row that had the focus last. */
export function stopAt(row: HTMLElement): void {
  const list = listOf(row);
  if (list && row.tabIndex !== 0) {
    stopIn(list)?.setAttribute("tabindex", "-1");
    row.tabIndex = 0;
  }
}

const tabTargetIndex = (count: number, at: number, key: string, on: string): number =>
  key === "Home"
    ? 0
    : key === "End"
      ? count - 1
      : at < 0
        ? 0
        : (at + (key === on ? 1 : count - 1)) % count;

function tablistScrollerOf(tab: Element): HTMLElement | undefined {
  const list = tab.parentElement;
  const view = list?.parentElement;
  return list?.getAttribute("role") === "tablist" &&
    view instanceof HTMLElement &&
    view.matches(".v,.w")
    ? view
    : undefined;
}
function showTabInList(twin: Twin, tab: Element): void {
  const view = tablistScrollerOf(tab);
  if (view) {
    new Scroller(twin, view).show(tab);
  }
}
function nextTabOf(tab: HTMLElement, key: string): HTMLElement | null | undefined {
  const list = tab.parentElement;
  if (list?.getAttribute("role") !== "tablist") {
    return null;
  }
  const [back, on] =
    list.getAttribute("aria-orientation") === "vertical"
      ? ["ArrowUp", "ArrowDown"]
      : ["ArrowLeft", "ArrowRight"];
  if (key !== back && key !== on && key !== "Home" && key !== "End") {
    return null;
  }
  const tabs = [...list.querySelectorAll<HTMLElement>(":scope>[role=tab]:enabled:not([hidden])")];
  return tabs[tabTargetIndex(tabs.length, tabs.indexOf(tab), key, on)];
}

/** Steps among the tabs of a tablist with the arrow keys, Home and End, and shows the chosen one at once. */
export function goFromTab(
  twin: Twin,
  tab: HTMLElement,
  key: string,
  activate: (next: HTMLElement) => void,
  atRest: <T>(then: () => T) => T = (then) => lying(twin, then),
): boolean {
  const next = nextTabOf(tab, key);
  if (next === null) {
    return false;
  }
  if (next && next !== tab) {
    focusFirst([next], true);
    activate(next);
  }
  if (next) {
    atRest(() => showTabInList(twin, next));
  }
  return true;
}
/** Handles keyboard stepping and activation on a tab or a pressable row stop. */
export function keyOnStop(
  twin: Twin,
  element: HTMLElement,
  { key, repeat }: Pick<KeyboardEvent, "key" | "repeat">,
  atRest: <T>(then: () => T) => T,
  activateTab: (next: HTMLElement) => void,
): boolean {
  if (element.getAttribute("role") === "tab") {
    return goFromTab(twin, element, key, activateTab, atRest);
  }
  if (key !== "Enter" && key !== " ") {
    return atRest(() => goFrom(twin, element, key));
  }
  if (!element.matches("[data-press]")) {
    return false;
  }
  if (!repeat) {
    element.click();
  }
  return true;
}
/** Brings selected tabs that one can see into sight in their own scrolling tablist. */
export function showTabs(twin: Twin, shown?: Set<Element>, came?: ReadonlySet<Element>): boolean {
  for (const cover of came ?? []) {
    cover.querySelectorAll('[role=tab][aria-selected="true"]').forEach((tab) => shown?.add(tab));
  }
  if (shown && shown.size === 0) {
    return true;
  }
  const tabs = shown ?? twin.root.querySelectorAll('[role=tab][aria-selected="true"]');
  const pending: (readonly [HTMLElement, Element])[] = [];
  for (const tab of tabs) {
    const view =
      !isGone(tab) && tab.getAttribute("aria-selected") === "true"
        ? tablistScrollerOf(tab)
        : undefined;
    if (view) {
      if (twin.root.clientWidth === 0) {
        return false;
      }
      pending.push([view, tab]);
    }
  }
  if (pending.length > 0) {
    lying(twin, () => {
      for (const [view, tab] of pending) {
        new Scroller(twin, view).show(tab);
      }
    });
  }
  shown?.clear();
  return true;
}

/** Goes from one row to another, also to one that isn't there yet. Says whether the key is one for that. */
export function goFrom(twin: Twin, row: HTMLElement, key: string): boolean {
  const listEl = listOf(row);
  const [here, home] = [twin.boxAt(row), twin.boxAt(listEl)];
  const list = home && twin.listAt(home.part, home.at);
  if (!here || !home || !list) {
    return false;
  }
  const { number } = here.part;
  const homeCell = home.part.list.cells[home.at];
  if (stepWrappedLine(twin, listEl, row, { homeCell, home, list, number, key })) {
    return true;
  }
  const [back, on] = homeCell?.along === 0 ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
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
    if (next?.matches(ROW_PRESS)) {
      focusRow(next);
      break;
    }
  }
  // Now somebody sees others, and those from the way there can go.
  twin.reach();
  return true;
}
function focusRow(next: HTMLElement): void {
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function stepWrappedLine(
  twin: Twin,
  listEl: Element | null,
  row: HTMLElement,
  {
    homeCell,
    home,
    list,
    number,
    key,
  }: {
    readonly homeCell: Cell | undefined;
    readonly home: Spot;
    readonly list: List;
    readonly number: number;
    readonly key: string;
  },
): boolean {
  if (!homeCell?.wraps || (key !== "ArrowDown" && key !== "ArrowUp")) {
    return false;
  }
  const step = key === "ArrowDown" ? 1 : -1;
  if (list.isLong) {
    stepWrappedLong(twin, home, list, number, step);
  } else if (listEl) {
    stepWrappedDom(listEl, row, step);
  }
  twin.reach();
  return true;
}
function stepWrappedLong(twin: Twin, home: Spot, list: List, number: number, step: 1 | -1): void {
  const cols = list.across;
  const col = number % cols;
  let left = MOST;
  for (
    let line = Math.floor(number / cols) + step;
    left > 0 && line >= 0 && line * cols < list.count;
    line += step
  ) {
    const start = line * cols;
    const order = Array.from({ length: Math.min(cols, list.count - start) }, (_, c) => c).sort(
      (a, b) => Math.abs(a - col) - Math.abs(b - col),
    );
    for (const c of order) {
      if (left <= 0) {
        return;
      }
      left -= Number(!list.there.has(start + c));
      const next = twin.rowTo(home, start + c);
      if (next?.matches(ROW_PRESS)) {
        focusRow(next);
        return;
      }
    }
  }
}
function stepWrappedDom(listEl: Element, row: HTMLElement, step: 1 | -1): void {
  const lines: { element: HTMLElement; mid: number }[][] = [];
  let [prevRight, bottom] = [-1e9, -1e9];
  for (const element of listEl.querySelectorAll<HTMLElement>(":scope>.r>*")) {
    const r = element.getBoundingClientRect();
    if (r.width <= 0 && r.height <= 0) {
      continue;
    }
    if (lines.length === 0 || r.left < prevRight - 1 || r.top >= bottom - 1) {
      lines.push([]);
      bottom = r.bottom;
    } else {
      bottom = Math.max(bottom, r.bottom);
    }
    lines.at(-1)?.push({ element, mid: (r.left + r.right) / 2 });
    prevRight = r.right;
  }
  const at = lines.findIndex((line) => line.some((one) => one.element === row));
  const here = lines[at]?.find((one) => one.element === row);
  if (!here) {
    return;
  }
  for (let k = at + step; k >= 0 && k < lines.length; k += step) {
    const [best] = (lines[k] ?? [])
      .filter(({ element }) => element.matches(ROW_PRESS))
      .sort((a, b) => Math.abs(a.mid - here.mid) - Math.abs(b.mid - here.mid));
    if (best) {
      focusRow(best.element);
      return;
    }
  }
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
const placedRows = new WeakMap<Part, string>();
const pixels = (room: number): string => (room > 0 ? `${room}px` : "");
/** What isn't there of a list is room. A screen reader has nothing to skip then, and a scroll bar is right. */
export function makeRoom(
  box: HTMLElement,
  cell: Cell,
  list: List,
  outsideOf: (row: Part) => HTMLElement | undefined,
  zoom = 1,
): void {
  if (cell.box.wraps) {
    makeWrappedRoom(box, cell, list, outsideOf, zoom);
    return;
  }
  const { rows, count, pitch } = list;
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
function makeWrappedRoom(
  box: HTMLElement,
  cell: Cell,
  list: List,
  outsideOf: (row: Part) => HTMLElement | undefined,
  zoom: number,
): void {
  if (!list.isLong) {
    clearWrappedRoom(box, list, outsideOf);
    return;
  }
  box.dataset["cols"] ||= "1";
  const grid = gridOf(cell);
  const [wide, isRest, { gap }] = [grid?.wide ?? 0, grid?.isRest === true, cell.look];
  const { rows, count, pitch } = list;
  const cols = colsIn(box.getBoundingClientRect().width / (zoom || 1), wide, gap, count);
  list.fit(cols);
  box.dataset["cols"] = String(cols);
  box.style.paddingBottom = "";
  box.style.height = pixels(Math.ceil(count / cols) * pitch - gap);
  const itemWidth = isRest ? `calc((100% - ${(cols - 1) * gap}px)/${cols})` : `min(100%,${wide}px)`;
  for (const row of rows) {
    const outside = outsideOf(row);
    if (!outside) {
      continue;
    }
    rooms.delete(row);
    const col = row.number % cols;
    const left =
      col === 0
        ? "0px"
        : isRest
          ? `calc(${col}*(100% + ${gap}px)/${cols})`
          : `calc(${col}*(min(100%,${wide}px) + ${gap}px))`;
    const css = `top:${Math.floor(row.number / cols) * pitch}px;left:${left};width:${itemWidth}`;
    if (placedRows.get(row) !== css) {
      placedRows.set(row, css);
      outside.style.cssText = css;
    }
  }
}
function clearWrappedRoom(
  box: HTMLElement,
  list: List,
  outsideOf: (row: Part) => HTMLElement | undefined,
): void {
  list.fit(1);
  if (box.hasAttribute("data-cols")) {
    box.removeAttribute("data-cols");
    box.removeAttribute("style");
    for (const row of list.rows) {
      outsideOf(row)?.removeAttribute("style");
      placedRows.delete(row);
      rooms.delete(row);
    }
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
    const stays =
      name === "tabindex" && before !== null && isOurs && element.getAttribute("role") !== "tab";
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
