// The focus: who has it, and who gets it. And the words that somebody has marked.

/** The element that has it. In a shadow root, that's the one in there. */
export function focusedIn(root: HTMLElement): Element | null {
  const { activeElement } = root.getRootNode() as Document | ShadowRoot;
  return activeElement ?? document.activeElement;
}
/** Whether somebody types in this element right now, or in a field in it. */
export function hasCursor(root: HTMLElement, element: Element): boolean {
  const focused = focusedIn(root);
  return focused instanceof HTMLInputElement && element.contains(focused);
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
/** An element and everything around it, up to the root of a page. */
export function* outwards(element: Element | null, root: Element): Generator<Element> {
  for (let now = element; now && now !== root; now = now.parentElement) {
    yield now;
  }
}
/** Whether somebody has marked words in an element, or a part of them. */
export function isMarked(element: Element): boolean {
  const home = element.getRootNode() as Document;
  const marked = "getSelection" in home ? home.getSelection() : document.getSelection();
  return marked?.isCollapsed === false && marked.containsNode(element, true);
}
