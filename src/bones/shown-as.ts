// A box can show a part always in the same state: `same as Sidebar, as signed out`. So everything in there that knows that
// state is in it, also in the parts that this one shows. What is only there in another one is never there.
import { find, insideOf, isIn, partOf, whole } from "#bones/address";
import { withFacts } from "#bones/anew";
import { asOf, type Box, type Entry, statesOf, type Tree } from "#bones/tree";

/**
 * The states that count in a box, when these count around it. `all` is the box with the facts of the part that it repeats.
 * One that says some itself keeps those.
 */
export const asIn = (all: Box, around: readonly string[]): readonly string[] =>
  all.as === undefined ? around : asOf(all);

/** A box inside of another one, and all that is known about it. */
export interface Inner {
  readonly box: Box;
  /** With the facts of the part that it repeats, and without a state when it's always there. */
  readonly whole: Box;
  /** The drawing has it only in a state, and one always sees it in that one here. */
  readonly isAlways: boolean;
}
export interface Inside {
  /** Without whatever is never there. */
  readonly all: readonly Inner[];
  /** One always sees it in the same states of its own. So nobody says in which one it is. */
  readonly isSet: boolean;
}
/** What is in a box where these states count. */
export function insideAs(tree: Tree, box: Box, as: readonly string[]): Inside {
  const all = insideOf(tree, box).map((one) => ({
    ...{ box: one, whole: whole(tree, one), isAlways: false },
  }));
  const now = as.length === 0 ? [] : statesOfAll(all).filter((state) => as.includes(state));
  if (now.length === 0) {
    return { all, isSet: false };
  }
  const there = all.filter((one) => statesOf(one.whole).every((state) => now.includes(state)));
  return {
    all: there.map((one) =>
      one.whole.onlyIn === undefined
        ? one
        : { ...one, whole: withFacts(one.whole, { onlyIn: undefined }), isAlways: true },
    ),
    isSet: true,
  };
}
export const statesOfAll = (all: readonly Inner[]): readonly string[] => [
  ...new Set(all.flatMap((one) => statesOf(one.whole))),
];
/** The states of each box that is in there, however deep, also in the parts that it shows: box by box around them. */
function statesByBox(tree: Tree, box: Box): readonly (readonly (readonly string[])[])[] {
  const [found, seen] = [[] as (readonly (readonly string[])[])[], new Set<Box>()];
  const walk = (one: Box): void => {
    const part = partOf(tree, one);
    if (!seen.has(part)) {
      seen.add(part);
      const { inside = [] } = part;
      found.push(inside.map((kid) => statesOf(whole(tree, kid))));
      inside.forEach(walk);
    }
  };
  walk(box);
  return found;
}
/** Every state that something in this box knows. */
export const statesWithin = (tree: Tree, box: Box): readonly string[] => [
  ...new Set(statesByBox(tree, box).flat(2)),
];
/**
 * What one sees in place of this state, such as "signed in" and not "signed out": a box in there knows both, and nothing in it
 * needs both at once.
 */
export function insteadOf(tree: Tree, box: Box, state: string): readonly string[] {
  const all = statesByBox(tree, box).flatMap((kids) => {
    const along = kids.filter((one) => one.includes(state)).flat();
    return along.length === 0 ? [] : kids.flat().filter((one) => !along.includes(one));
  });
  return [...new Set(all)];
}

// --- what one sees on a page

/** A part, and the states that count in it where one sees it. */
interface Seen {
  readonly part: Entry;
  readonly as: readonly string[];
}
const known = new WeakMap<Tree, Map<Box, readonly Seen[]>>();
/**
 * The parts that one sees on a page, also in each other. The same one is among them once for all states that count there.
 * Worked out once a tree.
 */
function partsSeenOn(tree: Tree, page: Box): readonly Seen[] {
  const before = known.get(tree) ?? new Map<Box, readonly Seen[]>();
  known.set(tree, before);
  const all = before.get(page) ?? partsOf(tree, page);
  before.set(page, all);
  return all;
}
function partsOf(tree: Tree, page: Box): readonly Seen[] {
  const found = new Map<string, Seen>();
  const walk = (box: Box, around: readonly string[]): void => {
    if (box.same !== undefined) {
      show(box, around);
    } else if (around.length > 0) {
      boxesAs(tree, box, around).forEach((kid) => walk(kid, around));
    } else {
      usesIn(box).forEach((use) => show(use, around));
    }
  };
  const show = (use: Box, around: readonly string[]): void => {
    // One can show another one itself. The last one is what one sees, and the first word about its state counts.
    const through: Entry[] = [];
    let { as, same } = use;
    while (same !== undefined) {
      const part = find(tree, same);
      through.push(part);
      as ??= part.box.as;
      ({ same } = part.box);
    }
    const now = as === undefined ? around : asOf({ as });
    let last: Box | undefined;
    for (const part of through) {
      const key = now.length === 0 ? part.path : [part.path, ...now].join("\n");
      last = found.has(key) ? undefined : part.box;
      found.set(key, found.get(key) ?? { part, as: now });
    }
    if (last) {
      walk(last, now);
    }
  };
  walk(page, []);
  return [...found.values()];
}
const uses = new WeakMap<Box, readonly Box[]>();
/** The boxes in this one that show a part. Whoever changes one of them makes it anew, so one has to look for them only once. */
function usesIn(box: Box): readonly Box[] {
  const all = uses.get(box) ?? collect(box);
  uses.set(box, all);
  return all;
}
const collect = (box: Box): readonly Box[] =>
  (box.inside ?? []).flatMap((kid) => (kid.same === undefined ? collect(kid) : [kid]));
const boxesAs = (tree: Tree, box: Box, as: readonly string[]): readonly Box[] =>
  as.length === 0 ? insideOf(tree, box) : insideAs(tree, box, as).all.map((one) => one.box);
/** The parts that a page repeats, and those that they repeat themselves. */
export const repeatedOn = (tree: Tree, page: Box): readonly Entry[] => [
  ...new Set(partsSeenOn(tree, page).map(({ part }) => part)),
];
/**
 * Whether one sees the box at this address on a page: it stands there, or in something that the page repeats. A page can
 * show a part in a state in which that box is never there.
 */
export const isSeenOn = (tree: Tree, page: Box, path: string): boolean =>
  isIn(path, page.name) || partsSeenOn(tree, page).some((one) => isSeenIn(tree, one, path));
function isSeenIn(tree: Tree, { part, as }: Seen, path: string): boolean {
  if (as.length === 0 || !isIn(path, part.path)) {
    return isIn(path, part.path);
  }
  let at: Box | undefined = part.box;
  for (const name of path.slice(part.path.length).split(".").slice(1)) {
    at = at && boxesAs(tree, at, as).find((one) => one.name === name);
  }
  return at !== undefined;
}
