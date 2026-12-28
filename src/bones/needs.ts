// What code has to give to a drawing, for running code. The types in draw/needs.ts say the same
// to the compiler, and a test holds the two together.
import { find, whole } from "#bones/address";
import { asIn, insideAs, statesOfAll } from "#bones/shown-as";
import { type Box, type Entry, type Kind, speaks, type Tree } from "#bones/tree";

/** A value that a box needs itself, under the name that `fill` gives it. */
export type Own = "says" | "onPress" | "to" | "value" | "onType" | "on" | "onToggle";

/** What code gives to one box. */
export interface Needed {
  /** Its name, or its address in the object when another box there has the same name. */
  readonly key: string;
  readonly entry: Entry;
  /** What it is: the box itself, or the part it repeats. */
  readonly box: Box;
  /**
   * A single one stands alone. With others, a state or boxes beside it, all stand in an object.
   * What isn't in here, because it can always be there: an `onPress` for a row, and an `onClose`
   * for whatever lies over something.
   */
  readonly own: readonly Own[];
  /** The states that the boxes in it know. Code says as `is` which one it's in. */
  readonly states: readonly string[];
  /** The states in which one always sees the box around it here. Nobody asks code for those. */
  readonly around?: readonly string[];
  /** Only a state shows it, so its value may be `undefined`. */
  readonly isMaybe: boolean;
  /**
   * Code can leave it out, because it needs nothing: it lies over something and a state shows it, or nobody can use
   * it. When code gives something to that one all the same, somebody can. A picture shows a cross until code gives it
   * another one, so that can be left out as well.
   */
  readonly isOptional: boolean;
  /** Why it has an object of its own. The other boxes share the one around them. */
  readonly group?: "rows" | "part" | "on top";
  /** What the boxes in its object need. */
  readonly inside: readonly Needed[];
}

const known = new WeakMap<Tree, Map<string, Needed>>();

/** What code gives to a screen, a row or a part, by its address. Worked out once a tree. */
export function needs(tree: Tree, address: string): Needed {
  const entry = find(tree, address);
  const before = known.get(tree) ?? new Map<string, Needed>();
  known.set(tree, before);
  const found =
    before.get(entry.path) ?? inObject(tree, entry, false, asIn(whole(tree, entry.box), []));
  before.set(entry.path, found);
  return found;
}

/** What a box needs together with everything inside it. `as` says which states count there, whatever code says. */
function inObject(tree: Tree, entry: Entry, isMaybe: boolean, as: readonly string[]): Needed {
  const part = parts(tree, entry).at(-1) ?? entry;
  const inside = named(shared(tree, part, false, as).filter(isNeeded), part);
  const needed = { ...alone(tree, entry, isMaybe, as), inside };
  const { group, box } = needed;
  const isMine =
    group === "on top"
      ? whole(tree, entry.box).onlyIn !== undefined
      : group === "part" && (box.disabled === true || isPictures(needed));
  return { ...needed, isOptional: isMine && isEmpty(needed) };
}
/**
 * Two boxes with one name have their addresses instead. Pictures take no name away from the others: code that knows
 * nothing about them goes on as before.
 */
function named(found: readonly Needed[], { path }: Entry): readonly Needed[] {
  const count = (all: readonly Needed[], name: string): number =>
    all.filter(({ key }) => key === name).length;
  const others = found.filter((one) => !isPictures(one));
  const all = found.map((one) =>
    count(isPictures(one) ? found : others, one.key) === 1
      ? one
      : { ...one, key: one.entry.path.slice(path.length + 1) },
  );
  return all.filter((one) => !isPictures(one) || count(others, one.key) === 0);
}
/** What the boxes inside another one put into the object around them, however deep they are. */
function shared(
  tree: Tree,
  { box, path }: Entry,
  isMaybe: boolean,
  as: readonly string[],
): readonly Needed[] {
  const { all: inside, isSet } = insideAs(tree, box, as);
  return inside.flatMap(({ box: kid, whole: all }) => {
    const entry = find(tree, `${path}.${kid.name}`);
    const maybe = isMaybe || all.onlyIn !== undefined;
    const own = asIn(all, as);
    return groupOf(all) === undefined
      ? [alone(tree, entry, maybe, own), ...shared(tree, entry, maybe, own)]
      : [{ ...inObject(tree, entry, maybe, own), ...(isSet && { around: as }) }];
  });
}
/** What a box needs without the boxes inside it. */
function alone(tree: Tree, entry: Entry, isMaybe: boolean, as: readonly string[]): Needed {
  const all = parts(tree, entry);
  const { box } = all.at(-1) ?? entry;
  const isStart = all.some(({ path }) => tree.arrows.some(({ from }) => from === path));
  const group = groupOf(whole(tree, entry.box));
  const needed = {
    key: entry.box.name,
    entry,
    box,
    // An arrow from a whole screen is no press. But a small one inside another page can be pressed.
    own: entry.box.kind === "screen" ? [] : ownOf(box, isStart),
    states: statesOfAll(insideAs(tree, box, as).all),
    isMaybe,
    ...(group && { group }),
    inside: [],
  };
  return { ...needed, isOptional: (box.disabled === true || isPicture(box)) && isEmpty(needed) };
}

/** The box, and the part it repeats, which can repeat another one. The last one is drawn. */
const parts = (tree: Tree, entry: Entry): readonly Entry[] =>
  entry.box.same === undefined ? [entry] : [entry, ...parts(tree, find(tree, entry.box.same))];

function groupOf({ many, over, same }: Box): Needed["group"] {
  if (many) {
    return "rows";
  }
  if (over !== undefined) {
    return "on top";
  }
  return same === undefined ? undefined : "part";
}

const USED: Readonly<Partial<Record<Kind, readonly Own[]>>> = {
  button: ["onPress"],
  link: ["to"],
  field: ["value", "onType"],
  toggle: ["on", "onToggle"],
};
/**
 * Any other box can be pressed when an arrow starts from it. Words that aren't drawn come from code, and so do those that
 * are only an example.
 */
function ownOf({ kind, words, example, disabled }: Box, isStart: boolean): readonly Own[] {
  const own = disabled ? [] : ((kind && USED[kind]) ?? (isStart ? ["onPress"] : []));
  return speaks(kind) && (words === undefined || example) ? [...own, "says"] : own;
}

/** One that holds other boxes only puts them in order. */
const isPicture = ({ kind, inside = [] }: Box): boolean =>
  kind === "picture" && inside.length === 0;
/** Whether it's a picture, or a part with nothing but pictures in it. Code doesn't have to know about those. */
const isPictures = ({ own, states, group = "part", box, inside }: Needed): boolean =>
  group === "part" &&
  own.length + states.length === 0 &&
  (inside.length === 0 ? isPicture(box) : inside.every(isPictures));
/** Whether there is nothing that code has to give. */
const isEmpty = ({ own, states, inside }: Pick<Needed, "own" | "states" | "inside">): boolean =>
  own.length + states.length === 0 && inside.every(isPictures);
/** Rows always have something to say, and so has what lies on top: whether it's there, or how it closes. */
const isNeeded = (needed: Needed): boolean =>
  !isEmpty(needed) || needed.isOptional || needed.group === "rows" || needed.group === "on top";
