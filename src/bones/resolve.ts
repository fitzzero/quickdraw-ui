// Puts a drawing in order that somebody has just written: every address becomes whole. What
// can't be is left out and listed, all of it at once. No box moves.
import { entryAt, isIn, join, seek } from "#bones/address";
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

/** A tree in order comes back as the same object. */
export function resolve(raw: Tree): Read {
  const wrong: Wrong[] = [];
  const tree = inOrder(raw, ({ box, what }) => {
    wrong.push({ box, what });
  });
  return { tree, wrong };
}

/** Something that is left out of a drawing. */
export interface Lost extends Wrong {
  /** The box or the arrow, as it was written. */
  readonly of: Box | Arrow;
  /** The whole box goes, with everything in it. */
  readonly isGone?: true;
}
type Fail = (lost: Lost) => void;

/** The same for somebody who has to know where each mistake was written, such as in which line. */
export function inOrder(raw: Tree, fail: Fail): Tree {
  const written = new Map<string, Box>();
  const boxes = sound(raw.boxes, "", { fail, written });
  // From here on no two boxes have the same address, so they can be looked up.
  const tree = boxes === raw.boxes ? raw : { ...raw, boxes };
  const whole = new Map(
    entries(tree).map((entry) => {
      const of = written.get(entry.path) ?? entry.box;
      return [entry.path, wholeBox(tree, entry, (what) => fail({ box: entry.path, what, of }))];
    }),
  );
  const next = { boxes: swap(boxes, "", whole), arrows: wholeArrows(tree, raw.arrows, fail) };
  const isTheSame = next.boxes === raw.boxes && next.arrows === raw.arrows;
  return isTheSame ? raw : next;
}

/** The old list when the new one holds the same things, so whoever compares sees no change. */
export const keep = <T>(next: readonly T[], old: readonly T[]): readonly T[] =>
  next.length === old.length && next.every((one, k) => one === old[k]) ? old : next;

/** Facts to change. `undefined` takes one away. */
export type Changed = { readonly [F in keyof Box]?: Box[F] | undefined };
/** The box with other facts, or the same object when none changes. */
export function withFacts(box: Box, facts: Changed): Box {
  const names = Object.keys(facts) as (keyof Box)[];
  if (names.every((name) => box[name] === facts[name])) {
    return box;
  }
  const next: { -readonly [F in keyof Box]?: Box[F] | undefined } = { ...box, ...facts };
  for (const name of names) {
    if (next[name] === undefined) {
      delete next[name];
    }
  }
  return next as Box;
}
/** The box with other boxes in it. */
export const withInside = (box: Box, inside: readonly Box[]): Box =>
  withFacts(box, { inside: inside.length === 0 ? undefined : inside });

/** The boxes that can stand, each without the facts that can't be. */
function sound(
  boxes: readonly Box[],
  into: string,
  notes: { readonly fail: Fail; readonly written: Map<string, Box> },
  around?: Box,
): readonly Box[] {
  const names = new Map<string, string>();
  const next = boxes.flatMap((box) => {
    const path = join(into, box.name);
    const twin = names.get(box.name.toLowerCase());
    const what = twin === undefined ? wrongName(box.name, box.words) : isThere(twin);
    if (what !== undefined) {
      notes.fail({ box: path, what, of: box, isGone: true });
      return [];
    }
    names.set(box.name.toLowerCase(), box.name);
    notes.written.set(path, box);
    let own = box;
    for (const [why, without] of wrongFacts(box, around)) {
      notes.fail({ box: path, what: why, of: box });
      own = withFacts(own, without);
    }
    return [withInside(own, sound(box.inside ?? [], path, notes, box))];
  });
  return keep(next, boxes);
}
const isThere = (twin: string): string =>
  `"${twin}" is already there, give one of them another name`;
/** Why a box can't get this name beside these others, if it can't. */
export function wrongBeside(
  others: readonly Box[],
  name: string,
  words?: string,
): string | undefined {
  // Names that differ only in capitals would get mixed up.
  const twin = others.find((one) => one.name.toLowerCase() === name.toLowerCase());
  return twin ? isThere(twin.name) : wrongName(name, words);
}

