// The focus: who has it, who gets it, and who keeps it on the way elsewhere. And the words that somebody has marked.
import { CHOSEN, TYPED } from "#twin/picked";

export { earlyOn, strange, takeEarly, unheard } from "#web/early";

/** Whether an element is a native radio button or checkbox inside a `<label>`. */
export const isCheck = (element: unknown): element is HTMLInputElement =>
  element instanceof HTMLInputElement && (element.type === "checkbox" || element.type === "radio");
/** Whether somebody pulls a knob there. */
export const isRange = (element: unknown): element is HTMLInputElement =>
  element instanceof HTMLInputElement && element.type === "range";
/** What somebody types into, one line or many. */
export type FieldElement = HTMLInputElement | HTMLTextAreaElement;
export const isField = (element: unknown): element is FieldElement =>
  (element instanceof HTMLInputElement && !isCheck(element) && !isRange(element)) ||
  element instanceof HTMLTextAreaElement;
/** Whether somebody types there, and has a cursor in it. For a browser, a color and a field for files are more like buttons. */
export const takesWords = (element: unknown): element is FieldElement =>
  isField(element) && !element.matches(CHOSEN);
/** Whether somebody chooses something out of a list there. For Firefox, a press in an open list is one on what stands in it. */
export const isList = (element: unknown): boolean =>
  element instanceof Element && element.closest("select") !== null;
/** What somebody can press. */
export const PRESSED = "button,a,[data-press]";
/**
 * What somebody uses with a press on this element: the innermost thing that one can press, type in or choose in. On a label, it's what
 * that is for, and a browser itself goes there or presses it.
 */
export function usedAt(element: Element | null | undefined): Element | undefined {
  const one = element?.closest<HTMLElement>("button,a,input,textarea,select,label,[data-press]");
  const isLabel = one instanceof HTMLLabelElement && !one.matches("[data-press]");
  return (isLabel ? one.control : one) ?? undefined;
}
/** Whether a key is for the page. It may only help to put a word together, and Safari says so by a number. */
export const isPlainKey = ({
  isComposing,
  keyCode,
  altKey,
  ctrlKey,
  metaKey,
}: KeyboardEvent): boolean => !isComposing && keyCode !== 229 && !altKey && !ctrlKey && !metaKey;
/** The element that has it. In a shadow root, that's the one in there. */
export function focusedIn(root: HTMLElement): Element | null {
  const { activeElement } = root.getRootNode() as Document | ShadowRoot;
  return activeElement ?? document.activeElement;
}
/** The field on this page that has it. */
export function fieldIn(root: HTMLElement): FieldElement | undefined {
  const focused = focusedIn(root);
  return isField(focused) && root.contains(focused) ? focused : undefined;
}
/** Whether somebody types in this element right now, or in a field in it. */
export const hasCursor = (root: HTMLElement, element: Element): boolean =>
  element.contains(fieldIn(root) ?? null);
/** Nothing on the page has the focus. */
export const isNowhere = (focused: Element | null): boolean =>
  !focused || focused === document.body;
/** Gives it to the first of these that takes it. `hasRing` says whether one sees a ring there. Otherwise, a browser decides. */
export function focusFirst(elements: Iterable<Element>, hasRing?: boolean): void {
  for (const element of elements) {
    if (element instanceof HTMLElement) {
      if (element instanceof HTMLInputElement) {
        // Safari scrolls to a file, a color or a tick all the same when it has yet to lay it out. So it does that first.
        element.getClientRects();
      }
      element.focus({
        preventScroll: true,
        ...(hasRing !== undefined && { focusVisible: hasRing }),
      });
      if (element.matches(":focus")) {
        return;
      }
    }
  }
}
/**
 * Gives it to something that mostly can't have it, such as a title. It only takes it for this: nobody gets there with Tab, or
 * with a press. Without `hasRing`, nobody sees a ring around it. As long as nobody has pressed anything, a browser would draw
 * one for everybody. Says whether it has it now.
 */
export function lend(element: Element, hasRing: boolean): boolean {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  const canHaveIt = element.tabIndex >= 0 || element.hasAttribute("tabindex");
  if (!canHaveIt) {
    element.tabIndex = -1;
  }
  // Not every browser hears `focusVisible`.
  element.style.outline = hasRing ? "" : "none";
  const letGo = (): void => {
    element.style.outline = "";
    // A row that somebody can press by now needs it.
    if (!canHaveIt && !element.matches("[data-press]")) {
      element.removeAttribute("tabindex");
    }
  };
  focusFirst([element], hasRing);
  const hasIt = element.matches(":focus");
  if (hasIt) {
    element.addEventListener("blur", letGo, { once: true });
  } else {
    letGo();
  }
  return hasIt;
}
/**
 * Gives the focus something to wait at, right behind an element that isn't there for a while. From here, Tab goes on as it would
 * from that. A screen reader says the same name, and nobody can press it. It's gone as soon as somebody has gone on.
 */
