// A box can show a part always in the same state: `same as Sidebar, as signed out`. So everything in there that knows that
// state is in it, also in the parts that this one shows. What is only there in another one is never there.
import { entryAt, find, insideOf, isIn, join, partAt, partOf, whole } from "#bones/address";
import type { Changed } from "#bones/anew";
import { canHaveLabel, withoutState } from "#bones/fields";
import { wrongState } from "#bones/names";
import type { Parts } from "#bones/parts";
import {
  asOf,
  type Box,
  type Entry,
  saidStates,
  statesOf,
  statesWith,
  type Tree,
  WRONG,
} from "#bones/tree";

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
  /** What is drawn in there as well, but only for other states. */
  readonly never: readonly Inner[];
  /** The states in which one always sees the box itself. With any of them, nobody says in which one it is. */
  readonly now: readonly string[];
}
/** What is in a box where these states count. */
export function insideAs(tree: Tree, box: Box, as: readonly string[]): Inside {
  const all = insideOf(tree, box).map((one): Inner => {
    const own = whole(tree, one);
    return { box: one, whole: own, as: asIn(own, as), always: undefined };
  });
  const now =
    as.length === 0
      ? as
      : holding(
          all.map((one) => one.whole),
          as,
        );
  if (now.length === 0) {
    return { all, never: [], now };
  }
  const isThere = ({ whole: own }: Inner): boolean =>
    statesOf(own).every((state) => now.includes(state));
  const there = all.filter(isThere).map((one): Inner => {
    const always = statesOf(one.whole);
    return always.length === 0 ? one : { ...one, whole: withoutState(one.whole), always };
  });
  return { all: there, never: all.filter((one) => !isThere(one)), now };
}
/**
 * All that hold in a box as long as these count there. One that nothing needs alone brings along what it takes: words that are only
 * there while it's "loading" and "slow" are there with "slow" as well.
 */
function holding(all: readonly Box[], as: readonly string[]): readonly string[] {
  const sets = all.map(statesOf);
  const now = as.flatMap((state) => {
    const own = sets.filter((set) => set.includes(state));
    const isEnough = own.some((set) => set.every((one) => as.includes(one)));
    return isEnough ? [state] : own.flat();
  });
  return [...new Set(now)];
}
/** What the boxes of a part say about states themselves, and which parts in there show whatever this one is shown in. */
export interface Saying {
  readonly states: ReadonlySet<string>;
  readonly parts: ReadonlySet<Box>;
}
export function sayingIn(
  tree: Tree,
  part: Box,
  by: Pick<Parts, "partOf" | "whole"> = { partOf, whole },
): Saying {
  const [states, parts] = [new Set<string>(), new Set<Box>()];
  const walk = ({ inside = [] }: Box): void => {
    for (const kid of inside) {
      const all = by.whole(tree, kid);
      // Here it counts as well that something is wrong with a field. All fields in there are like that then.
      saidStates(all).forEach((state) => states.add(state));
      if (kid.same === undefined) {
        walk(kid);
      } else if (all.as === undefined) {
        // One that says itself how one sees it listens to nobody else.
        parts.add(by.partOf(tree, kid));
      }
    }
  };
  walk(part);
  return { states, parts };
}
/**
 * Every state in which somebody can show this box: all that something in there knows, however deep, also in the parts that it shows.
 * And with a field, something can be wrong. Whoever asks for many boxes shares that work: a stroke with its `Parts`, and a whole text as
 * `src/bones/hints.ts` does.
 */
export function statesWithin(
  tree: Tree,
  box: Box,
  by: Pick<Parts, "partOf" | "sayingIn"> = { partOf, sayingIn },
): ReadonlySet<string> {
  const part = by.partOf(tree, box);
  const [known, parts] = [new Set<string>(wrongIn(part)), new Set([part])];
  for (const one of parts) {
    const said = by.sayingIn(tree, one);
    said.states.forEach((state) => known.add(state));
    said.parts.forEach((other) => parts.add(other));
  }
  return known;
}
export const wrongIn = (part: Box): readonly string[] => (canHaveLabel(part) ? [WRONG] : []);

/** What stands in each box of the part that this one shows, and in the parts in there that are shown in the same states. */
function* listsIn(tree: Tree, box: Box): Generator<readonly Box[]> {
  const homes = new Set([partOf(tree, box)]);
  for (const { inside = [] } of homes) {
    const kids = inside.map((kid) => whole(tree, kid));
    yield kids;
    // One that says itself how one sees it listens to nobody else.
    kids.filter(({ as }) => as === undefined).forEach((kid) => homes.add(partOf(tree, kid)));
  }
}
/** All that hold somewhere in a box as long as one sees it in these states. */
export const heldIn = (tree: Tree, box: Box, as: readonly string[]): readonly string[] => [
  ...new Set([...as, ...[...listsIn(tree, box)].flatMap((kids) => holding(kids, as))]),
];
/**
 * What one sees in place of this state, such as "signed in" and not "signed out": a box in there knows both, and nothing in it needs
 * both at once.
 */
export function insteadOf(tree: Tree, box: Box, state: string): readonly string[] {
  const all = [...listsIn(tree, box)].flatMap((kids) => {
    const sets = kids.map(statesOf);
    const along = sets.filter((set) => set.includes(state)).flat();
    return along.length === 0 ? [] : sets.flat().filter((one) => !along.includes(one));
  });
  return [...new Set(all)];
}
/**
 * What a state needs beside it, where these hold already: "loading" for words that are only there while it's "loading" and "slow". When
 * it could be one thing or another, it's what takes the least, as on a board.
 */
