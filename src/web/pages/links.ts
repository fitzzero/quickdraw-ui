// What a hand does with a link. Only what a browser takes for "open it here" is ours, and only for a page of this app.
import type { Way } from "#web/pages/address";
import type { On } from "#web/pages/around";
import type { Entry } from "#web/pages/code";

export type Find = (address: Pick<URL, "pathname" | "search">) => Way<Entry> | undefined;

/** The link that a hand is on. In a text, one can also call a function. That one has no address, and leads nowhere. */
const linkAt = (target: EventTarget | null): HTMLAnchorElement | null =>
  target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
/** What stands there, if that's a page of this app. */
const wayTo = (link: HTMLAnchorElement | null, find: Find): Way<Entry> | undefined =>
  link && link.origin === location.origin && !link.matches("[download],[target]")
    ? find(link)
    : undefined;

/** With only another #, a browser stays on the page by itself. */
function isPlain(event: MouseEvent, { href, pathname, search }: HTMLAnchorElement): boolean {
  const { button, ctrlKey, metaKey, shiftKey, altKey, defaultPrevented } = event;
  const isOther = button !== 0 || ctrlKey || metaKey || shiftKey || altKey || defaultPrevented;
  return (
    !isOther &&
    !(href.includes("#") && pathname === location.pathname && search === location.search)
  );
}
/**
 * As after a load, the main part of the page begins at its start. A list that has the same rows as before would stay where it is. What
 * is around the link stays as well, such as a long menu. In a list that opens at its end, 0 is there.
 */
export function toStart(root: HTMLElement, link: Element | null): void {
  for (const view of root.querySelectorAll("main .v")) {
    if (!view.contains(link)) {
      view.scrollTo(0, 0);
    }
  }
}
/** `go` hears of a press on a page of this app. `leave` hears of all others, before the browser does what it does. */
export const pressesIn = (
  root: HTMLElement,
  on: On,
  find: Find,
  go: (link: HTMLAnchorElement) => void,
  leave: () => void,
): void =>
  on(root, "click", (event) => {
    const link = linkAt(event.target);
    if (link && wayTo(link, find) && isPlain(event as MouseEvent, link)) {
      event.preventDefault();
      go(link);
    } else if (link) {
      leave();
    }
  });
/** `near` hears where the mouse, a finger or the focus is, before somebody presses. */
export const handsIn = (
  root: HTMLElement,
  on: On,
  find: Find,
  near: (way: Way<Entry>) => void,
): void =>
  on(root, "pointerover focusin", ({ target }) => {
    const way = wayTo(linkAt(target), find);
    if (way) {
      near(way);
    }
  });
