// What a hand does with a link. Only what a browser takes for "open it here" is ours, and only for a page of this app.
import type { Way } from "#web/pages/address";
import type { On } from "#web/pages/around";
import type { Entry } from "#web/pages/code";

export type Find = (address: Pick<URL, "pathname" | "search">) => Way<Entry> | undefined;

/** The link that a hand is on. */
const linkAt = (target: EventTarget | null): HTMLAnchorElement | null =>
  target instanceof Element ? target.closest("a") : null;
/** What stands there, if that's a page of this app. */
const wayTo = (link: HTMLAnchorElement | null, find: Find): Way<Entry> | undefined =>
  link && link.origin === location.origin && !link.matches("[download],[target]")
    ? find(link)
    : undefined;

const withoutHash = (href: string): string => href.replace(/#.*/, "");
/** With only another #, a browser stays on the page by itself. */
function isPlain(event: MouseEvent, { href }: HTMLAnchorElement): boolean {
  const { button, ctrlKey, metaKey, shiftKey, altKey, defaultPrevented } = event;
  const isOther = button !== 0 || ctrlKey || metaKey || shiftKey || altKey || defaultPrevented;
  return !isOther && !(href.includes("#") && withoutHash(href) === withoutHash(location.href));
}
/**
 * As after a load, the main part of the page begins at its start. A list that has the same rows as before would stay where it is. What
 * is around the link stays as well, such as a long menu. In a list that opens at its end, 0 is there.
 */
function toStart(root: HTMLElement, link: Element): void {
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
  go: (href: string) => void,
  leave: () => void,
): void =>
  on(root, "click", (event) => {
    const link = linkAt(event.target);
    if (link && wayTo(link, find) && isPlain(event as MouseEvent, link)) {
      const isHere = link.pathname === location.pathname;
      event.preventDefault();
      go(link.href);
      if (isHere) {
        toStart(root, link);
      }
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
