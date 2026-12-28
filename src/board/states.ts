// What a box can look like: one of several states, such as "filled", "loading" and "empty". The drawing says of each
// box in there whether it's only there in one of them. Which state somebody looks at is their own view, and stands in
// no drawing. These functions change nothing by themselves: they say what one looks at then, and which changes it takes.
import { now } from "#board/follow";
import { ownMoveOf } from "#board/since";
import type { Change } from "#bones/act";
import { around, entryAt, find, isIn, join, whole } from "#bones/address";
import { cleaned } from "#bones/names";
import { insideAs } from "#bones/shown-as";
import { asOf, type Box, isUsed, speaks, statesOf, type Tree } from "#bones/tree";
import { wayTo } from "#engine/nodes";

/** What somebody looks at in one box. */
export interface Shown {
  /** The state that they have chosen, or `null` for none of them. Without either, the box shows its usual one. */
  readonly is?: string | null;
  /** States in which nobody has drawn anything yet. Only this window knows them. */
  readonly more?: readonly string[];
}
/** The same for all boxes, by their addresses. What stands in a part used again has the address that it has in that part. */
export type States = ReadonlyMap<string, Shown>;
export const NO_STATES: States = new Map();

/** One of the states of this box, or none of them. */
export interface Turned {
  readonly path: string;
  readonly to: string | undefined;
  /** The box shows that one already. So a press on its word does nothing. */
  readonly isShown?: boolean;
}

/** What the board gives to a box that has states, as code does on a page that runs. */
export interface Given {
  /** The one that it shows. */
  readonly is: string | undefined;
  readonly states: readonly string[];
  /** Something is always in there. So the box can also show none of its states. */
  readonly canBeNone: boolean;
  /** It stands in a part that is used again. So one chooses its state in that part, and not here. */
  readonly isAgain?: boolean;
}

// --- what a box shows

const boxAt = (tree: Tree, path: string): Box =>
  whole(tree, entryAt(tree, path)?.box ?? { name: "" });
/** Whether a box lies on top of its page. Where it's a part used again, that part can say so. */
export const isOnTop = (tree: Tree, path: string): boolean => boxAt(tree, path).over !== undefined;
/** What is written in the box at this address. Where it always shows a part in one state, that's without all others. */
function allIn(tree: Tree, path: string): readonly Box[] {
  const box = boxAt(tree, path);
  return insideAs(tree, box, asOf(box)).all.map((one) => one.whole);
}

/** The states that the drawing knows, out of what is written in a box. What lies on top can be one, too. */
export const statesIn = (all: readonly Box[]): readonly string[] => [
  ...new Set(all.flatMap(statesOf)),
];
/** What takes room in there, and doesn't lie on top. */
const solidIn = (all: readonly Box[]): readonly Box[] =>
  all.filter(({ over }) => over === undefined);
/** Whether something in there is always to be seen. */
const hasAlways = (all: readonly Box[]): boolean =>
  solidIn(all).some(({ onlyIn }) => onlyIn === undefined);
/** What is in a box so far becomes this once the box can look another way. */
const FIRST = "filled";
/** Gray lines are `many` as well, but nothing is in them. They only keep the room for the rows that are on their way. */
const isRow = ({ many, kind, inside }: Box): boolean =>
  many === true && (kind !== undefined || inside !== undefined);
/** It only says something, such as an error. */
const isMessage = ({ kind, inside }: Box): boolean =>
  speaks(kind) && !isUsed(kind) && inside === undefined;
/**
 * The state that a box shows as long as nobody has chosen one, or none. So whoever comes sees what the box is there for:
 *
 * 1. What was in it before it could look another way.
 * 2. The first state with rows, also below the words for an empty list. Where rows are always there, they are all.
 * 3. When nothing is always there, the first state.
 * 4. Beside something that is always there, two states or more stand for each other, such as "signed in" and "signed
 *    out". So it's the first one, but not one that only says something. That would show an error to everybody.
 * 5. A single one is an addition, such as "That name is taken" in a form. That waits until somebody presses its word.
 */