export function waitBehind(element: Element, says: string): Element {
  const spot = document.createElement("i");
  spot.tabIndex = -1;
  spot.style.cssText = "position:absolute;outline:none";
  spot.setAttribute("role", "note");
  spot.setAttribute("aria-label", says);
  element.after(spot);
  focusFirst([spot], false);
  spot.addEventListener("blur", () => spot.remove(), { once: true });
  return spot;
}
/** Puts the cursor there, or marks all up to `to`. A day has no letters for that, and a browser throws when somebody asks for it. */
export function setCursor(field: FieldElement, from: number | null, to = from): void {
  if (field.selectionEnd !== null) {
    field.setSelectionRange(from, to);
  }
}
/** Marks all that stands in a field, so the first letter replaces it. In one with many lines, somebody goes on at the end. */
export function markAll(field: FieldElement): void {
  const { length } = field.value;
  setCursor(field, field instanceof HTMLInputElement ? 0 : length, length);
}
/**
 * An element and everything around it, up to the root of a page, or from outside of that up to the document. That one is
 * never in here: a browser only names it when nothing has the focus.
 */
export function* outwards(element: Element | null, root: Element): Generator<Element> {
  const ends: readonly Element[] = [root, document.body, document.documentElement];
  for (let now = element; now && !ends.includes(now); now = now.parentElement) {
    yield now;
  }
}
/** Finds what isn't there right now. The last one is a box that code gives a place, and right now it has none. */
export const GONE = "[hidden],dialog:not([open]),[data-away]";
/** Whether an element isn't on the page any more, or hidden there. */
export const isGone = (element: Element): boolean =>
  !element.isConnected || element.closest(GONE) !== null;
/**
 * Whether nobody can use it right now: it's gone, or a button that is off. A browser takes the focus away from both. Firefox does the same
 * with a day or a time, a moment after it has gone off. In all others, somebody goes on typing right there once it's on again.
 */
export const isOut = (element: Element): boolean => isGone(element) || element.matches(offHere());
let off: string | undefined;
const offHere = (): string =>
  (off ??= `:disabled${CSS.supports("-moz-appearance", "none") ? `,${TYPED}[readonly]` : ""}`);
/** Whether somebody has marked words in an element, or a part of them. */
export function isMarked(element: Element): boolean {
  const home = element.getRootNode() as Document;
  const marked = "getSelection" in home ? home.getSelection() : document.getSelection();
  return marked?.isCollapsed === false && marked.containsNode(element, true);
}
/** Whether a browser shows something in an element, or around it, that it always draws itself: the focus, or marked words. */
export const hasMarks = (element: Element): boolean =>
  element.matches(":focus-within") || isMarked(element);
/**
 * Puts an element before another one, or at the end. Newer browsers can do that without taking the focus away. But Chrome
 * then scrolls to where the focus is now, and nobody has asked for that. So everything around it goes back at once.
 */
export function moveBefore(home: Element, element: Element, next: Element | null): void {
  if ("moveBefore" in home && element.isConnected && home.isConnected) {
    const isIn = element.matches(":focus-within");
    const goBack = isIn ? keepScrolled(element.querySelector(":focus") ?? element) : undefined;
    (home.moveBefore as (element: Element, next: Element | null) => void)(element, next);
    goBack?.();
  } else {
    home.insertBefore(element, next);
  }
}
/** Says how to get back to where everything around this is scrolled right now, up to the whole window. */
function keepScrolled(element: Element): () => void {
  const all: (readonly [one: Element, left: number, top: number])[] = [];
  for (let one: Element | null = element; one; one = aroundOf(one)) {
    all.push([one, one.scrollLeft, one.scrollTop]);
  }
  return () => {
    for (const [one, left, top] of all) {
      if (one.scrollLeft !== left || one.scrollTop !== top) {
        one.scrollTo({ left, top, behavior: "instant" });
      }
    }
  };
}
/** What is around an element. The page can stand in a shadow root. */
function aroundOf(one: Element): Element | null {
  const root = one.parentElement ? undefined : one.getRootNode();
  return root instanceof ShadowRoot ? root.host : one.parentElement;
}
