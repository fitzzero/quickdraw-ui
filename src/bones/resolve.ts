// Puts a drawing in order that somebody has just written: every address becomes whole. What
// can't be is left out and listed, all of it at once. No box moves.
import { isIn, seek } from "#bones/address";
import { isOneLine, wrongName, wrongState } from "#bones/names";
import { sitsAt } from "#bones/place";
import { type Arrow, type Box, type Entry, entries, isUsed, type Tree } from "#bones/tree";

export interface Wrong {
  /** The address of the box with the mistake. */
  readonly box: string;
  readonly what: string;
}
/** A drawing in order, and what had to be left out for that. */
export interface Read {
  readonly tree: Tree;
  readonly wrong: readonly Wrong[];
}
type Fail = (box: string, what: string) => undefined;

/** A tree in order comes back as the same object. */
export function resolve(raw: Tree): Read {
  const wrong: Wrong[] = [];
  const fail: Fail = (box, what) => {
    wrong.push({ box, what });
  };
  const boxes = sound(raw.boxes, "", fail);
  // From here on no two boxes have the same address, so they can be looked up.
  const tree = boxes === raw.boxes ? raw : { ...raw, boxes };
  const whole = new Map(entries(tree).map((entry) => [entry.path, wholeBox(tree, entry, fail)]));
  const next = {
    boxes: swap(boxes, "", whole),
    arrows: keep(
      raw.arrows.flatMap((arrow) => wholeArrow(tree, arrow, fail) ?? []),
      raw.arrows,
    ),
  };
  const isSame = next.boxes === raw.boxes && next.arrows === raw.arrows;
  return { tree: isSame ? raw : next, wrong };
}

/** The old list when the new one holds the same things, so whoever compares sees no change. */
const keep = <T>(next: readonly T[], old: readonly T[]): readonly T[] =>
  next.length === old.length && next.every((one, at) => one === old[at]) ? old : next;

type Changed = { readonly [F in keyof Box]?: Box[F] | undefined };
/** The box with other facts, or the same object when none changes. `undefined` takes one away. */
function withFacts(box: Box, facts: Changed): Box {
  if (Object.entries(facts).every(([fact, value]) => box[fact as keyof Box] === value)) {
    return box;
  }
  const next = Object.entries({ ...box, ...facts }).filter(([, value]) => value !== undefined);
  return Object.fromEntries(next) as unknown as Box;
}

/** The boxes that can stand, each without the facts that can't be. */
function sound(boxes: readonly Box[], before: string, fail: Fail, around?: Box): readonly Box[] {
  const names = new Map<string, string>();
  const next = boxes.flatMap((box) => {
    const path = before + box.name;
    // Names that differ only in capitals would get mixed up.
    const twin = names.get(box.name.toLowerCase());
    const what =
      twin === undefined
        ? wrongName(box.name)
        : `"${twin}" is already there, give one of them another name`;
    if (what !== undefined) {
      fail(path, what);
      return [];
    }
    names.set(box.name.toLowerCase(), box.name);
    let own = box;
    for (const [why, without] of wrongFacts(box, around)) {
      fail(path, why);
      own = withFacts(own, without);
    }
    const inside = sound(box.inside ?? [], `${path}.`, fail, box);
    return [withFacts(own, { inside: inside.length === 0 ? undefined : inside })];
  });
  return keep(next, boxes);
}

type Mistake = readonly [why: string, without: Changed];
/** What can't be, and the facts that have to go. A box at the top has none around it. */
function* wrongFacts(box: Box, around: Box | undefined): Generator<Mistake> {
  const { name, kind, words, row, inside = [], same, onlyIn } = box;
  yield* wrongSizes(box);
  yield* wrongRest(box, around);
  const state = onlyIn === undefined ? undefined : wrongState(onlyIn);
  if (state !== undefined) {
    yield [state, { onlyIn: undefined }];
  }
  if (kind === "screen" && around) {
    yield [
      `"${name}" is a screen, so it can't stand inside another box`,
      { kind: undefined, words: undefined },
    ];
  }
  const without = kind === undefined ? { words: undefined } : {};
  if (same !== undefined && (kind ?? words ?? row ?? inside[0]) !== undefined) {
    yield [
      `"${name}" is a part used again, so it can't hold anything of its own`,
      { same: undefined, ...without },
    ];
  } else if (kind === undefined && words !== undefined) {
    yield [`"${name}" says something, so it needs a kind, such as text or button`, without];
  }
  const empty = wrongWords(box, words);
  if (empty !== undefined) {
    yield [empty, { words: undefined }];
  }
}
/** Why these can't be the words of a box, if they can't. They stand in the drawing, or come from code. */
export const wrongWords = ({ kind }: Box, words: unknown): string | undefined =>
  isUsed(kind) && typeof words === "string" && words.trim() === ""
    ? `a ${kind} needs words, because not everybody can see it`
    : undefined;