function usualIn(all: readonly Box[]): string | undefined {
  const solid = solidIn(all);
  const [rows, states] = [solid.filter(isRow), statesIn(solid)];
  if (states.includes(FIRST)) {
    return FIRST;
  }
  if (rows.length > 0 && !hasAlways(rows)) {
    return rows[0] && statesOf(rows[0])[0];
  }
  if (!hasAlways(solid)) {
    return solid[0] && statesOf(solid[0])[0];
  }
  const isAddition = rows.length > 0 || states.length < 2;
  const found = isAddition
    ? undefined
    : solid.find((one) => one.onlyIn !== undefined && !isMessage(one));
  return found && statesOf(found)[0];
}
/** None of them is nothing that one can choose when nothing is always there. */
const shownIn = (all: readonly Box[], { is }: Shown = {}): string | undefined =>
  is === null && hasAlways(all) ? undefined : (is ?? usualIn(all));
/** Which state this box shows to somebody who looks at these. */
export const stateNow = (tree: Tree, states: States, path: string): string | undefined =>
  shownIn(allIn(tree, path), states.get(path));
/** Nothing comes back for a box without states. `all` is what is written in it. */
export function givenFor(all: readonly Box[], shown: Shown = {}): Given | undefined {
  const { is, more = [] } = shown;
  const states = new Set([...statesIn(all), ...more, ...(is ? [is] : [])]);
  return states.size === 0
    ? undefined
    : { is: shownIn(all, shown), states: [...states], canBeNone: hasAlways(all) };
}

/** What a press on the word for a state shows. The one that is shown already goes again, when something is always there. */
export const turnsTo = ({ is, canBeNone }: Given, state: string): string | undefined =>
  state === is && canBeNone ? undefined : state;

// --- what somebody looks at

/** Another state of this box, or none of them. One that no box has yet isn't forgotten for that. */
export function choose(tree: Tree, states: States, path: string, is: string | undefined): States {
  const all = allIn(tree, path);
  const known = statesIn(all);
  const before = givenFor(all, states.get(path))?.states ?? [];
  const more = new Set([...before, ...(is === undefined ? [] : [is])]);
  // Whoever wants none of them only has to say so where one shows by itself.
  const isNone = is === undefined && hasAlways(all) && usualIn(all) !== undefined;
  return keep(
    states,
    path,
    isNone ? null : is,
    [...more].filter((one) => !known.includes(one)),
  );
}
function keep(states: States, path: string, is: Shown["is"], more: readonly string[] = []): States {
  const next = new Map(states);
  if (is === undefined && more.length === 0) {
    next.delete(path);
  } else {
    next.set(path, { ...(is !== undefined && { is }), ...(more.length > 0 && { more }) });
  }
  return next;
}
/**
 * What one has to look at to see this box: the state that it belongs to, and those of all boxes around it and below it.
 * When one sees it already, the same comes back.
 */
