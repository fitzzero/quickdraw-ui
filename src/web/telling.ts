// What a sketch tells whoever can't see it stands in its box as HTML: a table, or the same things as buttons. A press on one of
// those is a press on the thing, and the focus goes along with the keys. So a screen reader says at which of them somebody is.
import type { Heard } from "#engine/sketch";
import { tableHtml, TOLD } from "#twin/html";
import { focusFirst } from "#web/focus";

/** Hears whether something was for a sketch. */
export type Hear = (heard: Heard) => boolean;
/** The number of the thing that a button in those words stands for. */
function numberAt(target: EventTarget | null): number | undefined {
  const thing = target instanceof Element ? target.closest<HTMLElement>("[data-told]") : null;
  return thing ? Number(thing.dataset["told"]) : undefined;
}
const NOTHING = -1;
export function listenToWords(box: HTMLElement, hear: Hear): void {
  const tell = (nth: number | undefined, isPress: boolean): void => {
    if (nth !== undefined) {
      hear({ does: "told", nth, isPress });
    }
  };
  box.addEventListener("click", ({ target }) => tell(numberAt(target), true));
  box.addEventListener("focusin", ({ target }) => tell(numberAt(target), false));
  box.addEventListener("focusout", ({ target, relatedTarget }) => {
    const isAway = !(relatedTarget instanceof Node && box.contains(relatedTarget));
    if (isAway && numberAt(target) !== undefined) {
      tell(NOTHING, false);
    }
  });
}
/** What stands for the thing with this number in those words. */
export const thingIn = (box: Element, nth: number | undefined): Element | null =>
  nth === undefined ? null : box.querySelector(`[data-told="${nth}"]`);
/** The keys have brought somebody to the thing with this number, or to none. Whoever has the focus in here goes along. */
export function goTo(box: HTMLElement, nth: number | undefined): void {
  const next = nth === undefined ? box : thingIn(box, nth);
  if (next && !next.matches(":focus") && box.matches(":focus-within")) {
    focusFirst([next]);
  }
}

/** Brings those words in a box in line with this, or takes them away. */
export function tellIn(box: Element, table: string | undefined): void {
  const known = box.querySelector(`.${TOLD["class"]}`);
  if (table === undefined) {
    known?.remove();
  } else if (!known) {
    insideOf(box).insertAdjacentHTML("beforeend", tableHtml(table));
    const [now] = [box.querySelector(`.${TOLD["class"]}`)];
    if (now) {
      written.set(now, table);
    }
  } else if (written.get(known) !== table) {
    follow(known, table);
    written.set(known, table);
  }
}
/** Where a box shares the rest, what it shows stands one step further in. */
export const insideOf = (box: Element): Element => box.querySelector(":scope>.in") ?? box;
/** What a browser gives back isn't what somebody wrote. */
export const written = new WeakMap<Element, string>();
/** Whoever has the focus in there keeps it: the thing with the same number is still there, with other words. */
function follow(told: Element, table: string): void {
  const focused = told.querySelector(":focus");
  const nth = numberAt(focused);
  told.innerHTML = table;
  const next = thingIn(told, nth);
  if (next) {
    focusFirst([next]);
  }
}
