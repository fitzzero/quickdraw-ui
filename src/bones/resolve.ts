// Puts a drawing in order that somebody has just written: every address becomes whole. What
// can't be is left out and listed, all of it at once. No box moves.
import { entriesIn, entryAt, fits, isIn, join, seek } from "#bones/address";
import { type Changed, keep, none, withFacts, withInside, within } from "#bones/anew";
import { circlesOf } from "#bones/circles";
import { FieldFinder } from "#bones/field-finder";
import { canBeFor, forNobody, wrongFields } from "#bones/fields";
import { isOneLine, wrongName, wrongState } from "#bones/names";
import { sitsAt } from "#bones/place";
import { wrongAs } from "#bones/shown-as";
import {
  asOf,
  type Arrow,
  type Box,
  type Entry,
  entries,
  isForPages,
  isInput,
  isUsed,
  mostOf,
  type Near,
  packedStates,
  saidStates,
  sayLines,
  speaks,
  statesOf,
  type Tree,
} from "#bones/tree";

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
  /** The facts that go, when the box itself stays. */
  readonly gone?: Changed;
}
/** Hears about everything that is left out. */
export type Fail = (lost: Lost) => void;
/** Finds the box that an address means, or says why there is none. `as` says what the box that it's from wants with that one. */
export type Look = (tree: Tree, address: string, from: Entry, as: Point["as"]) => Entry | string;
/** The same for the end of an arrow as well, which has no box that it's from. */
export type Seek = (tree: Tree, address: string) => Entry | string;
/** How somebody has written each box that is in order now, by its address. */
export type Written = Map<string, Box>;

/**
 * The same for somebody who has to know where each mistake was written, such as in which line. With a `look` of its
 * own, an address can also mean a box somewhere else. And with `isLate`, a text can still get the field that isn't here, so it goes on
 * waiting for what is wrong with that.
 */
export function inOrder(
  raw: Tree,
  fail: Fail,
  look: Seek = seek,
  isLate = false,
  written: Written = new Map(),
): Tree {
  const notes = { fail, written, isLate };
  const boxes = sound(raw.boxes, "", notes);
  // From here on no two boxes have the same address, so they can be looked up.
  const tree = { ...raw, boxes };
  const next = {
    boxes: swap(boxes, "", pointing(tree, entries(tree), look, notes)),
    arrows: wholeArrows(tree, raw.arrows, fail, look),
  };
  const isTheSame = next.boxes === raw.boxes && next.arrows === raw.arrows;
  return isTheSame ? raw : next;
}
/** The same for one box that is about to go into a tree. Nothing comes back when it can't. */
export function boxInOrder(
  tree: Tree,
  into: string,
  raw: Box,
  look: Look,
  fail: Fail,
  written: Written = new Map(),
): Box | undefined {
  const notes = { fail, written };
  const [box] = sound([raw], into, notes, entryAt(tree, into)?.box);
  if (!box) {
    return undefined;
  }
  // It already stands in there while its addresses are looked up, because they can mean its own boxes.
  const next = within(tree, into, (list) => [...list, box]);
  const all = entriesIn(next, join(into, box.name));
  return swap([box], into, pointing(next, all, look, notes))[0];
}
/** A text is for the nearest field that is called so. And whoever has named none hears which there are. */
export const forFields =
  (look: Look, drawing: Tree, fields = new FieldFinder(drawing)): Look =>
  (tree, address, from, as) => {
    if (as !== "for") {
      return look(tree, address, from, as);
    }
    const found = fields.find(address, from) ?? look(tree, address, from, as);
    const isNone = typeof found === "string" && fits(tree, address).next().done === true;
    return isNone ? `${found}. ${fields.beside(from)}` : found;
  };

/** Knows how each box was written, and tells what is left out of it. */
interface Notes {
  readonly fail: Fail;
  readonly written: Written;
  readonly isLate?: boolean;
}
/** The boxes that can stand, each without the facts that can't be. */
function sound(boxes: readonly Box[], into: string, notes: Notes, around?: Box): readonly Box[] {
  const names = new Map<string, string>();
  const next = boxes.flatMap((box) => {
    const path = join(into, box.name);
    // Names that differ only in capitals would get mixed up.
    const twin = names.get(box.name.toLowerCase());
    const what = twin === undefined ? wrongName(box.name) : isThere(twin);
    if (what !== undefined) {
      notes.fail({ box: path, what, of: box });
      return [];
    }
    names.set(box.name.toLowerCase(), box.name);
    notes.written.set(path, box);
    const states = { onlyIn: packedStates(saidStates(box)), as: packedStates(asOf(box)) };
    let own = withFacts(box, states);
    for (const [why, gone] of wrongFacts(own, around)) {
      notes.fail({ box: path, what: why, of: box, gone });
      own = withFacts(own, none(Object.keys(gone)));
    }
    return [withInside(own, sound(box.inside ?? [], path, notes, box))];
  });
  return keep(next, boxes);
}
const isThere = (twin: string): string =>
  `"${twin}" is already there, give one of them another name`;
