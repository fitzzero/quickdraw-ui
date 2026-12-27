// The focus: who has it, who gets it, and who keeps it on the way elsewhere. And the words that somebody has marked.

/** What somebody types into, one line or many. */
export type FieldElement = HTMLInputElement | HTMLTextAreaElement;
export const isField = (element: unknown): element is FieldElement =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
/** The element that has it. In a shadow root, that's the one in there. */
export function focusedIn(root: HTMLElement): Element | null {
  const { activeElement } = root.getRootNode() as Document | ShadowRoot;
  return activeElement ?? document.activeElement;
}
/** Whether somebody types in this element right now, or in a field in it. */
export function hasCursor(root: HTMLElement, element: Element): boolean {
  const focused = focusedIn(root);
  return isField(focused) && element.contains(focused);
}
/** Gives it to the first of these that takes it. */
export function focusFirst(elements: Iterable<Element>): void {
  for (const element of elements) {
    if (element instanceof HTMLElement) {
      element.focus({ preventScroll: true });
      if (element.matches(":focus")) {
        return;
      }
    }
  }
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
/** Whether somebody has marked words in an element, or a part of them. */
export function isMarked(element: Element): boolean {
  const home = element.getRootNode() as Document;
  const marked = "getSelection" in home ? home.getSelection() : document.getSelection();
  return marked?.isCollapsed === false && marked.containsNode(element, true);
}
/** Whether a browser shows something in an element, or around it, that it always draws itself: the focus, or marked words. */
export const hasMarks = (element: Element): boolean =>
  element.matches(":focus-within") || isMarked(element);
/** Puts an element before another one, or at the end. Newer browsers can do that without taking the focus away. */
export function moveBefore(home: Element, element: Element, next: Element | null): void {
  if ("moveBefore" in home && element.isConnected && home.isConnected) {
    (home.moveBefore as (element: Element, next: Element | null) => void)(element, next);
  } else {
    home.insertBefore(element, next);
  }
}
