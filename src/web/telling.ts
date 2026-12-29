// What a sketch tells whoever can't see it stands in its box as HTML: a table, or the same things as buttons. A press on one of
// those is a press on the thing, and the focus goes along with the keys. So a screen reader says at which of them somebody is.
import type { Heard } from "#engine/sketch";
import { tableHtml, TOLD } from "#twin/html";
import { focusFirst } from "#web/focus";
import { mend } from "#web/mend";

/** Hears whether something was for a sketch. */
export type Hear = (heard: Heard) => boolean;
/** The name of the thing that a button in those words stands for. */
const nameAt = (target: EventTarget | null): string | undefined =>
  target instanceof Element
    ? target.closest<HTMLElement>("[data-told]")?.dataset["told"]
    : undefined;
/** While these words change, a browser can say that the focus has gone, and come again. Nobody has done that. */
let isMending = false;
export function listenToWords(box: HTMLElement, hear: Hear, signal: AbortSignal): void {
  const tell = (target: EventTarget | null, isPress: boolean): void => {
    const name = nameAt(target);
    if (name !== undefined && !isMending) {
      hear({ does: "told", name, isPress });
    }
  };
  const leave = ({ target, relatedTarget }: FocusEvent): void => {
    const isAway = !(relatedTarget instanceof Node && box.contains(relatedTarget));
    if (isAway && nameAt(target) !== undefined && !isMending) {
      hear({ does: "told", name: undefined, isPress: false });
    }
  };
  box.addEventListener("click", ({ target }) => tell(target, true), { signal });
  box.addEventListener("focusin", ({ target }) => tell(target, false), { signal });
  box.addEventListener("focusout", leave, { signal });
}
/** What stands for the thing with this name in those words. */
export const thingIn = (box: Element, name: string | undefined): Element | undefined =>
  name === undefined
    ? undefined
    : [...box.querySelectorAll("[data-told]")].find((one) => nameAt(one) === name);
/** The keys have brought somebody to the thing with this name, or to none. Whoever has the focus in here goes along. */
export function goTo(box: HTMLElement, name: string | undefined): void {
  const next = name === undefined ? box : thingIn(box, name);
  if (next && !next.matches(":focus") && box.matches(":focus-within")) {
    focusFirst([next]);
  }
}

/**
 * Brings those words in a box in line with this, or takes them away. `toldNow` says at which thing somebody is by now. When theirs is
 * gone, that's none, and the focus waits at all of it.
 */
export function tellIn(
  box: Element,
  table: string | undefined,
  toldNow: () => string | undefined,
): void {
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
    const isIn = known.matches(":focus-within");
    isMending = true;
    mend(known, table);
    written.set(known, table);
    const now = isIn ? (thingIn(known, toldNow()) ?? box) : undefined;
    if (now && !now.matches(":focus")) {
      focusFirst([now]);
    }
    isMending = false;
  }
}
/** Where a box shares the rest, what it shows stands one step further in. */
export const insideOf = (box: Element): Element => box.querySelector(":scope>.in") ?? box;
/** What a browser gives back isn't what somebody wrote. */
export const written = new WeakMap<Element, string>();