/** Why a box can't get this name beside these others, if it can't. */
export function wrongBeside(others: readonly Box[], name: string): string | undefined {
  const own = name.toLowerCase();
  const twin = others.find((one) => one.name.toLowerCase() === own);
  return twin ? isThere(twin.name) : wrongName(name);
}

/** What can't be, and the facts that have to go for that. */
type Mistake = readonly [why: string, gone: Changed];
/** Everything that is wrong with some boxes of a tree whose addresses are whole already. */
export function* wrongAmong(
  tree: Tree,
  all: readonly Entry[],
): Generator<readonly [box: Entry, why: string]> {
  for (const entry of all) {
    for (const [why] of wrongFacts(entry.box, entry.parent?.box)) {
      yield [entry, why];
    }
  }
  for (const [entry, found] of lookAt(tree, all, exactly, new FieldFinder(tree))) {
    for (const [, other] of found) {
      if (typeof other === "string") {
        yield [entry, other];
      }
    }
  }
}
const exactly: Look = (tree, address) => entryAt(tree, address) ?? `no box is called "${address}"`;

export const ONLY_USED =
  "only a button, a link, a field, a choice, a slider or a switch can be disabled";
export const ONLY_TURNED = "only a button, a link or a switch can be on";
/** Whether a box can be disabled, and whether it can be on. That goes with its kind. */
export const canBeOff = ({ kind }: Pick<Box, "kind">): boolean => isUsed(kind);
export const canBeOn = ({ kind }: Pick<Box, "kind">): boolean => isUsed(kind) && !isInput(kind);

export const ONLY_SPOKEN =
  "only a title, a text, a button, a link, a field, a choice or a switch can be an example";
export const NEEDS_WORDS = 'an example needs words, like text "Ada", example';
/** Whether what a box says can be an example. It has to say something, and to be something that shows it. */
export const canBeExample = ({ kind, words }: Pick<Changed, "kind" | "words">): boolean =>
  speaks(kind) && words !== undefined;

export const SHOWS_NO_WORDS =
  'a slider shows no words and holds nothing. A text says what it\'s for, like text "Loudness", for Loud';
export const ONLY_PLAIN = "only a box that says nothing itself can be a table";
/** Whether a box can be a table. Something with a kind is that, and nothing else. */
export const canBeTable = ({ kind }: Pick<Box, "kind">): boolean => kind === undefined;
/** Its rows stand below each other. */
function* wrongTable({ name, kind, row, table }: Box): Generator<Mistake> {
  if (table && !canBeTable({ ...(kind && { kind }) })) {
    yield [ONLY_PLAIN, { table }];
  } else if (table && row) {
    yield [`"${name}" is a table, and that goes from top to bottom. So it can't be a row`, { row }];
  }
}

/**
 * What there is to choose from, only code knows. So no boxes stand in a choice; instead `row`, `column` and `several` lay its
 * options open on the page. A slider is a knob on a line, and nothing stands in that either. When somebody has put boxes in one of them
 * all the same, those stay, and it's a plain box around them.
 */
function* wrongChoice(box: Box): Generator<Mistake> {
  const { name, kind, words, moreWords, example, disabled, row, column, several, inside } = box;
  if ((kind === "choice" || kind === "slider") && inside?.[0] !== undefined) {
    const own = { kind, words, moreWords, column, several, example, disabled };
    yield [`"${name}" is a ${kind}, so nothing can stand in it`, own];
    return;
  }
  if (kind === "choice") {
    if (row && column) {
      yield ["a box is a row or a column, not both", { column }];
    }
    if (moreWords !== undefined && (words === undefined || moreWords.length === 0)) {
      yield ['an option needs words, like choice "Small", "Medium", row', { moreWords }];
    }
    return;
  }
  if (kind === "slider") {
    yield* wrongSlider(box);
  } else if (column) {
    yield ["only a choice can say column", { column }];
  }
  if (several) {
    yield ["only a choice can say several", { several }];
  }
  if (moreWords !== undefined) {
    yield ["only a choice can list several options", { moreWords }];
  }
}

