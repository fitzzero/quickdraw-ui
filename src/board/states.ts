// What a box can look like: one of several states, such as "filled", "loading" and "empty". The drawing says of each
// box in there whether it's only there in one of them. Which state somebody looks at is their own view, and stands in
// no drawing. These functions change nothing by themselves: they say what one looks at then, and which changes it takes.
import { now } from "#board/follow";
import { ownMoveOf } from "#board/since";
import type { Change } from "#bones/act";
import { around, entryAt, find, isIn, join, whole } from "#bones/address";
import { statesBeside } from "#bones/beside-field";
import { cleaned } from "#bones/names";
import { asIn, heldIn, insideAs, insteadOf, neededFor, statesWithin } from "#bones/shown-as";
import {
  asOf,
  type Box,
  type Facts,
  isMistake,
  isSame,
  isUsed,
  packedStates,
  speaks,
  statesIn,
  statesOf,
  statesWith,
  type Tree,
  WRONG,
} from "#bones/tree";
import { wayTo } from "#engine/nodes";

export { statesFrom } from "#bones/fields";

/** What somebody looks at in one box. */
export interface Shown {
  /** The state that they have chosen, or `null` for none of them. Without either, the box shows its usual one. */
  readonly is?: string | null;
  /** The others that hold as well. Without this, it's what the boxes in there need beside that one. */
  readonly with?: readonly string[];
  /** States in which nobody has drawn anything yet. Only this window knows them. */
  readonly more?: readonly string[];
}
/**
 * The same for all boxes, by their addresses. What stands in a part used again has the address that it has in that part. But a field that
 * can be wrong has its own address.
 */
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
  /** Those that hold as well, because something in there needs both. */
  readonly with?: readonly string[];
  readonly states: readonly string[];
  /** Something is always in there. So the box can also show none of its states. */
  readonly canBeNone: boolean;
  /** It stands in a part that is used again. So one chooses its state in that part, and not here. */
  readonly isAgain?: boolean;
  /** For a field: something is wrong with it right now. Code says it by the same word. */
  readonly wrong?: true;
}

// --- what a box shows

const boxAt = (tree: Tree, path: string): Box =>
  whole(tree, entryAt(tree, path)?.box ?? { name: "" });
/** Whether a box lies on top of its page. Where it's a part used again, that part can say so. */
export const isOnTop = (tree: Tree, path: string): boolean => boxAt(tree, path).over !== undefined;
/**
 * What is written in the box at this address. And when it's a field, what can be wrong with it. Where it always shows a part in the same
 * state, all that is there instead of that one is away, and nobody has to choose anything.
 */
function allIn(tree: Tree, path: string): readonly Box[] {
  const box = boxAt(tree, path);
  const as = asOf(box);
  const faults = as.includes(WRONG) ? [] : statesBeside(tree, path);
  return [...insideAs(tree, box, as).all.map((one) => one.whole), ...faults];
}
/**
 * Whether one sees that something is wrong with the field at this address. The drawing can say that it always is: of the field, or of
 * what is around it, and then `as` has those states.
 */
export const isSeenWrong = (
  tree: Tree,
  states: States,
  path: string,
  as: readonly string[] = [],
): boolean =>
  asIn(boxAt(tree, path), as).includes(WRONG) || statesNow(tree, states, path).includes(WRONG);

/** What is really drawn in there, without the empty boxes that stand for a field's mistake. */
const drawnIn = (all: readonly Box[]): readonly Box[] => all.filter(({ name }) => name !== "");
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
  const solid = solidIn(drawnIn(all));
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
/** All that hold at once: that one, and whatever it takes beside it. */
function holdingIn(all: readonly Box[], shown: Shown = {}): readonly string[] {
  const is = shownIn(all, shown);
  if (is === undefined || !shown.with) {
    return is === undefined ? [] : statesWith(all, is);
  }
  // Somebody can have called one of them something else since.
  return statesIn(all).filter((one) => one === is || shown.with?.includes(one));
}
/** Which states this box shows to somebody who looks at these. Mostly it's one, or none. */
export const statesNow = (tree: Tree, states: States, path: string): readonly string[] =>
  holdingIn(allIn(tree, path), states.get(path));
/** Nothing comes back for a box without states. `all` is what is written in it. */
export function givenFor(all: readonly Box[], shown: Shown = {}): Given | undefined {
  const { is, more = [] } = shown;
  const states = new Set([...statesIn(all), ...more, ...(is ? [is] : [])]);
  if (states.size === 0) {
    return undefined;
  }
  const own = shownIn(all, shown);
  const others = holdingIn(all, shown).filter((one) => one !== own);
  return {
    is: own,
    ...(others.length > 0 && { with: others }),
    ...{ states: [...states], canBeNone: hasAlways(all) },
  };
}
type Held = Partial<Pick<Given, "is" | "with">>;
/** Whether a box is in this state now, alone or beside another one. */
export const hasState = ({ is, with: others = [] }: Held, state: string): boolean =>
  state === is || others.includes(state);
