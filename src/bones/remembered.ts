// What is worked out once for a page and all that is in it, such as where each of its boxes is. That takes many times the memory of
// the page itself. So whoever keeps old drawings lets go of it, and whoever still wants to know it works it out again.
import type { Box } from "#bones/tree";

const lists: WeakMap<Box, unknown>[] = [];

/** The same work, but only once for each page. No page ever changes: after a change, it's another one. */
export function remembered<T extends object>(work: (top: Box) => T): (top: Box) => T {
  const known = new WeakMap<Box, T>();
  lists.push(known);
  return (top) => {
    const before = known.get(top);
    if (before) {
      return before;
    }
    const made = work(top);
    known.set(top, made);
    return made;
  };
}

/** Lets go of all of that for a page. */
export const forget = (top: Box): void => lists.forEach((known) => known.delete(top));