/** With boxes in it, it's a plain one, and then it can be a row or a column. */
function* wrongSlider({ row, column, words, example }: Box): Generator<Mistake> {
  if (row || column || words !== undefined) {
    yield [SHOWS_NO_WORDS, { row, column, words, example }];
  }
}

/** Only what somebody can use can be disabled, only some of that can be on, and only words can be an example. */
function* wrongFlags(box: Box): Generator<Mistake> {
  const { kind, words, on, disabled, example } = box;
  if (example && words === undefined) {
    yield [NEEDS_WORDS, { example }];
  } else if (example && kind !== undefined && kind !== "slider" && !speaks(kind)) {
    yield [ONLY_SPOKEN, { example }];
  }
  if (on && !canBeOn(box)) {
    yield [ONLY_TURNED, { on }];
  }
  if (disabled && !canBeOff(box)) {
    yield [ONLY_USED, { disabled }];
  }
}
const OWN_FACTS: readonly (keyof Box)[] = [
  "kind",
  "words",
  "moreWords",
  "row",
  "column",
  "several",
  "table",
];
/** A box at the top has none around it. */
function* wrongFacts(box: Box, around: Box | undefined): Generator<Mistake> {
  const { name, kind, words, moreWords, example, inside = [], same } = box;
  yield* wrongSizes(box);
  yield* wrongLines(box);
  yield* wrongFlags(box);
  yield* wrongTable(box);
  yield* wrongChoice(box);
  yield* wrongFields(box);
  yield* wrongRest(box, around);
  yield* wrongOnlyIn(box, around);
  yield* wrongAs(box);
  // Without its words, nothing is an example any more.
  const said = { words, ...(moreWords && { moreWords }), ...(example && { example }) };
  if (kind === "screen" && around) {
    yield [`"${name}" is a screen, so it can't stand inside another box`, { kind, ...said }];
  }
  const hasOwn = inside.length > 0 || OWN_FACTS.some((key) => box[key] !== undefined);
  if (same !== undefined && hasOwn) {
    yield [
      `"${name}" is a part used again, so it can't hold anything of its own`,
      { same, as: box.as, ...(kind === undefined && said) },
    ];
  } else if (kind === undefined && words !== undefined) {
    yield [`"${name}" says something, so it needs a kind, such as text or button`, said];
  }
  const empty = emptyWordsIn(box);
  if (empty !== undefined) {
    yield [empty, said];
  }
}
const emptyWordsIn = (box: Box): string | undefined =>
  (speaks(box.kind) ? wrongWords(box, box.words) : undefined) ??
  (box.kind === "choice"
    ? box.moreWords?.map((one) => wrongWords(box, one)).find(Boolean)
    : undefined);
/** A state is one of the box around it. A box at the top has none around it, so it's always there. */
function* wrongOnlyIn(box: Box, around: Box | undefined): Generator<Mistake> {
  const { name, onlyIn } = box;
  // Only a text says what is wrong with a field. On any other box, that's a state like all others.
  const states = canBeFor(box) ? statesOf(box) : saidStates(box);
  const isAlone = !around && states.length > 0;
  const why = isAlone
    ? `"${name}" isn't in any box, so it can't be there only sometimes`
    : saidStates(box).map(wrongState).find(Boolean);
  if (why !== undefined) {
    yield [why, { onlyIn }];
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
    yield [`"${box.name}" can't take the rest${why}`, { rest: true }];
  }
}
/** Why a box can't take the rest in the one around it, if it can't. */
export function whyNoRest(
  { wide, high, lines, at }: Box,
  { row, scrolls }: Box,
): string | undefined {
  if (scrolls) {
    return ": in a box that scrolls, there is no end to the room";
  }
  const [way, size, word] = row ? ([0, wide, "wide"] as const) : ([1, high, "high"] as const);
  if (size !== undefined) {
    return ` and be ${size} ${word}`;
  }
  if (!row && lines !== undefined) {
    return ` and be ${sayLines(lines)} high`;
  }
  return sitsAt(at, way) === "fill"
    ? undefined
    : ` and sit at the ${at}: it's as ${word} as all the room there is`;
}
export const ONLY_FIELD = "only a field can say how many lines it has";
/** Whether a box can say how many lines it has. What one only reads is as high as its words. */
export const canHaveLines = ({ kind }: Pick<Box, "kind">): boolean => kind === "field";
/** Lines say how high a field is, so nothing else can say it there. */
function* wrongLines(box: Box): Generator<Mistake> {
  const { name, high, lines } = box;
  if (lines === undefined) {
    return;
  }
  const isTwice = `"${name}" can't be ${high} high and ${sayLines(lines)} high`;
  const why =
    (canHaveLines(box) ? wrongSize("lines", mostOf(lines)) : ONLY_FIELD) ??
    (high === undefined ? undefined : isTwice);
  if (why !== undefined) {
    yield [why, { lines }];
  }
}
/** Every number is a whole one above 0. Which way it goes, a word says. */
function* wrongSizes({ wide, high, thick, turned }: Box): Generator<Mistake> {
  const sizes: readonly (readonly [word: string, size: number | undefined, gone: Changed])[] = [
    ["wide", wide, { wide }],
    ["high", high, { high }],
    ["thick", thick, { thick }],
    ["turned", turned && Math.abs(turned), { turned }],
  ];
  for (const [word, size, gone] of sizes) {
    const why = size === undefined ? undefined : wrongSize(word, size);
    if (why !== undefined) {
      yield [why, gone];
    }
  }
}
export const MAX_SIZE = 1_000_000;
export const wrongSize = (word: string, size: number): string | undefined =>
  Number.isInteger(size) && size > 0
    ? size <= MAX_SIZE
      ? undefined
      : `${word} is at most ${MAX_SIZE}, not ${size}`
    : `${word} wants a whole number above 0, not ${size}`;

