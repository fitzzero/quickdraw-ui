// A walk through a drawing, step by step. Each step says some words, and names what appears with it and what the view
// looks at. It names boxes, and never places, sizes or times. So the same walk works in every window, and going back is
// nothing special: step 5 is what steps 1 to 5 add up to.
import { followNote, now, onlyThere } from "#board/follow";
import { choose, isOnTop, NO_STATES, seeing, type States } from "#board/states";
import type { Note, NoteStep } from "#board/wire";
import type { Change } from "#bones/act";
import { around, arrowAt, arrowNow, join, partAt, writtenAt } from "#bones/address";
import { change } from "#bones/change";
import { type Inside, insideAs, type Shown, thereAt, writtenIn } from "#bones/shown-as";
import { asOf, isSame, statesIn, type Tree, WRONG } from "#bones/tree";

export interface Step extends NoteStep {
  /** The number of its remark. */
  readonly id: string;
  readonly says: string;
}
/** The steps among all that stands beside a drawing, in their order. */
export const stepsOf = (notes: Iterable<Note>): readonly Step[] =>
  [...notes]
    .flatMap(({ id, says, step }) => (step && says !== null ? [{ ...step, id, says }] : []))
    .sort((one, two) => one.n - two.n || (one.id < two.id ? -1 : 1));

/** What one sees at a step. */
export interface Moment {
  /** Without words of its own, those of the step before. */
  readonly says: string;
  /** Boxes and arrows that aren't there yet, by address and by name. What is in such a box isn't there either. */
  readonly later: ReadonlySet<string>;
  /** Which states one looks at, and what lies on top: the same two as on a board. */
  readonly states: States;
  readonly over: string | undefined;
  /** What this very step brings, and whether it says itself where to look. */
  readonly news: readonly string[];
  readonly isSaid: boolean;
  /** What the view looks at, by address. When no step has said so, it's what has come last. */
  readonly looks: readonly string[];
  /** The one box on a page that it's about, when a step looks at nothing else. It gets a ring. */
  readonly marks: string | undefined;
}
/** The whole board, for the view. */
export const ALL = "";

export const isArrow = (name: string): boolean => name.includes(" -> ");
/** The boxes of an arrow, or the box alone. */
export const endsOf = (name: string): readonly string[] => name.split(" -> ");

/**
 * A box comes with the first step that shows it, or shows or looks at something in it. What no step shows is there from the
 * beginning. An arrow comes with the later one of its boxes, or with a step of its own, and a page with nothing in it yet
 * waits for its first box. A state, and what lies on top, is there while the steps are about it.
 */
export function momentAt(tree: Tree, steps: readonly Step[], at: number): Moment {
  const { own, firsts } = known(tree, steps);
  const { says, shows, looks, about, sees, marks } = own[at] ?? BEGINNING;
  const seen = lookingAt(tree, about.flatMap(endsOf));
  let later: ReadonlySet<string> | undefined = undefined;
  return {
    ...{ says, ...seen, news: shows, isSaid: looks.length > 0, looks: sees, marks },
    // It takes the longest, and whoever only wants to know where a step looks mostly needs none of it.
    get later(): ReadonlySet<string> {
      later ??= laterAt(tree, firsts, at, seen.states);
      return later;
    },
  };
}
/** A step with all that is still on the board. What has gone can come back, so the step itself doesn't forget it. */
interface Own {
  /** Without words of its own, those of the step before. */
  readonly says: string;
  readonly shows: readonly string[];
  readonly looks: readonly string[];
  /** One that names nothing is still about the same as the one before. */
  readonly about: readonly string[];
  /** What the view looks at. */
  readonly sees: readonly string[];
  readonly marks: string | undefined;
}
/** Before the first step, one sees the whole board. */
const BEGINNING: Own = {
  ...{ says: "", shows: [], looks: [], about: [] },
  ...{ sees: [ALL], marks: undefined },
};
interface Known {
  readonly tree: Tree;
  readonly own: readonly Own[];
  /** With which step something comes for the first time, or something in it, by address and by name. */
  readonly firsts: Firsts;
}
interface Firsts {
  /** Of all that steps show. */
  readonly shown: ReadonlyMap<string, number>;
  readonly pages: ReadonlyMap<string, number>;
}
/** It's the same for all steps of a walk, and one asks for each of them. */
const last = new WeakMap<readonly Step[], Known>();
function known(tree: Tree, steps: readonly Step[]): Known {
  const before = last.get(steps);
  if (before?.tree === tree) {
    return before;
  }
  const own: Own[] = [];
  for (const step of steps) {
    own.push(ownOf(tree, step, own.at(-1) ?? BEGINNING));
  }
  const found = { tree, own, firsts: firstsOf(own) };
  last.set(steps, found);
  return found;
}
/** Each step goes on from the one before it. */
function ownOf(tree: Tree, { says, shows = [], looks = [] }: Step, before: Own): Own {
  const there = (names: readonly string[]): readonly string[] =>
    names.filter((name) => isThere(tree, name));
  const own = { shows: there(shows), looks: there(looks) };
  const about = [...own.shows, ...own.looks];
  return {
    ...own,
    says: says === "" ? before.says : says,
    about: about.length > 0 ? about : before.about,
    sees: own.looks.length > 0 ? own.looks : stillSeen(tree, before.sees, about.flatMap(endsOf)),
    marks: about.length > 0 ? onlyOne(tree, own.looks) : before.marks,
  };
}
/** The box that a step looks at, if it's a single one. A page needs no ring, because the view shows nothing else then. */
function onlyOne(tree: Tree, looks: readonly string[]): string | undefined {
  const { path = "" } = (looks.length === 1 && boxNamed(tree, looks[0] ?? "")) || {};
  return around(path) === "" ? undefined : path;
}

