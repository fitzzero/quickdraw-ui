// A box can show a part always in the same state: `same as Sidebar, as signed out`. So everything in there that knows that
// state is in it, also in the parts that this one shows. What is only there in another one is never there.
import { entryAt, find, insideOf, isIn, join, partAt, partOf, whole } from "#bones/address";
import type { Changed } from "#bones/anew";
import { canHaveLabel, withoutState } from "#bones/fields";
import { wrongState } from "#bones/names";
import { asOf, type Box, type Entry, saidStates, statesOf, type Tree, WRONG } from "#bones/tree";

const ONLY_AGAIN =
  "only a part used again can say how one sees it, like same as Sidebar, as signed out";
const NOT_USUAL = "`as usual` takes a state away again, so none can be called that here";
/** Why a box can't say that, if it can't. What it shows of itself is up to its own boxes, and only another place can say how one sees it there. */
export function* wrongAs(box: Box): Generator<readonly [why: string, gone: Changed]> {
  const { as, same } = box;
  const wrong = asOf(box).map((one) => (one === "usual" ? NOT_USUAL : wrongState(one)));
  const why = same === undefined ? ONLY_AGAIN : wrong.find(Boolean);
  if (as !== undefined && why !== undefined) {
    yield [why, { as }];
  }
}

/**
 * The states that count in a box, when these count around it. `all` is the box with the facts of the part that it repeats.
 * One that says some itself keeps those.
 */
export const asIn = (all: Box, around: readonly string[]): readonly string[] =>
  all.as === undefined ? around : asOf(all);

/** A box, and the states that count in it, whatever code says and whatever somebody looks at. */
export interface Shown {
  readonly box: Box;
  /** With the facts of the part that it repeats. */
  readonly whole: Box;
  readonly as: readonly string[];
}
/** One inside of another one. */
export interface Inner extends Shown {
  /** The drawing has it only in these states, and here all of them always hold. So its `whole` doesn't say them any more. */
  readonly always: readonly string[] | undefined;
}
export interface Inside {
  /** Without whatever is never there. */
  readonly all: readonly Inner[];
  /** The states in which one always sees the box itself. With any of them, nobody says in which one it is. */
  readonly now: readonly string[];
}
/** What is in a box where these states count. */
export function insideAs(tree: Tree, box: Box, as: readonly string[]): Inside {
  const all = insideOf(tree, box).map((one): Inner => {
    const own = whole(tree, one);
    return { box: one, whole: own, as: asIn(own, as), always: undefined };
  });
  const now = as.length === 0 ? as : holding(all, as);
  if (now.length === 0) {
    return { all, now };
  }
  const there = all.flatMap((one): Inner | readonly Inner[] => {
    const always = statesOf(one.whole);
    if (always.length === 0) {
      return one;
    }
    const isThere = always.every((state) => now.includes(state));
    return isThere ? { ...one, whole: withoutState(one.whole), always } : [];
  });
  return { all: there, now };
}
/**
 * All that hold in a box as long as these count there. One that nothing needs alone brings along what it takes: words that are only
 * there while it's "loading" and "slow" are there with "slow" as well.
 */
function holding(all: readonly Shown[], as: readonly string[]): readonly string[] {
  const sets = all.map((one) => statesOf(one.whole));
  const now = as.flatMap((state) => {
    const own = sets.filter((set) => set.includes(state));
    const isEnough = own.some((set) => set.every((one) => as.includes(one)));
    return isEnough ? [state] : own.flat();
  });
  return [...new Set(now)];
}
/**
 * Every state in which somebody can show this box: all that something in there knows, however deep, also in the parts that it shows.
 * One of those that says itself how one sees it listens to nobody else. And with a field, something can be wrong.
 */
export function statesWithin(tree: Tree, box: Box): ReadonlySet<string> {
  const known = new Set<string>(canHaveLabel(partOf(tree, box)) ? [WRONG] : []);
  const seen = new Set<Box>();
  const walk = (one: Box): void => {
    const part = partOf(tree, one);
    if (seen.has(part)) {
      return;
    }
    seen.add(part);
    for (const kid of part.inside ?? []) {
      const all = whole(tree, kid);
      // Here it counts as well that something is wrong with a field. All fields in there are like that then.
      saidStates(all).forEach((state) => known.add(state));
      if (all.as === undefined) {
        walk(kid);
      }
    }
  };
  walk(box);
  return known;
}

