// What code has to give to a drawing, for running code. The types in draw/needs.ts say the same
// to the compiler, and a test holds the two together.
import { find, whole } from "#bones/address";
import { isPlainName } from "#bones/names";
import { asIn, insideAs } from "#bones/shown-as";
import { filesOf } from "#bones/takes";
import {
  type Box,
  type Entry,
  isMistake,
  isOpenChoice,
  type Kind,
  speaks,
  statesIn,
  type Tree,
  WRONG,
} from "#bones/tree";

/** A value that a box needs itself, under the name that `fill` gives it. */
export type Own =
  | "says"
  | "onPress"
  | "to"
  | ("value" | "onType")
  | "onFiles"
  | ("options" | "onChoose")
  | ("on" | "onToggle");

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
  readonly always?: readonly string[];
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
  /** For a field: the drawing has words for what can be wrong with it. Code says as `wrong` that it is, and what. */
  readonly canBeWrong?: true;
  /** What the boxes in its object need. */
  readonly inside: readonly Needed[];
}

const worked = new WeakMap<Tree, Map<string, Needed>>();
/** So many boxes are looked at, as on a page that is laid out. More are only there when a part shows a part, again and again. */
const MOST = 20_000;
/** How many of them are left. */
interface Room {
  left: number;
}

/** What code gives to a screen, a row or a part, by its address. Worked out once a tree. */
export function needs(tree: Tree, address: string): Needed {
  const entry = find(tree, address);
  const before = worked.get(tree) ?? new Map<string, Needed>();
  worked.set(tree, before);
  const start = { as: asIn(whole(tree, entry.box), []), room: { left: MOST } };
  const found = before.get(entry.path) ?? inObject(tree, entry, false, start);
  before.set(entry.path, found);
  return found;
}

/** What counts in a box: the states in which one always sees it, whatever code says, and how many boxes are left. */
interface Around {
  readonly as: readonly string[];
  readonly room: Room;
}
/** What a box needs together with everything inside it. */
function inObject(tree: Tree, entry: Entry, isMaybe: boolean, around: Around): Needed {
  const part = parts(tree, entry).at(-1) ?? entry;
  const inside = named(shared(tree, part, false, around).filter(isNeeded), part);
  const needed = { ...alone(tree, entry, isMaybe, around), inside };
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
  { as, room }: Around,
): readonly Needed[] {
  const { all, now } = insideAs(tree, box, as);
  return all.flatMap(({ box: kid, whole: own, as: inner }) => {
    if (room.left <= 0) {
      return [];
    }
    room.left -= 1;
    const entry = find(tree, `${path}.${kid.name}`);
    const maybe = isMaybe || own.onlyIn !== undefined;
    const around = { as: inner, room };
    return groupOf(own) === undefined
      ? [alone(tree, entry, maybe, around), ...shared(tree, entry, maybe, around)]
      : [{ ...inObject(tree, entry, maybe, around), ...(now.length > 0 && { always: now }) }];
  });
}
/** What a box needs without the boxes inside it. */
function alone(tree: Tree, entry: Entry, isMaybe: boolean, { as }: Around): Needed {
  const all = parts(tree, entry);
  const { box } = all.at(-1) ?? entry;
  const isStart = all.some(({ path }) => tree.arrows.some(({ from }) => from === path));
  const group = groupOf(whole(tree, entry.box));
  const needed = {
    key: entry.box.name,
    entry,
    box,
    // An arrow from a whole screen is no press. But a small one inside another page can be pressed.
    own:
      entry.box.kind === "screen"
        ? []
        : ownOf(whole(tree, entry.box), isStart, hasText(tree, entry)),
    // One that is always wrong isn't so because of code.
    ...(textsIn(tree).wrong.has(entry.path) &&
      !as.includes(WRONG) && { canBeWrong: true as const }),
    states: statesIn(insideAs(tree, box, as).all.map((one) => one.whole)),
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
  choice: ["value", "options", "onChoose"],
  toggle: ["on", "onToggle"],
  tick: ["on", "onToggle"],
  slider: ["value", "onChoose"],
};
/**
 * Any other box can be pressed when an arrow starts from it. Words that aren't drawn come from code, and so do those that
 * are only an example. What is wrong with a field, code says there. And one that has a text says what it's for by that. A slider shows
 * no words, and an open choice only those of its options. So they are called like their box, when its name says what it's for.
 */
function ownOf(box: Box, isStart: boolean, hasLabel: boolean): readonly Own[] {
  const { name, kind, takes, words, example, disabled } = box;
  // Nobody types into a field for files, and it shows none of them.
  const used = filesOf(takes) ? (["onFiles"] as const) : kind && USED[kind];
  const own = disabled ? [] : (used ?? (isStart ? ["onPress"] : []));
  const isSlider = kind === "slider";
  const isNamed = (isOpenChoice(box) || isSlider) && !isPlainName(name);
  const isSaid = (words !== undefined && !example) || hasLabel || isMistake(box) || isNamed;
  return (speaks(kind) || isSlider) && !isSaid ? [...own, "says"] : own;
}
/**
 * The addresses of all fields, choices, sliders and switches that have a text, such as a label, and of those that have one for what
 * can be wrong.
 */
interface Texts {
  readonly said: ReadonlySet<string>;
  readonly wrong: ReadonlySet<string>;
}
const known = new WeakMap<Tree, Texts>();
function textsIn(tree: Tree): Texts {
  const before = known.get(tree);
  if (before) {
    return before;
  }
  const [said, wrong] = [new Set<string>(), new Set<string>()];
  const walk = (box: Box): void => {
    if (box.for !== undefined) {
      (isMistake(box) ? wrong : said).add(box.for);
    }
    box.inside?.forEach(walk);
  };
  tree.boxes.forEach(walk);
  known.set(tree, { said, wrong });
  return { said, wrong };
}
const hasText = (tree: Tree, { path }: Entry): boolean => textsIn(tree).said.has(path);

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
