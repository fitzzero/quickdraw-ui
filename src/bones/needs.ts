// What code has to give to a drawing, for running code. The types in draw/needs.ts say the same
// to the compiler, and a test holds the two together.
import { find } from "#bones/address";
import { type Box, type Entry, isUsed, type Kind, type Tree } from "#bones/tree";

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
  /** Only a state shows it, so its value may be `undefined`. */
  readonly isMaybe: boolean;
  /** Code can leave it out: it lies over something, a state shows it, and it needs nothing. */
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
  const found = before.get(entry.path) ?? inObject(tree, entry, false);
  before.set(entry.path, found);
  return found;
}

/** What a box needs together with everything inside it. */
function inObject(tree: Tree, entry: Entry, isMaybe: boolean): Needed {
  const part = parts(tree, entry).at(-1) ?? entry;
  const found = shared(tree, part, false).filter(isNeeded);
  const names = found.map(({ key }) => key);
  const inside = found.map((one) =>
    names.indexOf(one.key) === names.lastIndexOf(one.key)
      ? one
      : { ...one, key: one.entry.path.slice(part.path.length + 1) },
  );
  const needed = { ...alone(tree, entry, isMaybe), inside };
  const isOptional = entry.box.onlyIn !== undefined && needed.group === "on top" && isEmpty(needed);
  return { ...needed, isOptional };
}
/** What the boxes inside another one put into the object around them, however deep they are. */
function shared(tree: Tree, { box, path }: Entry, isMaybe: boolean): readonly Needed[] {
  return (box.inside ?? []).flatMap(({ name, onlyIn }) => {
    const entry = find(tree, `${path}.${name}`);
    const maybe = isMaybe || onlyIn !== undefined;
    return groupOf(entry.box) === undefined
      ? [alone(tree, entry, maybe), ...shared(tree, entry, maybe)]
      : [inObject(tree, entry, maybe)];
  });
}
/** What a box needs without the boxes inside it. */
function alone(tree: Tree, entry: Entry, isMaybe: boolean): Needed {
  const all = parts(tree, entry);
  const { box } = all.at(-1) ?? entry;
  const isStart = all.some(({ path }) => tree.arrows.some(({ from }) => from === path));
  const states = new Set((box.inside ?? []).flatMap(({ onlyIn }) => onlyIn ?? []));
  const group = groupOf(entry.box);
  return {
    key: entry.box.name,
    entry,
    box,
    // An arrow from a whole screen is no press. But a small one inside another page can be pressed.
    own: entry.box.kind === "screen" ? [] : ownOf(box, isStart),
    states: [...states],
    isMaybe,
    isOptional: false,
    ...(group && { group }),
    inside: [],
  };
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
/** Any other box can be pressed when an arrow starts from it. Words that aren't drawn come from code. */
function ownOf({ kind, words }: Box, isStart: boolean): readonly Own[] {
  const own = (kind && USED[kind]) ?? (isStart ? ["onPress"] : []);
  const speaks = isUsed(kind) || kind === "title" || kind === "text";
  return speaks && words === undefined ? [...own, "says"] : own;
}

const isEmpty = ({ own, states, inside }: Needed): boolean =>
  own.length + states.length + inside.length === 0;
/** Rows always have something to say, and so has what lies on top: whether it's there, or how it closes. */
const isNeeded = (needed: Needed): boolean =>
  !isEmpty(needed) || needed.group === "rows" || needed.group === "on top";