// --- what a name in a step means

/** The box at this address, and the state of it when it's about that. */
export interface Named {
  readonly path: string;
  readonly is?: string;
}
/**
 * An address as one sees it on its page. So the steps still find what is in a box after that has become a part, and then
 * the page only shows it from there.
 */
const isBox = (tree: Tree, path: string): boolean => writtenIn(tree, path) !== undefined;
/** Whether there is such a box, state or arrow. */
const isThere = (tree: Tree, name: string): boolean =>
  isArrow(name)
    ? arrowAt(tree, name) !== undefined
    : name === ALL || boxNamed(tree, name) !== undefined;
/** A state has the address of its box, and its own name behind that. Nothing comes back when there is no such thing. */
export function boxNamed(tree: Tree, name: string): Named | undefined {
  if (isBox(tree, name)) {
    return { path: name };
  }
  const path = around(name);
  const is = name.slice(path.length + 1);
  // Where a page always shows a part in the same state, there is none to choose.
  const states = statesIn(insideAt(tree, path).all.map((one) => one.whole));
  return states.includes(is) ? { path, is } : undefined;
}
/** What one can see in the box at this path on a page, and in which states it always is there. */
function insideAt(tree: Tree, path: string): Inside {
  const there = thereAt(tree, path);
  return there ? insideAs(tree, there.box, there.as) : { all: [], never: [], now: [] };
}
/** The box itself and all around it, from the inside out. */
function outwards(path: string): readonly string[] {
  const all = [];
  for (let at = path; at !== ""; at = around(at)) {
    all.push(at);
  }
  return all;
}

interface On {
  readonly shown: Tree;
  readonly notes: ReadonlyMap<string, Note>;
}
/**
 * With these changes, a box becomes a part, and one sees it in its old place all the same. So a step that names it, or something
 * in it, is still about what one sees there, and doesn't go along to the part. These are the steps that would, as they stay.
 */
export function stepsThatStay({ shown, notes }: On, changes: readonly Change[]): readonly Note[] {
  const { tree, moved } = change(shown, changes);
  const nameOf = (name: string): string => {
    const next = arrowNow(name, (path) => now(path, moved));
    // An arrow still leads to the old place, and begins at the part.
    const [from = "", to] = next.split(" -> ");
    const others = to === undefined ? [name] : [`${from} -> ${endsOf(name)[1] ?? to}`];
    return others.find((one) => isThere(tree, one)) ?? next;
  };
  return [...notes.values()].flatMap((note) => {
    const { step } = note;
    const { shows, looks } = step ?? {};
    const own = {
      ...(shows && { shows: shows.map(nameOf) }),
      ...(looks && { looks: looks.map(nameOf) }),
    };
    const stays = { ...note, ...(step && { step: { ...step, ...own } }) };
    return step && !isSame(stays, followNote(note, onlyThere(moved))) ? [stays] : [];
  });
}

// --- what isn't there yet