// --- what one sees in a box, and on a page

/**
 * Whether a box is like that, or something that one can see in it. It looks into each part once for the same states, however often
 * that is repeated.
 */
export function hasIn(tree: Tree, top: Shown, isIt: (all: Box) => boolean): boolean {
  const seen = new Map<Box, Set<string>>();
  const look = ({ box, whole: all, as }: Shown): boolean => {
    if (isIt(all)) {
      return true;
    }
    const part = partOf(tree, box);
    const [states, known] = [as.join("\n"), seen.get(part) ?? new Set<string>()];
    if (known.has(states)) {
      return false;
    }
    seen.set(part, known.add(states));
    return insideAs(tree, box, as).all.some(look);
  };
  return look(top);
}

/** A part, and the states that count in it where one sees it. */
interface Seen {
  readonly part: Entry;
  readonly as: readonly string[];
}
/** The parts that one sees on a page, also in each other. The same one is among them once for all states that count there. */
function partsSeenOn(tree: Tree, page: Box): readonly Seen[] {
  const found = new Map<string, Seen>();
  const look = (box: Box, as: readonly string[]): void => {
    // A part can show another one itself. One sees what is in the last of them, and the first word about its state counts.
    let [last, isNew] = [box, true];
    while (last.same !== undefined) {
      const part = find(tree, last.same);
      const key = [part.path, ...as].join("\n");
      isNew = !found.has(key);
      found.set(key, found.get(key) ?? { part, as });
      last = part.box;
    }
    if (isNew && as.length > 0) {
      insideAs(tree, last, as).all.forEach((kid) => look(kid.box, kid.as));
    } else if (isNew) {
      // Nearly always. So this is quick, because after each change somebody asks it for every page.
      last.inside?.forEach((kid) => look(kid, asIn(whole(tree, kid), as)));
    }
  };
  look(page, asOf(whole(tree, page)));
  return [...found.values()];
}
/** The parts that a page repeats, and those that they repeat themselves. */
export const repeatedOn = (tree: Tree, page: Box): readonly Entry[] => [
  ...new Set(partsSeenOn(tree, page).map(({ part }) => part)),
];
/**
 * Says of any address whether one sees that box on this page: it stands there, or in something that the page repeats. A page can show
 * a part in a state in which that box is never there.
 */
export function seenOn(tree: Tree, page: Box): (path: string) => boolean {
  const parts = partsSeenOn(tree, page);
  return (path) => isIn(path, page.name) || parts.some((one) => isSeenIn(tree, one, path));
}
export const isSeenOn = (tree: Tree, page: Box, path: string): boolean => seenOn(tree, page)(path);
function isSeenIn(tree: Tree, { part, as }: Seen, path: string): boolean {
  if (as.length === 0 || !isIn(path, part.path)) {
    return isIn(path, part.path);
  }
  const names = path.slice(part.path.length).split(".").slice(1);
  let at: Pick<Shown, "box" | "as"> | undefined = { box: part.box, as };
  for (const name of names) {
    at = at && kidNamed(tree, at, name);
  }
  return at !== undefined;
}
const kidNamed = (
  tree: Tree,
  { box, as }: Pick<Shown, "box" | "as">,
  name: string,
): Inner | undefined => insideAs(tree, box, as).all.find((one) => one.box.name === name);

/** A box as one sees it on a page. */
export interface There {
  /** Where it's written. In something that the page repeats, that's in there. */
  readonly path: string;
  readonly box: Box;
  /** The states that count in it, whatever somebody looks at. */
  readonly as: readonly string[];
}
/** What one sees at this path on a page. Nothing comes back for a box that isn't there, or never on this page. */
export function thereAt(tree: Tree, seen: string): There | undefined {
  const [page = "", ...names] = seen.split(".");
  const at = (path: string, around: readonly string[]): There | undefined => {
    const box = entryAt(tree, path)?.box;
    return box && { path, box, as: asIn(whole(tree, box), around) };
  };
  let there = at(page, []);
  for (const name of names) {
    if (!there || (there.as.length > 0 && !kidNamed(tree, there, name))) {
      return undefined;
    }
    there = at(join(partAt(tree, there.path, there.box), name), there.as);
  }
  return there;
}
export const writtenIn = (tree: Tree, seen: string): string | undefined =>
  thereAt(tree, seen)?.path;