/** What can't be, and the facts that have to go for that. */
type Mistake = readonly [why: string, without: Changed];
/** Everything that is wrong with one box of a tree whose addresses are whole already. */
export function* wrongIn(tree: Tree, entry: Entry): Generator<Mistake> {
  yield* wrongFacts(entry.box, entry.parent?.box);
  yield* wrongAddresses(tree, entry, exactly);
}
const exactly: Look = (tree, address) => entryAt(tree, address) ?? `no box is called "${address}"`;

/** A box at the top has none around it. */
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
/** Why a box can't take the rest in the one around it, if it can't. */
export function whyNoRest({ wide, high, at }: Box, { row, scrolls }: Box): string | undefined {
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

/** Looks up an address: the box it means, or a sentence that says why there is none. */
type Look = (tree: Tree, address: string) => Entry | string;
/** What can't be about the boxes that this one lies over, stands beside or repeats. */
function* wrongAddresses(tree: Tree, entry: Entry, look: Look): Generator<Mistake> {
  const { over, near = [], same } = entry.box;
  const whyNot = (
    address: string,
    wrong: (tree: Tree, entry: Entry, other: Entry) => string | undefined,
  ): string | undefined => {
    const other = look(tree, address);
    if (typeof other === "string") {
      return other;
    }
    return other === entry ? `no other box is called "${address}"` : wrong(tree, entry, other);
  };
  const noOver = over === undefined ? undefined : whyNot(over, wrongOver);
  if (noOver !== undefined) {
    yield [noOver, { over: undefined }];
  }
  let left = near;
  for (const one of near) {
    const why = whyNot(one.to, wrongNear);
    if (why !== undefined) {
      left = left.filter((other) => other !== one);
      yield [why, { near: left.length === 0 ? undefined : left }];
    }
  }
  const noSame = same === undefined ? undefined : whyNot(same, wrongSame);
  if (noSame !== undefined) {
    yield [noSame, { same: undefined }];
  }
}

/** The box with whole addresses, without those that can't be. */
function wholeBox(tree: Tree, entry: Entry, fail: (what: string) => void): Box {
  let { box } = entry;
  for (const [why, without] of wrongAddresses(tree, entry, seek)) {
    fail(why);
    box = withFacts(box, without);
  }
  return withAddresses(box, (address) => {
    const other = seek(tree, address);
    return typeof other === "string" ? address : other.path;
  });
}
/** The box with every address it has written anew, or the same object when none changes. */
export function withAddresses(box: Box, anew: (address: string) => string): Box {
  const { over, near = [], same } = box;
  const next = near.map((one) => {
    const to = anew(one.to);
    return to === one.to ? one : { ...one, to };
  });
  return withFacts(box, {
    over: over === undefined ? undefined : anew(over),
    near: next.length === 0 ? undefined : keep(next, near),
    same: same === undefined ? undefined : anew(same),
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

/** The arrows with whole addresses, without those that can't be. */
function wholeArrows(tree: Tree, arrows: readonly Arrow[], fail: Fail): readonly Arrow[] {
  const known = new Set<string>();
  const next = arrows.flatMap((arrow) => {
    const [from, to] = [seek(tree, arrow.from), seek(tree, arrow.to)];
    const box = typeof from === "string" ? arrow.from : from.path;
    const lose = (what: string): readonly Arrow[] => {
      fail({ box, what, of: arrow });
      return [];
    };
    if (typeof from === "string") {
      return lose(from);
    }
    if (typeof to === "string") {
      return lose(to);
    }
    if (!isOneLine(arrow.does)) {
      return lose(`what an arrow does is one line, without a space around it: "${arrow.does}"`);
    }
    // Two of them couldn't be told apart, so nobody could change one.
    const ends = `${from.path} -> ${to.path}`;
    if (known.has(ends)) {
      return lose(`there is an arrow ${ends} already, and one is enough`);
    }
    known.add(ends);
    const isWhole = from.path === arrow.from && to.path === arrow.to;
    return [isWhole ? arrow : { ...arrow, from: from.path, to: to.path }];
  });
  return keep(next, arrows);
}

/** The list with other boxes at some addresses. What holds none of them stays the same object. */
function swap(boxes: readonly Box[], into: string, by: ReadonlyMap<string, Box>): readonly Box[] {
  const next = boxes.map((box) => {
    const path = join(into, box.name);
    const inside = box.inside && swap(box.inside, path, by);
    return withFacts(by.get(path) ?? box, { inside });
  });
  return keep(next, boxes);
}
