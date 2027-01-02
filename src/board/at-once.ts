// What somebody has selected at once, by names: pages and sentences, or boxes of one page. A sentence is called by its
// number, with a mark before it that no page can have.
import { around, entryAt, isIn } from "#bones/address";
import { repeatedOn } from "#bones/shown-as";
import type { Tree } from "#bones/tree";
import { isOnTop, seeing, type States } from "#board/states";

// Which of them one sees at once is a matter of the states that somebody looks at.
export {
  choose,
  followed,
  nearestSeen,
  NO_STATES,
  seeing,
  type States,
  tidied,
  type Turned,
} from "#board/states";

const MARK = '"';
export const wordsCalled = (id: string): string => MARK + id;
export const isWords = (name: string): boolean => name.startsWith(MARK);
/** The number of a sentence that is called this. */
export const idIn = (name: string): string => name.slice(MARK.length);

/** What lies on the board itself goes together, and so do the boxes of one page. */
const sortOf = (name: string): string =>
  isWords(name) || !name.includes(".") ? "" : name.slice(0, name.indexOf("."));
/** Whether it's a page or a sentence, and not a box in a page. */
export const isOnBoard = (name: string): boolean => sortOf(name) === "";
const isWithin = (name: string, outer: string): boolean =>
  !isWords(name) && !isWords(outer) && isIn(name, outer);

/**
 * Those of them that one can have selected at once. Of two sorts it's the one that most of them are. And a box that lies
 * in another one of them doesn't count twice.
 */
export function together(names: readonly string[]): readonly string[] {
  const sorts = new Map<string, number>();
  for (const name of new Set(names)) {
    sorts.set(sortOf(name), (sorts.get(sortOf(name)) ?? 0) + 1);
  }
  // The first one stays that when there are as many of another one.
  const [most] = [...sorts].sort(([, one], [, two]) => two - one);
  const all = [...new Set(names)].filter((name) => sortOf(name) === most?.[0]);
  return all.filter((name) => !all.some((one) => one !== name && isWithin(name, one)));
}
/** Some more of them. With another sort it begins anew, and so it does with a box around those that are there. */
export function joined(names: readonly string[], more: readonly string[]): readonly string[] {
  const goes = (one: string): boolean =>
    more.every((name) => {
      const isApart = !isWithin(one, name) && !isWithin(name, one);
      return one !== name && sortOf(one) === sortOf(name) && isApart;
    });
  return [...names.filter(goes), ...more];
}
/** One more of them, or one less. */
export const toggled = (names: readonly string[], name: string): readonly string[] =>
  names.includes(name) ? names.filter((one) => one !== name) : joined(names, [name]);

/** What is selected: the address of one box, the number of one sentence, or the names of several. */
export interface Held {
  readonly picked: string | undefined;
  readonly noted: string | undefined;
  /** None, or at least two. */
  readonly several: readonly string[];
}
export function heldOf(names: readonly string[]): Held {
  const [one, ...more] = names;
  if (one === undefined || more.length > 0) {
    return { picked: undefined, noted: undefined, several: names };
  }
  return {
    ...{ picked: isWords(one) ? undefined : one, noted: isWords(one) ? idIn(one) : undefined },
    several: [],
  };
}

/** The box at this address, as long as one sees that part in it. */
export function showing(tree: Tree, path = "", part = ""): readonly string[] {
  const use = entryAt(tree, path);
  return use && repeatedOn(tree, use.box).some((one) => one.path === part) ? [path] : [];
}
/** What it takes to see several boxes at once, and which of them one sees then. */
export interface Seen {
  readonly states: States;
  /** What lies on top of the page and is shown for them. */
  readonly over: string | undefined;
  readonly names: readonly string[];
}
/** The nearest box around this one that lies on top, or the box itself. */
export function topOf(tree: Tree, path: string): string | undefined {
  let top = path;
  while (top && !isOnTop(tree, top)) {
    top = around(top);
  }
  return top || undefined;
}
/**
 * Two boxes can belong to different states of the same one, or lie on top of a page in turns. Then one sees the first of
 * them, and the other one isn't selected any more: nobody shall change what they can't see.
 */
export function seenAtOnce(tree: Tree, states: States, names: readonly string[]): Seen {
  let seen: Seen = { states, over: undefined, names: [] };
  for (const name of names) {
    const top = isWords(name) ? undefined : topOf(tree, name);
    const next = isWords(name) ? seen.states : seeing(tree, seen.states, name);
    const isStill =
      next === seen.states || seen.names.every((one) => seeing(tree, next, one) === next);
    const { over = top } = seen;
    const isSame = top === undefined || over === undefined || isIn(top, over) || isIn(over, top);
    if (isStill && isSame) {
      const deepest = top !== undefined && (over === undefined || isIn(top, over)) ? top : over;
      seen = { states: next, over: deepest, names: [...seen.names, name] };
    }
  }
  return seen;
}
