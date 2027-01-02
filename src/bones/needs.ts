// What code has to give to a drawing, for running code. The types in draw/needs.ts say the same
// to the compiler, and a test holds the two together.
import { find, whole } from "#bones/address";
import { isPlainName } from "#bones/names";
import { asIn, type Inner, insideAs } from "#bones/shown-as";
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
/** What code gives to a screen, a row or a part, by its address. Worked out once a tree. */
export function needs(tree: Tree, address: string): Needed {
  const entry = find(tree, address);
  const before = worked.get(tree) ?? new Map<string, Needed>();
  worked.set(tree, before);
  const found = before.get(entry.path) ?? buildNeeds(tree, entry);
  before.set(entry.path, found);
  return found;
}

type ChainInfo = readonly [last: Entry, isStart: boolean];
type NeedsCtx = readonly [
  tree: Tree,
  texts: Texts,
  starts: ReadonlySet<string>,
  chains: Map<Entry, ChainInfo>,
  pics: WeakSet<Needed>,
];
type ObjFrame = readonly [
  isObj: true,
  entry: Entry,
  part: Entry,
  isMaybe: boolean,
  as: readonly string[],
  states: readonly string[],
  always: readonly string[] | undefined,
  collected: Needed[],
  parentTarget: Needed[] | undefined,
];
type ShareFrame = [
  isObj: false,
  path: string,
  isMaybe: boolean,
  all: readonly Inner[],
  now: readonly string[],
  at: number,
  target: Needed[],
];
type NeedsFrame = ObjFrame | ShareFrame;

function chainOf(ctx: NeedsCtx, entry: Entry): ChainInfo {
  const [tree, , starts, chains] = ctx;
  const cached = chains.get(entry);
  if (cached) {
    return cached;
  }
  const way: Entry[] = [];
  let one = entry;
  while (one.box.same !== undefined && !chains.has(one)) {
    way.push(one);
    one = find(tree, one.box.same);
  }
  let [last, isStart] = chains.get(one) ?? [one, starts.has(one.path)];
  chains.set(one, [last, isStart]);
  for (let k = way.length - 1; k >= 0; k -= 1) {
    const each = way[k] as Entry;
    isStart = isStart || starts.has(each.path);
    chains.set(each, [last, isStart]);
  }
  return [last, isStart];
}

function pushObject(
  ctx: NeedsCtx,
  stack: NeedsFrame[],
  entry: Entry,
  isMaybe: boolean,
  as: readonly string[],
  always: readonly string[] | undefined,
  parentTarget: Needed[] | undefined,
): void {
  const [part] = chainOf(ctx, entry);
  const { all, now } = insideAs(ctx[0], part.box, as);
  const collected: Needed[] = [];
  stack.push(
    [
      true,
      entry,
      part,
      isMaybe,
      as,
      statesIn(all.map((o) => o.whole)),
      always,
      collected,
      parentTarget,
    ],
    [false, part.path, false, all, now, 0, collected],
  );
}

function finishObject(
  ctx: NeedsCtx,
  [, entry, part, isMaybe, as, states, always, collected]: ObjFrame,
): Needed {
  const [tree, , , , pics] = ctx;
  const inside = named(
    collected.filter((one) => isNeeded(one, pics)),
    part,
    pics,
  );
  const base = alone(ctx, entry, isMaybe, as, states);
  const allPics = inside.every((one) => pics.has(one));
  const empty = base.own.length + base.states.length === 0 && allPics;
  const isPic =
    (base.group === undefined || base.group === "part") &&
    base.own.length + base.states.length === 0 &&
    (inside.length === 0 ? isPicture(base.box) : allPics);
  const isMine =
    base.group === "on top"
      ? whole(tree, entry.box).onlyIn !== undefined
      : base.group === "part" && (base.box.disabled === true || isPic);
  const result: Needed = {
    ...base,
    inside,
    isOptional: isMine && empty,
    ...(always && { always }),
  };
  if (isPic) {
    pics.add(result);
  }
  return result;
}