/** `rest` already says how big a box is in one direction. So nothing else can say it there. */
function* wrongRest(box: Box, around: Box | undefined): Generator<Mistake> {
  const why = box.rest && around ? whyNoRest(box, around) : undefined;
  if (why !== undefined) {
    yield [`"${box.name}" can't take the rest${why}`, { rest: undefined }];
  }
}
function whyNoRest({ wide, high, at }: Box, { row, scrolls }: Box): string | undefined {
  if (scrolls) {
    return ": in a box that scrolls, there is no end to the room";
  }
  const [way, size, word] = row ? ([0, wide, "wide"] as const) : ([1, high, "high"] as const);
  if (size !== undefined) {
    return ` and be ${size} ${word}`;
  }
  return sitsAt(at, way) === "fill"
    ? undefined
    : ` and sit at the ${at}: it's as ${word} as all the room there is`;
}
/** Every number is a whole one above 0. Which way it goes, a word says. */
function* wrongSizes({ wide, high, thick, turned, near = [] }: Box): Generator<Mistake> {
  const sizes: readonly (readonly [word: string, without: Changed, size: number | undefined])[] = [
    ["wide", { wide: undefined }, wide],
    ["high", { high: undefined }, high],
    ["thick", { thick: undefined }, thick],
    ["turned", { turned: undefined }, turned === undefined ? undefined : Math.abs(turned)],
    ...near.map(({ side, by }) => [side, { near: undefined }, by] as const),
  ];
  for (const [word, without, size] of sizes) {
    const why = size === undefined ? undefined : wrongSize(word, size);
    if (why !== undefined) {
      yield [why, without];
    }
  }
}
export const wrongSize = (word: string, size: number): string | undefined =>
  Number.isInteger(size) && size > 0
    ? undefined
    : `${word} wants a whole number above 0, not ${size}`;

/** The box with whole addresses, without those that can't be. */
function wholeBox(tree: Tree, entry: Entry, fail: Fail): Box {
  const { box, path } = entry;
  const whole = (
    address: string | undefined,
    wrong: (tree: Tree, entry: Entry, other: Entry) => string | undefined = () => undefined,
  ): string | undefined => {
    if (address === undefined) {
      return undefined;
    }
    const other = seek(tree, address);
    if (typeof other === "string") {
      return fail(path, other);
    }
    const why = other === entry ? `no other box is called "${address}"` : wrong(tree, entry, other);
    return why === undefined ? other.path : fail(path, why);
  };
  const near = box.near?.flatMap((one) => {
    const to = whole(one.to, wrongNear);
    return to === undefined ? [] : [to === one.to ? one : { ...one, to }];
  });
  return withFacts(box, {
    over: whole(box.over, wrongOver),
    near: near?.length ? keep(near, box.near ?? []) : undefined,
    same: whole(box.same, wrongSame),
  });
}

/** Whether both are never on one page. A box at the top stands on a page of its own, or on the board. */
function isElsewhere({ path, parent }: Entry, other: Entry): boolean {
  const [screen = path] = path.split(".", 1);
  return parent !== undefined && !isIn(other.path, screen);
}

/** Why a box can't lie over this other one, if it can't. */
function wrongOver(tree: Tree, entry: Entry, over: Entry): string | undefined {
  const { name } = entry.box;
  if (isElsewhere(entry, over)) {
    return `"${name}" can't lie over a box of another screen`;
  }
  return restsOn(tree, over, entry) ? `"${name}" can't lie over itself` : undefined;
}

export const IS_INSIDE =
  "a box can't stand beside, behind or in front of the one it's inside of. To cover it, say over";
/** Why a box can't get its place from this other one, if it can't. */
function wrongNear(tree: Tree, entry: Entry, other: Entry): string | undefined {
  const { name } = entry.box;
  if (isIn(entry.path, other.path)) {
    return IS_INSIDE;
  }
  if (isElsewhere(entry, other)) {
    return `"${name}" can't stand beside a box of another screen`;
  }
  return restsOn(tree, other, entry) ? `"${name}" can't get its place from itself` : undefined;
}

/** Whether a box gets its place from this other one: it stands in it, lies over it or stands beside it. */
function restsOn(tree: Tree, entry: Entry, other: Entry, seen = new Set<Entry>()): boolean {
  if (entry === other) {
    return true;
  }
  if (seen.has(entry)) {
    return false;
  }
  seen.add(entry);
  const { box, parent } = entry;
  const others = [box.over ?? [], (box.near ?? []).map(({ to }) => to)].flat();
  return [parent, ...others.map((address) => seek(tree, address))].some(
    (next) => typeof next === "object" && restsOn(tree, next, other, seen),
  );
}

/** Why a box can't repeat this part, if it can't. */
const wrongSame = (tree: Tree, { box, path }: Entry, part: Entry): string | undefined =>
  holds(tree, part, path) ? `"${box.name}" can't be a part of itself` : undefined;

/** Whether a part holds the box at this path, when everything it repeats is drawn out. */
function holds(tree: Tree, part: Entry, path: string, seen = new Set<Entry>()): boolean {
  if (isIn(path, part.path)) {
    return true;
  }
  if (seen.has(part)) {
    return false;
  }
  seen.add(part);
  const repeats = ({ same, inside = [] }: Box): boolean => {
    const other = same === undefined ? undefined : seek(tree, same);
    return (typeof other === "object" && holds(tree, other, path, seen)) || inside.some(repeats);
  };
  return repeats(part.box);
}

/** The arrow with whole addresses, or nothing when it can't be. */
function wholeArrow(tree: Tree, arrow: Arrow, fail: Fail): Arrow | undefined {
  const [from, to] = [seek(tree, arrow.from), seek(tree, arrow.to)];
  if (typeof from === "string") {
    return fail(arrow.from, from);
  }
  if (typeof to === "string") {
    return fail(from.path, to);
  }
  if (!isOneLine(arrow.does)) {
    return fail(
      from.path,
      `what an arrow does is one line, without a space around it: "${arrow.does}"`,
    );
  }
  const isWhole = from.path === arrow.from && to.path === arrow.to;
  return isWhole ? arrow : { ...arrow, from: from.path, to: to.path };
}

/** The list with other boxes at some addresses. What holds none of them stays the same object. */
function swap(boxes: readonly Box[], before: string, by: ReadonlyMap<string, Box>): readonly Box[] {
  const next = boxes.map((box) => {
    const path = before + box.name;
    const inside = box.inside && swap(box.inside, `${path}.`, by);
    return withFacts(by.get(path) ?? box, { inside });
  });
  return keep(next, boxes);
}