export function neededFor(
  tree: Tree,
  box: Box,
  state: string,
  as: readonly string[],
): readonly string[] {
  const all = [...listsIn(tree, box)].flatMap((kids) => {
    const sets = kids.map(statesOf).filter((set) => set.includes(state));
    const isEnough = sets.some((set) => set.every((one) => one === state || as.includes(one)));
    return isEnough ? [] : statesWith(kids, state);
  });
  return [...new Set(all)].filter((one) => one !== state);
}

// --- what one sees in a box, and on a page

type HasFrame = [part: Box, key: string, kids: readonly Inner[], at: number, cycled: boolean];
function putHas(
  known: Map<Box, Map<string, boolean>>,
  part: Box,
  key: string,
  value: boolean,
): void {
  let own = known.get(part);
  if (!own) {
    known.set(part, (own = new Map()));
  }
  own.set(key, value);
}
function markSeen(seen: Map<Box, Set<string>>, part: Box, key: string): boolean {
  let own = seen.get(part);
  if (own?.has(key)) {
    return false;
  }
  if (!own) {
    seen.set(part, (own = new Set()));
  }
  own.add(key);
  return true;
}
function markTrue(known: Map<Box, Map<string, boolean>>, stack: readonly HasFrame[]): true {
  for (const [part, key] of stack) {
    putHas(known, part, key, true);
  }
  return true;
}
/**
 * Whether a box is like that, or something that one can see in it. It looks into each part once for the same states, however often
 * that is repeated.
 */
export function hasIn(
  tree: Tree,
  top: Shown,
  isIt: (all: Box) => boolean,
  known?: Map<Box, Map<string, boolean>>,
): boolean {
  if (isIt(top.whole)) {
    return true;
  }
  const cache = known ?? new Map<Box, Map<string, boolean>>();
  const [topPart, topKey] = [partOf(tree, top.box), top.as.join("\n")];
  const topHit = cache.get(topPart)?.get(topKey);
  if (topHit !== undefined) {
    return topHit;
  }
  const seen = new Map<Box, Set<string>>([[topPart, new Set([topKey])]]);
  const stack: HasFrame[] = [[topPart, topKey, insideAs(tree, topPart, top.as).all, 0, false]];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1] as HasFrame;
    if (frame[3] >= frame[2].length) {
      stack.pop();
      if (!frame[4]) {
        putHas(cache, frame[0], frame[1], false);
      } else if (stack.length > 0) {
        (stack[stack.length - 1] as HasFrame)[4] = true;
      }
      continue;
    }
    const kid = frame[2][frame[3]++] as Inner;
    if (isIt(kid.whole)) {
      return markTrue(cache, stack);
    }
    const [part, key] = [partOf(tree, kid.box), kid.as.join("\n")];
    const hit = cache.get(part)?.get(key);
    if (hit !== undefined) {
      if (hit) {
        return markTrue(cache, stack);
      }
      continue;
    }
    if (!markSeen(seen, part, key)) {
      frame[4] = true;
      continue;
    }
    stack.push([part, key, insideAs(tree, part, kid.as).all, 0, false]);
  }
  return false;
}

/** A part, and the states that count in it where one sees it. */
interface Seen {
  readonly part: Entry;
  readonly as: readonly string[];
}
/** The parts that one sees on a page, also in each other. The same one is among them once for all states that count there. */
function partsSeenOn(tree: Tree, page: Box): readonly Seen[] {
  const found = new Map<string, Seen>();
  // A part can show another one itself. Then the first word about its state counts, and one sees what is in the last of them.
  const stack: (readonly [box: Box, around: readonly string[], said: Box["as"]])[] = [
    [page, [], page.as],
  ];
  for (let top = stack.pop(); top; top = stack.pop()) {
    const [box, around, said] = top;
    const as = said === undefined ? around : asOf({ as: said });
    if (box.same === undefined) {
      // Nearly always without a state. So that is quick, because after each change somebody asks it for every page.
      const kids = as.length === 0 ? box.inside : insideAs(tree, box, as).all.map((kid) => kid.box);
      if (kids) {
        for (let k = kids.length - 1; k >= 0; k -= 1) {
          const kid = kids[k] as Box;
          stack.push([kid, as, kid.as]);
        }
      }
      continue;
    }
    const part = find(tree, box.same);
    const key = [part.path, ...as].join("\n");
    if (!found.has(key)) {
      found.set(key, { part, as });
      stack.push([part.box, around, said ?? part.box.as]);
    }
  }
  return [...found.values()];
}
/** Whether a page shows something always in the same state, however deep that is. */
export const showsInState = (tree: Tree, page: Box): boolean =>
  partsSeenOn(tree, page).some(({ as }) => as.length > 0);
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
const isSeenIn = (tree: Tree, { part, as }: Seen, path: string): boolean =>
  isIn(path, part.path) &&
  (as.length === 0 ||
    hasNamed(tree, { box: part.box, as }, path.slice(part.path.length).split(".").slice(1)));
/** Whether one sees a box that stands in this one, by the names on the way to it. */
export function hasNamed(
  tree: Tree,
  top: Pick<Shown, "box" | "as">,
  names: readonly string[],
): boolean {
  let current: Pick<Shown, "box" | "as"> = top;
  for (const name of names) {
    if (current.as.length === 0) {
      // Without any state around it, each of them is there.
      return true;
    }
    const kid = kidNamed(tree, current, name);
    if (kid === undefined) {
      return false;
    }
    current = kid;
  }
  return true;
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