/** The boxes that point to others, with whole addresses and without those that can't be. */
function pointing(
  tree: Tree,
  all: readonly Entry[],
  look: Look,
  { fail, written, isLate }: Notes,
): ReadonlyMap<string, Box> {
  const [next, fields] = [new Map<string, Box>(), new FieldFinder(tree)];
  for (const [{ box, path }, found] of lookAt(tree, all, forFields(look, tree, fields), fields)) {
    const places: Near[] = [];
    const facts: { [fact: string]: string | undefined } = {};
    for (const [{ as, to, near }, other] of found) {
      if (typeof other === "string") {
        // In which state one sees a part goes with that part.
        const gone = as === "same" ? { same: to, as: box.as } : { [as]: near ? [near] : to };
        fail({ box: path, what: other, of: written.get(path) ?? box, gone });
        Object.assign(facts, none(Object.keys(gone)));
      } else if (near) {
        places.push(other.path === to ? near : { ...near, to: other.path });
      } else {
        facts[as] = other.path;
      }
    }
    const near = places.length === 0 ? undefined : keep(places, box.near ?? []);
    const isForNobody = "for" in facts && facts["for"] === undefined && !isLate;
    next.set(path, withFacts(isForNobody ? forNobody(box) : box, { ...facts, near }));
  }
  return next;
}

/** One way in which a box points to another one: it lies over it, stands beside it, repeats it, or is a text for it. */
export interface Point {
  readonly as: "over" | "near" | "same" | "for";
  readonly to: string;
  readonly near?: Near;
}
export const pointsOf = ({ over, near = [], same, for: field }: Box): readonly Point[] => [
  ...(over === undefined ? [] : [{ as: "over", to: over } as const]),
  ...near.map((one) => ({ as: "near", to: one.to, near: one }) as const),
  ...(same === undefined ? [] : [{ as: "same", to: same } as const]),
  ...(field === undefined ? [] : [{ as: "for", to: field } as const]),
];
/** Where a box points, and the box that is there. Or why it can't be. */
type Found = readonly [Point, Entry | string];
/** Everything that these boxes point to. */
function* lookAt(
  tree: Tree,
  all: readonly Entry[],
  look: Look,
  fields: FieldFinder,
): Generator<readonly [box: Entry, found: readonly Found[]]> {
  // Each address is looked up once, however often it's needed.
  const known = new Map<Entry, readonly Found[]>();
  const foundFrom = (entry: Entry): readonly Found[] => {
    const found =
      known.get(entry) ??
      pointsOf(entry.box).map((point) => [point, look(tree, point.to, entry, point.as)] as const);
    known.set(entry, found);
    return found;
  };
  const others = (entry: Entry, ...ways: readonly Point["as"][]): readonly Entry[] =>
    foundFrom(entry).flatMap(([{ as }, other]) =>
      typeof other === "object" && ways.includes(as) ? [other] : [],
    );
  const some = all.filter((entry) => foundFrom(entry).length > 0);
  // A box gets its place from the one it's in, the one it lies over and those it stands beside.
  const places = circlesOf(some, (entry) =>
    [entry.parent ?? [], others(entry, "over", "near")].flat(),
  );
  // A part has everything in it that stands in it, and everything that those repeat.
  const parts = circlesOf(some, (entry) => {
    const kids = entry.box.inside ?? [];
    return [
      ...kids.flatMap(({ name }) => entryAt(tree, join(entry.path, name)) ?? []),
      ...others(entry, "same"),
    ];
  });
  for (const entry of some) {
    const found = foundFrom(entry).map(([point, other]) => {
      const circles = point.as === "same" ? parts : places;
      const isInCircle = (one: Entry): boolean =>
        point.as !== "for" && circles.get(entry) === circles.get(one);
      const why =
        typeof other === "object" &&
        (whyNot(entry, other, point, isInCircle(other)) ??
          (point.as === "for" ? fields.whyNot(entry, other) : undefined));
      return [point, why || other] as const;
    });
    yield [entry, found];
  }
}
export const IS_INSIDE =
  "a box can't stand beside, behind or in front of the one it's inside of. To cover it, say over";