/** Whether all states hold that something in it needs. What needs none is always there. */
export const isThereIn = (held: Held, box: Box): boolean =>
  statesOf(box).every((state) => hasState(held, state));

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
  const unknown = [...more].filter((one) => !known.includes(one));
  return keep(states, path, { is: isNone ? null : is, more: unknown });
}
/** The same for all of these at once. Where one of them brings the others along anyway, it's enough to say that one. */
export function chooseAll(
  tree: Tree,
  states: States,
  path: string,
  all: readonly string[],
): States {
  const inside = allIn(tree, path);
  const wanted = statesIn(inside).filter((one) => all.includes(one));
  const own = [...wanted].reverse().find((one) => isSame(statesWith(inside, one), wanted));
  const next = choose(tree, states, path, own ?? all.at(-1));
  const { is, more } = next.get(path) ?? {};
  const others = wanted.filter((one) => one !== is);
  return own === undefined && others.length > 0
    ? keep(next, path, { is, with: others, more })
    : next;
}
function keep(
  states: States,
  path: string,
  { is, with: others, more = [] }: { readonly [Name in keyof Shown]: Shown[Name] | undefined },
): States {
  const next = new Map(states);
  if (is === undefined && more.length === 0) {
    next.delete(path);
  } else {
    next.set(path, {
      ...(is !== undefined && { is }),
      ...(is && others && { with: others }),
      ...(more.length > 0 && { more }),
    });
  }
  return next;
}
/**
 * What one has to look at to see this box: the state that it belongs to, and those of all boxes around it and below it.
 * When one sees it already, the same comes back. `isSet` says which of them are always as the page shows them, whatever one looks at, also
 * of a field that is always wrong there.
 */
export function seeing(
  tree: Tree,
  states: States,
  path: string,
  isSet: (home: string) => boolean = () => false,
): States {
  let next = states;
  const paths = [path];
  for (const at of paths) {
    const box = boxAt(tree, at);
    const { over, near = [], for: field = "" } = box;
    const needed = statesOf(box);
    const home = around(at);
    if (home === "") {
      continue;
    }
    if (isMistake(box) && !isSet(field) && !isSeenWrong(tree, next, field)) {
      next = choose(tree, next, field, WRONG);
    }
    const holding = needed.length === 0 || isSet(home) ? needed : statesNow(tree, next, home);
    if (needed.some((one) => !holding.includes(one))) {
      next = chooseAll(tree, next, home, needed);
    }
    // A menu belongs to its button as well, and stands there.
    const buttons = near.flatMap(({ side, to }) => (wayTo(side) ? to : []));
    const below = (over === undefined ? [] : [over, ...buttons]).map((one) => find(tree, one).path);
    const others = [home, ...below, ...(isMistake(box) ? [field] : [])];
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
  for (const [path, { is, with: others, more }] of states) {
    const known = statesIn(allIn(tree, path));
    const isKnown = is === null ? known.length > 0 : is !== undefined && known.includes(is);
    const isNeeded = (more ?? !isKnown) ? isNear(tree, path, near) : true;
    if (!isNeeded || entryAt(tree, path) === undefined) {
      next = keep(next, path, isKnown ? { is, with: others } : {});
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

// --- in which states a box always shows its part

/** A state of the part that a box shows. */
export interface InState {
  readonly state: string;
  /** It always holds here, somewhere in the part: because the box says so, or because something in there needs it. */
  readonly isOn: boolean;
  /** Nobody draws it any more, or nobody has yet. So one sees nothing of it. */
  readonly isLost: boolean;
}
/** All that the part knows, and whatever the box says besides. Nothing comes back when that's none at all. */
export function inStates(tree: Tree, box: Box): readonly InState[] | undefined {
  if (box.same === undefined) {
    return undefined;
  }
  const [known, held] = [statesWithin(tree, box), heldIn(tree, box, asOf(box))];
  const all = [...new Set([...known, ...held])].map((state) => ({
    ...{ state, isOn: held.includes(state), isLost: !known.has(state) },
  }));
  return all.length === 0 ? undefined : all;
}
/** Those that are said there once somebody has pressed on this one. */
export function pressedIn(tree: Tree, box: Box, state: string): Facts["as"] {
  const held = heldIn(tree, box, asOf(box));
  return packedStates(
    held.includes(state) ? withoutIt(tree, box, held, state) : withIt(tree, box, asOf(box), state),
  );
}
/** It takes the place of whatever one sees instead of it. And what it needs beside it does the same. */
function withIt(tree: Tree, box: Box, as: readonly string[], state: string): readonly string[] {
  const without = (all: readonly string[], one: string): readonly string[] => {
    const instead = insteadOf(tree, box, one);
    return all.filter((other) => !instead.includes(other));
  };
  const others = without(as, state);
  const needed = neededFor(tree, box, state, others);
  return [...needed.reduce((all, one) => [...without(all, one), one], others), state];
}
/** All others stay that can be there without it. One of them can need another one for that, so those that stay already count. */
function withoutIt(
  tree: Tree,
  box: Box,
  held: readonly string[],
  state: string,
  left: readonly string[] = [],
): readonly string[] {
  const more = held.filter((one) => !heldIn(tree, box, [...left, one]).includes(state));
  return more.length > left.length ? withoutIt(tree, box, held, state, more) : more;
}
/** From now on one always sees the part in these states there. Without any, the app says it. */
export function showsAs(tree: Tree, path: string, as: Facts["as"]): readonly Change[] {
  const own = as === undefined ? { facts: {}, not: ["as"] as const } : { facts: { as } };
  const isSo = isSame(entryAt(tree, path)?.box.as, as);
  return isSo ? [] : [{ do: "set", box: path, ...own }];
}
