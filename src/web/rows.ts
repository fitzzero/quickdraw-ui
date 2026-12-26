// Rows that can be pressed. A whole list is one stop for the Tab key, and from there the arrows go on. Or
// a keyboard would have to walk through every row to get past them.

const rowsIn = (list: Element): readonly HTMLElement[] => [
  ...list.querySelectorAll<HTMLElement>(":scope>.r>[data-press]"),
];
/** The list that a row stands in, if it's a row. */
const listOf = (row: Element): Element | null =>
  row.parentElement?.className === "r" ? row.parentElement.parentElement : null;

/**
 * Makes sure that Tab goes to one of the rows. What scrolls needs a stop of its own only when nothing
 * in it has one, or a keyboard could never move it.
 */
export function setStop(list: Element): void {
  const rows = rowsIn(list);
  const stop = rows.find(({ tabIndex }) => tabIndex === 0) ?? rows[0];
  if (stop) {
    stop.tabIndex = 0;
  }
  const view = list.closest(".v");
  view?.setAttribute("tabindex", view.querySelector("button,a,input,[data-press]") ? "-1" : "0");
}
/** Tab comes back to the row that had the focus last. */
export function stopAt(row: HTMLElement): void {
  const list = listOf(row);
  if (list && row.tabIndex !== 0) {
    const before = rowsIn(list).find(({ tabIndex }) => tabIndex === 0);
    before?.setAttribute("tabindex", "-1");
    row.tabIndex = 0;
  }
}

/** Goes from one row to another. Says whether the key is one for that. */
export function goFrom(row: HTMLElement, key: string): boolean {
  const list = listOf(row);
  if (!list) {
    return false;
  }
  const rows = rowsIn(list);
  const at = rows.indexOf(row);
  const { display, flexDirection } = getComputedStyle(list);
  const [back, on] =
    display === "flex" && flexDirection === "row"
      ? ["ArrowLeft", "ArrowRight"]
      : ["ArrowUp", "ArrowDown"];
  const to = new Map([
    [back, at - 1],
    [on, at + 1],
    ["Home", 0],
    ["End", rows.length - 1],
  ]).get(key);
  if (to === undefined) {
    return false;
  }
  const next = rows[to];
  next?.focus({ preventScroll: true });
  next?.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

/**
 * Who gets the focus when somebody presses this, and its row is gone after that: the same box in the row
 * that takes its place, or in the last one. Without any other row, it's the list.
 */
export function heirOf(element: Element): () => Element | null {
  const row = element.closest(".r");
  const list = row?.parentElement ?? null;
  const at = [...(list?.children ?? [])].findIndex((one) => one === row);
  return () => {
    const next = list?.children[Math.min(at, list.childElementCount - 1)];
    return next?.querySelector(`.${element.className}`) ?? list;
  };
}