export function seeing(tree: Tree, states: States, path: string): States {
  let next = states;
  const paths = [path];
  for (const at of paths) {
    const { onlyIn, over, near = [] } = boxAt(tree, at);
    const [first] = statesOf({ onlyIn });
    const home = around(at);
    if (home === "") {
      continue;
    }
    if (first !== undefined && shownIn(allIn(tree, home), next.get(home)) !== first) {
      next = choose(tree, next, home, first);
    }
    // A menu belongs to its button as well, and stands there.
    const buttons = near.flatMap(({ side, to }) => (wayTo(side) ? to : []));
    const below = (over === undefined ? [] : [over, ...buttons]).map((one) => find(tree, one).path);
    const others = [home, ...below];
    paths.push(...others.filter((one) => !paths.includes(one)));
  }
  return next;
}
/** Which box one would have to look at in another state to see this one, and in which. The outermost of them, if any. */
export function hiddenBy(tree: Tree, states: States, path: string): Turned | undefined {
  const homes = [...seeing(tree, states, path)].flatMap(([home, shown]) =>
    states.get(home) === shown || !shown.is ? [] : [{ path: home, to: shown.is }],
  );
  return homes.sort((one, two) => one.path.length - two.path.length)[0];
}
/** This box, or the nearest one around it that one sees. */
export function nearestSeen(tree: Tree, states: States, path: string): string {
  let at = path;
  while (around(at) !== "" && seeing(tree, states, at) !== states) {
    at = around(at);
  }
  return at;
}
/** What somebody has to do with a box right now, for whoever asks what they still need to know about its states. */
interface Near {
  readonly picked: string | undefined;
  /** They have just gone a step back. */
  readonly isUndone?: boolean;
}
/**
 * Without what nobody needs any more. While somebody has to do with a box, a state in which nothing is stays as well, or
 * they couldn't draw the first box there. It goes once they have selected something else.
 */
export function tidied(tree: Tree, states: States, near: Near): States {
  let next = states;
  for (const [path, { is, more }] of states) {
    const known = statesIn(allIn(tree, path));
    const isKnown = is === null ? known.length > 0 : is !== undefined && known.includes(is);
    const isNeeded = (more ?? !isKnown) ? isNear(tree, path, near) : true;
    if (!isNeeded || entryAt(tree, path) === undefined) {
      next = keep(next, path, isKnown ? is : undefined);
    }
  }
  return next;
}
function isNear(tree: Tree, path: string, { picked, isUndone = false }: Near): boolean {
  const all = allIn(tree, path);
  // Its first state has gone with that step, and everything in it is always there again.
  const isBack = isUndone && statesIn(all).length === 0 && hasAlways(all);
  return !isBack && (picked === undefined || isIn(picked, path));
}
/** The same after boxes have got other addresses. */
export function followed(states: States, to: (path: string) => string): States {
  const isStill = [...states.keys()].every((path) => to(path) === path);
  return isStill ? states : new Map([...states].map(([path, shown]) => [to(path), shown]));
}
/** The same on a page after these changes, which somebody only thinks about. */
export function lookingAfter<Looking extends { readonly states?: States }>(
  looking: Looking,
  changes: readonly Change[],
): Looking {
  if (!looking.states?.size) {
    return looking;
  }
  const states = changes.reduce((all, done) => {
    const moved = ownMoveOf({ says: "", done, back: [] });
    return followed(all, (path) => now(path, moved));
  }, looking.states);
  return { ...looking, states };
}

// --- what it takes to have another one

export interface NewState {
  /** How it's called. */
  readonly state: string;
  readonly changes: readonly Change[];
}
/** What somebody has typed, but small. Whoever types one that is there already means that one. */
export function stateNamed(words: string, known: readonly string[]): string | undefined {
  const state = cleaned(words).toLowerCase();
  return known.find((one) => one.toLowerCase() === state) ?? (state || undefined);
}
/**
 * Whatever is in a box that had no states until now belongs to the first one from here on. So the new one is empty.
 * Nothing comes back when no name can be made of these words.
 */
export function newState(tree: Tree, path: string, words: string): NewState | undefined {
  const all = allIn(tree, path);
  const known = statesIn(all);
  const state = stateNamed(words, known);
  const first = known.length > 0 ? [] : solidIn(all);
  return state === undefined
    ? undefined
    : {
        state,
        changes: first.map(({ name }) => ({
          ...{ do: "set", box: join(path, name) },
          facts: { onlyIn: FIRST },
        })),
      };
}
/** From now on one sees this box in every state of the one around it. */
export const alwaysThere = (box: string): readonly Change[] => [
  { do: "set", box, facts: {}, not: ["onlyIn"] },
];
