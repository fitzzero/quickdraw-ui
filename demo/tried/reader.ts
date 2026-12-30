// Somebody who scrolls a page and reads something there. Whatever changes elsewhere, that has to stay where it is.
import type { Dice } from "#board/robot";

/** What somebody sees right now, and how far that is from the edge of what they scroll. */
interface Seen {
  readonly element: Element;
  readonly from: number;
}
/** A box that somebody has scrolled, down or to the side. */
export interface Scrolled {
  readonly view: Element;
  readonly isAcross: boolean;
  readonly seen: readonly Seen[];
}
const fromIn = (view: Element, isAcross: boolean, element: Element): readonly [number, number] => {
  const [own, outside] = [element, view].map((one) => one.getBoundingClientRect()) as [
    DOMRect,
    DOMRect,
  ];
  return isAcross
    ? [own.left - outside.left, own.right - outside.left]
    : [own.top - outside.top, own.bottom - outside.top];
};
const CELLS = "[role=cell],[role=columnheader]";
const longOf = (view: Element, isAcross: boolean): readonly [seen: number, more: number] =>
  isAcross
    ? [view.clientWidth, view.scrollWidth - view.clientWidth]
    : [view.clientHeight, view.scrollHeight - view.clientHeight];
/** Somebody scrolls one of the boxes on this page, and looks at what is there: rows, and what stands in them. */
export function lookInto(page: Element, dice: Dice): Scrolled | undefined {
  const views = [...page.querySelectorAll(".v,.w")]
    .map((view) => ({ view, isAcross: view.matches(".w:has(>[role=table])") }))
    .filter(({ view, isAcross }) => longOf(view, isAcross)[1] > 100);
  const one = views.length > 0 ? dice.pick(views) : undefined;
  if (!one) {
    return undefined;
  }
  const { view, isAcross } = one;
  const [long, more] = longOf(view, isAcross);
  const way = isAcross ? "scrollLeft" : "scrollTop";
  // One that opens at its end counts from there, and what is above that is below zero.
  const isHanging = getComputedStyle(view).flexDirection.endsWith("reverse");
  view[way] = (isHanging ? -1 : 1) * dice.from(40, more - 40);
  view.dispatchEvent(new Event("scroll"));
  // What stands in something else that scrolls goes by that.
  const inside = (home: Element): readonly Element[] =>
    [...home.querySelectorAll("*")].filter(
      (element) =>
        element.getClientRects().length > 0 && element.closest(isAcross ? ".w" : ".v") === view,
    );
  // To the side, the row with the most columns counts. Others can have something else there, or nothing.
  const cellsOf = (row: Element): number => row.querySelectorAll(CELLS).length;
  const [row] = [...view.querySelectorAll("[role=row]")].sort((a, b) => cellsOf(b) - cellsOf(a));
  const seen = inside(isAcross && row ? row : view)
    .map((element) => ({ element, all: fromIn(view, isAcross, element) }))
    .filter(({ all: [from, to] }) => to > 0 && from < long)
    .map(({ element, all: [from] }): Seen => ({ element, from }));
  return { view, isAcross, seen };
}
/** Whether all of what somebody has seen is somewhere else now. */
export function pushed({ view, isAcross, seen }: Scrolled): string | undefined {
  const still = seen.filter(
    ({ element }) => element.isConnected && element.getClientRects().length > 0,
  );
  const by = Math.abs(isAcross ? view.scrollLeft : view.scrollTop);
  // There can be less to scroll by now, and then a browser goes back as far as it has to.
  const isAtEnd = by < 2 || by > longOf(view, isAcross)[1] - 2;
  const nowOf = ({ element }: Seen): number => fromIn(view, isAcross, element)[0];
  const [first] = still;
  return !first || isAtEnd || still.some((one) => Math.abs(nowOf(one) - one.from) < 1.5)
    ? undefined
    : `"${first.element.textContent}" was at ${first.from.toFixed(1)}, and is at ${nowOf(first).toFixed(1)}`;
}
