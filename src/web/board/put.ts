/** Leaves alone what is there already: an element that is taken out and put back loses the focus. */
export function put(parent: HTMLElement, children: readonly HTMLElement[]): void {
  for (const old of [...parent.children]) {
    if (!children.some((child) => child === old)) {
      old.remove();
    }
  }
  for (const [k, child] of children.entries()) {
    if (parent.children[k] !== child) {
      parent.insertBefore(child, parent.children[k] ?? null);
    }
  }
}
/** Writes only what is different, or the browser lays all of it out once more. */
export function tell(element: HTMLElement, words: string): void {
  if (element.textContent !== words) {
    element.textContent = words;
  }
}