/** What a box would do with itself, when it comes back to where it started. */
const ITSELF = {
  ...{ over: "lie over", near: "get its place from", same: "be a part of" },
  for: "be for",
} as const;
/** Why a box can't say one of its places like this, if it can't. */
function wrongNear({ near = [] }: Box, place: Near): string | undefined {
  // A side is one slot, and like every other fact it's said once.
  if (near.find(({ side }) => side === place.side) !== place) {
    return `"${place.side}" is said twice`;
  }
  return place.by === undefined ? undefined : wrongSize(place.side, place.by);
}
/** Why a box can't point to this other one, if it can't. */
function whyNot(
  entry: Entry,
  other: Entry,
  { as, to, near }: Point,
  isInCircle: boolean,
): string | undefined {
  const { box, path, parent } = entry;
  const why = near && wrongNear(box, near);
  if (why !== undefined) {
    return why;
  }
  if (other === entry) {
    return `no other box is called "${to}"`;
  }
  if (near && isIn(path, other.path)) {
    return IS_INSIDE;
  }
  // A box at the top stands on a page of its own, or on the board. The others stay on their page.
  const [screen = path] = path.split(".", 1);
  const isElsewhere = parent !== undefined && !isIn(other.path, screen);
  if (as !== "same" && isElsewhere && !isInPart(entry) && !isInPart(other)) {
    return `"${box.name}" can't ${near ? "stand beside" : ITSELF[as]} a box of another screen`;
  }
  return isInCircle ? `"${box.name}" can't ${ITSELF[as]} itself` : undefined;
}

/**
 * Whether a box stands in a part that lies on the board itself, and is no page. Any page can show that part. So a menu of
 * the page can stand at a button in there, and a dialog in there can lie over the page. Where only one of them is to be
 * seen, that says nothing.
 */
function isInPart(entry: Entry): boolean {
  let top = entry;
  while (top.parent) {
    top = top.parent;
  }
  return isForPages(top.box);
}

/** The arrows with whole addresses, without those that can't be. */
function wholeArrows(
  tree: Tree,
  arrows: readonly Arrow[],
  fail: Fail,
  look: Seek,
): readonly Arrow[] {
  const known = new Set<string>();
  const next = arrows.flatMap((arrow) => {
    const [from, to] = [look(tree, arrow.from), look(tree, arrow.to)];
    const lose = (what: string): readonly Arrow[] => {
      fail({ box: typeof from === "object" ? from.path : arrow.from, what, of: arrow });
      return [];
    };
    if (typeof from === "string") {
      return lose(from);
    }
    if (typeof to === "string") {
      return lose(to);
    }
    const ends = `${from.path} -> ${to.path}`;
    // Two of them couldn't be told apart, so nobody could change one.
    const twin = known.has(ends) ? `${ends} is there already` : undefined;
    const why = wrongDoes(arrow.does) ?? twin;
    if (why !== undefined) {
      return lose(why);
    }
    known.add(ends);
    const isWhole = from.path === arrow.from && to.path === arrow.to;
    return [isWhole ? arrow : { ...arrow, from: from.path, to: to.path }];
  });
  return keep(next, arrows);
}
/** Why these can't be the words of an arrow, if they can't. */
export const wrongDoes = (does: string): string | undefined =>
  isOneLine(does)
    ? undefined
    : `what an arrow does is one line, without a space around it: "${does}"`;

/** The list with other boxes at some addresses. What holds none of them stays the same object. */
function swap(boxes: readonly Box[], into: string, by: ReadonlyMap<string, Box>): readonly Box[] {
  const next = boxes.map((box) => {
    const path = join(into, box.name);
    const inside = box.inside && swap(box.inside, path, by);
    return withFacts(by.get(path) ?? box, { inside });
  });
  return keep(next, boxes);
}
