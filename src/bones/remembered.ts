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

/** The pages that a change has just made. Mostly, they are gone with the next one. */
const fresh = new WeakSet<Box>();
/** Says so about all pages that weren't there before a change, and hands them on. */
export function renewed(pages: readonly Box[], before: readonly Box[]): readonly Box[] {
  const old = new Set(before);
  pages.forEach((page) => old.has(page) || fresh.add(page));
  return pages;
}

/** So many times it's quicker to look through a whole page than to list all that is in it. */
const LOOKS = 8;
/**
 * The same for a list that costs as much as the whole page, when one can also do without. For a page that a change has just made,
 * the first few who ask get none, and look through it themselves. All others stay, so they get theirs at once. That way, a change
 * costs its own page, and never the board.
 */
export function afterFew<T extends object>(work: (top: Box) => T): (top: Box) => T | undefined {
  const known = remembered((top): { left: number; list?: T } => ({
    left: fresh.has(top) ? LOOKS : 0,
  }));
  return (top) => {
    const own = known(top);
    if (own.left === 0) {
      own.list ??= work(top);
      return own.list;
    }
    own.left -= 1;
    return undefined;
  };
}

/** Lets go of all of that for a page. */
export const forget = (top: Box): void => lists.forEach((known) => known.delete(top));