function firstsOf(own: readonly Own[]): Firsts {
  const all = new Set(own.flatMap(({ shows }) => shows));
  const [shown, pages] = [new Map<string, number>(), new Map<string, number>()];
  for (const [k, { shows, looks }] of own.entries()) {
    const add = (to: Map<string, number>, name: string): void => {
      if (!to.has(name)) {
        to.set(name, k);
      }
    };
    shows.filter(isArrow).forEach((name) => add(shown, name));
    for (const path of [...shows, ...looks].flatMap(endsOf).flatMap(outwards)) {
      if (all.has(path)) {
        add(shown, path);
      }
      add(pages, path);
    }
  }
  return { shown, pages };
}
function laterAt(
  tree: Tree,
  { shown, pages }: Firsts,
  at: number,
  states: States,
): ReadonlySet<string> {
  const later = new Set([...shown].flatMap(([name, first]) => (first > at ? [name] : [])));
  // What lies on top, or belongs to a state that one doesn't look at, isn't to be seen on the page anyway.
  const isSeen = (path: string): boolean =>
    !isOnTopOf(tree, path) && statesFor(tree, states, path) === states;
  const named = new Set([...later].map((name) => name.split(".", 1)[0]));
  for (const page of tree.boxes) {
    const isFirst = (pages.get(page.name) ?? at + 1) > at;
    if (isFirst && (page.same !== undefined || named.has(page.name))) {
      const homes = [page.name, partAt(tree, page.name, page)];
      const waits = ({ box: { name } }: Shown): boolean =>
        homes.some((home) => later.has(join(home, name)));
      const inside = insideAs(tree, page, asOf(page)).all;
      const others = inside.filter((one) => !waits(one));
      if (
        others.length < inside.length &&
        !others.some(({ box: { name } }) => isSeen(join(page.name, name)))
      ) {
        later.add(page.name);
      }
    }
  }
  return later;
}
/** Whether this isn't there yet, or the box isn't that it's in. */
export const isLater = (later: ReadonlySet<string>, path: string): boolean =>
  later.size > 0 && outwards(path).some((one) => later.has(one));

// --- what one looks at

const isOnTopOf = (tree: Tree, path: string): boolean =>
  isOnTop(tree, writtenIn(tree, path) ?? path);
/** The nearest box around this one that lies on top, or the box itself. */
const topAt = (tree: Tree, path: string): string | undefined =>
  outwards(path).find((one) => isOnTopOf(tree, one));
/** The states in which one sees this on its page. The same ones come back when one sees it already. */
function statesFor(tree: Tree, states: States, path: string): States {
  const all = outwards(path);
  // A page can always show a part in the same state. Then nobody has to look at that one in the part itself.
  const set = new Set(
    all.flatMap((one) => {
      const { box, path: at = one, as = [] } = thereAt(tree, one) ?? {};
      const home = insideAt(tree, one).now.length > 0 ? [writtenAt(tree, at)] : [];
      return box?.for !== undefined && as.includes(WRONG) ? [...home, box.for] : home;
    }),
  );
  return all.reduce(
    (so, one) => seeing(tree, so, writtenIn(tree, one) ?? one, (home) => set.has(home)),
    states,
  );
}
/** The states and the thing on top for all of these. When two belong to the same box, the last one counts. */
function lookingAt(tree: Tree, names: readonly string[]): Pick<Moment, "states" | "over"> {
  let [states, over]: [States, string | undefined] = [NO_STATES, undefined];
  for (const name of names) {
    const { path, is } = boxNamed(tree, name) ?? {};
    if (path !== undefined) {
      states = statesFor(tree, states, path);
      // What stands in a part that is used again has its state there.
      const home = writtenIn(tree, path) ?? path;
      states = is === undefined ? states : choose(tree, states, writtenAt(tree, home), is);
      over = topAt(tree, path) ?? over;
    }
  }
  return { states, over };
}
/** Without a word about that, the view stays with what it looks at, as long as all that comes is in there. */
function stillSeen(
  tree: Tree,
  sees: readonly string[],
  come: readonly string[],
): readonly string[] {
  const isIn = (one: string): boolean =>
    sees.some((look) => look === ALL || outwards(one).includes(look));
  return come.every(isIn) ? sees : aroundTops(tree, come);
}
/** Whoever looks at something that lies on top of a page wants to see that page, too. */
export const aroundTops = (tree: Tree, names: readonly string[]): readonly string[] => [
  ...new Set(
    names.map((name) => {
      const { path = name } = boxNamed(tree, name) ?? {};
      return topAt(tree, path) === undefined ? path : (path.split(".")[0] ?? path);
    }),
  ),
];