/** What a box needs together with everything inside it. */
function buildNeeds(tree: Tree, rootEntry: Entry): Needed {
  const ctx: NeedsCtx = [
    tree,
    textsIn(tree),
    new Set(tree.arrows.map(({ from }) => from)),
    new Map(),
    new WeakSet(),
  ];
  let left = MOST;
  const stack: NeedsFrame[] = [];
  pushObject(
    ctx,
    stack,
    rootEntry,
    false,
    asIn(whole(tree, rootEntry.box), []),
    undefined,
    undefined,
  );
  let root: Needed | undefined;
  while (stack.length > 0) {
    const top = stack[stack.length - 1] as NeedsFrame;
    if (top[0]) {
      stack.pop();
      const result = finishObject(ctx, top);
      if (top[8]) {
        top[8].push(result);
      } else {
        root = result;
      }
      continue;
    }
    if (top[5] >= top[3].length || left <= 0) {
      stack.pop();
      continue;
    }
    const one = top[3][top[5]++] as Inner;
    left -= 1;
    const entry = find(tree, `${top[1]}.${one.box.name}`);
    const maybe = top[2] || one.whole.onlyIn !== undefined;
    if (groupOf(one.whole) === undefined) {
      const inner = insideAs(tree, entry.box, one.as);
      const item = alone(ctx, entry, maybe, one.as, statesIn(inner.all.map((k) => k.whole)));
      if (item.own.length + item.states.length === 0 && isPicture(item.box)) {
        ctx[4].add(item);
      }
      top[6].push(item);
      stack.push([false, entry.path, maybe, inner.all, inner.now, 0, top[6]]);
    } else {
      pushObject(ctx, stack, entry, maybe, one.as, top[4].length > 0 ? top[4] : undefined, top[6]);
    }
  }
  return root as Needed;
}

/**
 * Two boxes with one name have their addresses instead. Pictures take no name away from the others: code that knows
 * nothing about them goes on as before.
 */
function named(
  found: readonly Needed[],
  { path }: Entry,
  pics: WeakSet<Needed>,
): readonly Needed[] {
  const [foundCounts, otherCounts] = [new Map<string, number>(), new Map<string, number>()];
  for (const one of found) {
    foundCounts.set(one.key, (foundCounts.get(one.key) ?? 0) + 1);
    if (!pics.has(one)) {
      otherCounts.set(one.key, (otherCounts.get(one.key) ?? 0) + 1);
    }
  }
  const result: Needed[] = [];
  for (const one of found) {
    const isPic = pics.has(one);
    let item = one;
    if ((isPic ? foundCounts : otherCounts).get(one.key) !== 1) {
      item = { ...one, key: one.entry.path.slice(path.length + 1) };
      if (isPic) {
        pics.add(item);
      }
    }
    if (!isPic || (otherCounts.get(item.key) ?? 0) === 0) {
      result.push(item);
    }
  }
  return result;
}
/** What a box needs without the boxes inside it. */
function alone(
  ctx: NeedsCtx,
  entry: Entry,
  isMaybe: boolean,
  as: readonly string[],
  states: readonly string[],
): Needed {
  const [tree, texts] = ctx;
  const [{ box }, isStart] = chainOf(ctx, entry);
  const ownBox = whole(tree, entry.box);
  const group = groupOf(ownBox);
  const needed = {
    key: entry.box.name,
    entry,
    box,
    // An arrow from a whole screen is no press. But a small one inside another page can be pressed.
    own: entry.box.kind === "screen" ? [] : ownOf(ownBox, isStart, texts.said.has(entry.path)),
    // One that is always wrong isn't so because of code.
    ...(texts.wrong.has(entry.path) && !as.includes(WRONG) && { canBeWrong: true as const }),
    states,
    isMaybe,
    ...(group && { group }),
    inside: [],
  };
  return {
    ...needed,
    isOptional:
      (box.disabled === true || isPicture(box)) && needed.own.length + states.length === 0,
  };
}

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
  const stack: Box[] = [...tree.boxes];
  for (let box = stack.pop(); box; box = stack.pop()) {
    if (box.for !== undefined) {
      (isMistake(box) ? wrong : said).add(box.for);
    }
    if (box.inside) {
      for (const kid of box.inside) {
        stack.push(kid);
      }
    }
  }
  known.set(tree, { said, wrong });
  return { said, wrong };
}

/** One that holds other boxes only puts them in order. */
const isPicture = ({ kind, inside = [] }: Box): boolean =>
  kind === "picture" && inside.length === 0;
/** Whether there is nothing that code has to give. */
const isEmpty = (
  { own, states, inside }: Pick<Needed, "own" | "states" | "inside">,
  picturesOnly: WeakSet<Needed>,
): boolean => own.length + states.length === 0 && inside.every((one) => picturesOnly.has(one));
/** Rows always have something to say, and so has what lies on top: whether it's there, or how it closes. */
const isNeeded = (needed: Needed, picturesOnly: WeakSet<Needed>): boolean =>
  !isEmpty(needed, picturesOnly) ||
  needed.isOptional ||
  needed.group === "rows" ||
  needed.group === "on top";
