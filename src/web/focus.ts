// The focus: who has it, and who gets it.

/** The element that has it. In a shadow root, that's the one in there. */
export function focusedIn(root: HTMLElement): Element | null {
  const { activeElement } = root.getRootNode() as Document | ShadowRoot;
  return activeElement ?? document.activeElement;
}
/** Gives it to the first of these that takes it, and says whether one did. */
export function focusFirst(elements: Iterable<Element>): boolean {
  for (const element of elements) {
    if (element instanceof HTMLElement) {
      element.focus({ preventScroll: true });
      if (element.matches(":focus")) {
        return true;
      }
    }
  }
  return false;
}
/** An element and everything around it, up to the root of a page. */
export function* outwards(element: Element | null, root: Element): Generator<Element> {
  for (let now = element; now && now !== root; now = now.parentElement) {
    yield now;
  }
}
