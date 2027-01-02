// Random screens, each from a number: rows, columns, every kind of box, sizes, `rest`, places,
// states, lists, what scrolls, and what lies on top. They follow the rules of a drawing, so
// anybody could draw them, even if nobody would.
import type { Drawing, Filled, Each } from "@fitzzero/quickdraw-ui/draw";
import { change as withChanges } from "#bones/change";
import { type Needed, needs } from "#bones/needs";
import { resolve } from "#bones/resolve";
import {
  type Box,
  entries,
  type Facts,
  isFilled,
  isUsed,
  type Kind,
  type Lines,
  looksLikeField,
  type Place,
  PLACES,
  SIDES,
  type Tree,
} from "#bones/tree";
import { isMarked } from "#engine/given";
import { cut } from "#marks/fixture";
import { bringThem } from "#web/kits";
import { buildRandomWraps, wrapping, wrapWindowOf } from "./wraps";

export { wrapWindowOf };

/** These drawings are no code, so no word in them has brought along what a table, a choice or a slider needs. */
bringThem();

/** The same numbers for the same seed, on every machine. */
export function numbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const SAYS = [
  "Go",
  "Your chats",
  "Write a message",
  "Somebody left a perfectly fine umbrella in the reading room again.",
  "Low tide is at 13:20, so the little ones can look for crabs right after lunch. Somebody should go with them and count: six children out, six back.",
  "https://harbour-picnic.example/plans/2027/spring?draft=2&view=map",
  "雨がやんだら、屋根の上の「猫」が戻る。",
  "صباح الخير، سأحضر القهوة",
  "Two\nlines",
  "a",
] as const;
/** The more often a kind is in here, the more often it comes. */
const KINDS: readonly (Kind | undefined)[] = [
  ...(["title", "text", "text", "text", "button", "button"] as const),
  ...(["link", "field", "toggle", "picture", "service", undefined] as const),
];
const SPEAKS = new Set<Kind | undefined>([
  "title",
  "text",
  "button",
  "link",
  "field",
  "toggle",
  "tick",
]);
/** What can be on, and what can be there without being of any use. */
const TURNS = new Set<Kind | undefined>(["button", "link", "toggle", "tick"]);
const USED = new Set<Kind | undefined>([...TURNS, "field", "choice", "slider"]);
/** So many lines a field has now and then, whatever else is said about it. */
const LINES: readonly Lines[] = [2, 4, { upTo: 3 }, { upTo: 6 }];
/** How deep boxes stand in each other. */
const DEEPEST = 4;

class Dice {
  private readonly next: () => number;
  /** These have numbers of their own. So all pages stay as they were before there were any. */
  private readonly nextLines: () => number;
  private readonly nextChoice: () => number;
  private readonly nextSlider: () => number;
  private readonly hasLists: boolean;
  private count = 0;
  constructor(seed: number, hasLists: boolean) {
    [this.next, this.nextLines] = [numbers(seed), numbers(seed + 2_000_000)];
    this.nextChoice = numbers(seed + 6_000_000);
    this.nextSlider = numbers(seed + 8_000_000);
    this.hasLists = hasLists;
  }
  is(chance: number): boolean {
    return this.next() < chance;
  }
  upTo(most: number): number {
    return Math.floor(this.next() * most);
  }
  one<T>(list: readonly T[]): T {
    return list[this.upTo(list.length)] as T;
  }
  list<T>(least: number, more: number, make: () => T): readonly T[] {
    return Array.from({ length: least + this.upTo(more) }, make);
  }
  shuffled<T>(list: readonly T[]): readonly T[] {
    return list
      .map((one) => [this.next(), one] as const)
      .sort(([one], [other]) => one - other)
      .map(([, one]) => one);
  }

  /** What every box can have, whatever stands around it. */
  private facts(): Facts {
    return {
      ...(this.is(0.22) && { at: this.one(PLACES) }),
      ...(this.is(0.2) && { rest: true as const }),
      ...(this.is(0.16) && { onlyIn: this.one(["one", "two"]) }),
    };
  }
  private size(least: Size, more: Size): { wide?: number; high?: number } {
    return {
      ...(this.is(0.2) && { wide: least[0] + this.upTo(more[0]) }),
      ...(this.is(0.2) && { high: least[1] + this.upTo(more[1]) }),
    };
  }
  box(depth: number): Box {
    const number = this.count++;
    const about = { name: `B${number}`, ...this.facts() };
    if (depth < DEEPEST && this.is(0.5)) {
      const row = this.is(0.45) && { row: true as const };
      const scrolls = this.is(0.12) && scrollsBy(number);
      // Some only put others in order, and show nothing themselves.
      const name = number % 3 === 0 && { name: `${row ? "Row" : "Column"} ${number}` };
      const whole = { ...about, ...name, ...row, ...scrolls, ...this.size([60, 40], [300, 200]) };
      return { ...whole, inside: this.list(1, 4, () => this.boxIn(whole, depth + 1)) };
    }
    const kind = this.one(KINDS);
    const isSaying = SPEAKS.has(kind) && (this.is(0.7) || kind === "field");
    const words = isSaying && { words: this.one(SAYS) };
    const on = TURNS.has(kind) && this.is(0.4) && { on: true as const };
    const disabled = USED.has(kind) && this.is(0.25) && { disabled: true as const };
    const size = this.size([30, 20], [260, 90]);
    const own = { ...this.as(kind, size.high), ...words, ...on };
    return { ...about, ...this.orSlider(kind, own), ...disabled, ...size };
  }
  /** Some switches are a slider instead, and that shows no words and is never on. */
  private orSlider(kind: Kind | undefined, own: Facts): Facts {
    return kind === "toggle" && this.nextSlider() < 0.4 ? { kind: "slider" } : own;
  }
  /** Some fields are a choice instead, and that has no lines. */
  private as(
    kind: Kind | undefined,
    high: number | undefined,
  ): Pick<Facts, "kind" | "lines" | "row" | "column" | "several"> {
    if (kind === "toggle") {
      return { kind: this.nextChoice() < 0.45 ? "tick" : "toggle" };
    }
    if (kind !== "field") {
      return kind ? { kind } : {};
    }
    const lines = this.lines(high);
    if (this.nextChoice() >= 0.4) {
      return { kind, ...lines };
    }
    const form = this.nextChoice();
    if (form < 0.45) {
      return { kind: "choice" };
    }
    if (form < 0.62) {
      return { kind: "choice", row: true };
    }
    if (form < 0.78) {
      return { kind: "choice", column: true };
    }
    if (form < 0.9) {
      return { kind: "choice", column: true, several: true };
    }
    return { kind: "choice", row: true, several: true };
  }
  /** There is no other height beside them. */
  private lines(high: number | undefined): Pick<Facts, "lines"> {
    if (high !== undefined) {
      return {};
    }
    const lines = LINES[Math.floor(this.nextLines() * LINES.length * 1.7)];
    return lines === undefined ? {} : { lines };
  }
  /** Without what would contradict the box around it. */
  boxIn(around: Box, depth: number): Box {
    const { rest, ...others } = this.box(depth);
    const many = this.hasLists && depth < DEEPEST && this.is(0.14) && { many: true as const };
    if (!rest || around.scrolls) {
      return { ...others, ...many };
    }
    const { at, wide, high, lines, ...plain } = others;
    const across = around.row ? ["top", "bottom"] : ["left", "right"];
    const side = at?.split(" ").find((word) => across.includes(word)) as Place | undefined;
    const size = around.row
      ? { ...(high !== undefined && { high }), ...(lines !== undefined && { lines }) }
      : wide !== undefined && { wide };
    return { ...plain, rest, ...(side && { at: side }), ...size, ...many };
  }
}
type Size = readonly [wide: number, high: number];
/** Every other one opens at its end. */
const scrollsBy = (number: number): Pick<Facts, "scrolls"> => ({
  scrolls: number % 2 === 0 || "from the end",
});

export function randomTree(seed: number, hasLists = false): Tree {
  const dice = new Dice(seed, hasLists);
  const page = {
    ...({ name: "Page", kind: "screen" } as const),
    ...(dice.is(0.35) && { row: true as const }),
    ...(dice.is(0.12) && scrollsBy(seed)),
  };
  const flow = dice.list(1, 5, () => dice.boxIn(page, 1));
  const under = flow.filter(({ kind, many, onlyIn }) => !kind && !many && !onlyIn);
  const names = ["Page", ...under.map(({ name }) => `Page.${name}`)];
  const over = dice.list(0, 3, () => {
    const { onlyIn: _onlyIn, rest: _rest, ...box } = dice.box(2);
    return { ...box, over: dice.one(names) };
  });
  const { tree, wrong } = resolve({ boxes: [{ ...page, inside: [...flow, ...over] }], arrows: [] });
  if (wrong.length > 0) {
    throw new Error(`Seed ${seed} isn't a drawing: ${wrong.join(" ")}`);
  }
  return tree;
}

/** The same screen with a menu that stands at one of its boxes, wherever that is. Now and then, there's one more. */
export function randomMenu(seed: number, hasLists = false): Tree {
  const { boxes, arrows } = randomTree(seed, hasLists);
  // Other numbers than those of the screen, or a small menu would always stand on a small screen.
  const dice = new Dice(seed + 1_000_000, hasLists);
  const [page = { name: "Page" }] = boxes;
  const under = entries({ boxes, arrows }).filter(({ box }) => !box.kind && !box.many);
  let inside = page.inside ?? [];
  for (const name of dice.is(0.3) ? ["Menu", "Other"] : ["Menu"]) {
    const { onlyIn: _onlyIn, rest: _rest, many: _many, ...box } = dice.box(2);
    const others = entries({ boxes: [{ ...page, inside }], arrows }).slice(1);
    const near = dice.shuffled(SIDES.slice(2)).slice(0, dice.is(0.15) ? 2 : 1);
    const menu = {
      ...box,
      name,
      over: dice.is(0.75) ? "Page" : (dice.one(under)?.path ?? "Page"),
      near: near.map((side) => ({
        ...{ side, to: dice.one(others).path },
        ...(dice.is(0.3) && { by: 1 + dice.upTo(30) }),
      })),
    };
    const next = resolve({ boxes: [{ ...page, inside: [...inside, menu] }], arrows });
    // A menu can't stand at a box that it lies on, or that is in the way of it in a circle.
    inside = next.wrong.length > 0 ? inside : (next.tree.boxes[0]?.inside ?? inside);
  }
  return { boxes: [{ ...page, inside }], arrows };
}

export const randomWraps = (seed: number, hasLists = false): Tree =>
  buildRandomWraps(seed, hasLists, randomTree, numbers(seed + 10_000_000));

export const randomWrappedMenu = (seed: number, hasLists = false): Tree =>
  wrapping(randomMenu(seed, hasLists), numbers(seed + 10_500_000));

/**
 * A page with a table on it, wherever that is. It has a head or none, rows that are always there and lists of them, in boxes
 * around some of them or not. In a row stands anything, also a list whose rows are columns.
 */
export function randomTable(seed: number): Tree {
  const dice = new Dice(seed + 3_000_000, false);
  let count = 0;
  const cellIn = (row: Box, isMany = dice.is(0.12)): Box => {
    const { rest, onlyIn, ...box } = dice.boxIn(row, dice.is(0.75) ? 4 : 3);
    const isRest = rest && box.wide === undefined;
    return {
      ...{ ...box, name: `C${count++}` },
      ...(isRest && { rest }),
      ...(isMany ? { many: true as const } : onlyIn !== undefined && { onlyIn }),
    };
  };
  const rowOf = (facts: Partial<Box> = {}): Box => {
    const number = count++;
    const row: Box = {
      name: dice.is(0.3) ? `Row ${number}` : `R${number}`,
      ...{ row: true, ...facts },
      ...(dice.is(0.25) && { high: 30 + dice.upTo(60) }),
      ...(dice.is(0.2) && { onlyIn: dice.one(["one", "two"]) }),
    };
    return { ...row, inside: dice.list(1, 6, () => cellIn(row)) };
  };
  const many = { many: true as const };
  const rowsOf = (depth: number): readonly Box[] => {
    const head = dice.is(0.7) ? [rowOf()] : [];
    const others = dice.list(1, 2, () => {
      if (depth < 2 && dice.is(0.25)) {
        const number = count++;
        const name = dice.is(0.5) ? `Column ${number}` : `G${number}`;
        const how = dice.is(0.3) ? many : dice.is(0.3) ? scrollsBy(number) : {};
        const state = dice.is(0.3) && !("many" in how) && { onlyIn: dice.one(["one", "two"]) };
        return { name, ...how, ...state, inside: rowsOf(depth + 1) };
      }
      return rowOf(dice.is(0.75) ? many : {});
    });
    const words = dice.is(0.25) ? [dice.box(4)].map(({ rest: _rest, ...box }) => box) : [];
    return dice.is(0.5) ? [...words, ...head, ...others] : [...head, ...others, ...words];
  };
  const page: Box = { name: "Page", kind: "screen", ...(dice.is(0.25) && { row: true as const }) };
  const isOnTop = dice.is(0.15);
  const { rest = dice.is(0.4) || undefined, onlyIn: _onlyIn, ...about } = dice.box(4);
  const place = isOnTop
    ? { over: "Page", ...(about.at && { at: about.at }) }
    : rest
      ? { rest: true as const }
      : { ...(about.at && { at: about.at }) };
  const table: Box = {
    name: "Runs",
    ...{ table: true, ...place },
    ...(dice.is(0.5) && scrollsBy(seed)),
    ...(!rest && dice.is(0.2) && { wide: 120 + dice.upTo(400) }),
    ...(!rest && dice.is(0.2) && { high: 100 + dice.upTo(300) }),
    inside: rowsOf(0),
  };
  const others = dice.list(0, 3, () => dice.boxIn(page, 3));
  const inside = isOnTop ? [...others, table] : dice.shuffled([...others, table]);
  const { tree, wrong } = resolve({ boxes: [{ ...page, inside }], arrows: [] });
  // Two boxes with one name, or the rest beside a size: whatever can't be is gone by now.
  return wrong.length > 0 ? resolve(tree).tree : tree;
}

/** What a field can take that the device has something of its own for, and what stands in there then. Of files, nobody sees any. */
const PICKED = {
  ...{ date: "2027-09-30", birthday: "1815-12-10", time: "18:30", color: "#2155c4" },
  ...{ files: "", picture: "" },
};
type PickedOnly = keyof typeof PICKED;
/** Some fields of a page take one of these. A field for many lines never can. */
function picking(tree: Tree, seed: number): Tree {
  const next = numbers(seed + 7_000_000);
  const kinds = Object.keys(PICKED) as readonly PickedOnly[];
  const changes = entries(tree).flatMap(({ box, path }) => {
    const takes = kinds[Math.floor(next() * kinds.length * 2)];
    const isIt = takes && box.kind === "field" && box.lines === undefined && !box.inside;
    return isIt ? [{ do: "set", box: path, facts: { takes } } as const] : [];
  });
  return withChanges(tree, changes).tree;
}
/**
 * The same page, but most texts on it are for one of its fields or switches: a label, a hint, or what is wrong with it. And the device
 * opens something for some of the fields. These have numbers of their own, too.
 */
export function forming(tree: Tree, seed: number): Tree {
  const next = numbers(seed + 5_000_000);
  const fields = entries(tree).filter(({ box }) => isFilled(box.kind));
  const texts = entries(tree).filter(({ box }) => box.kind === "text");
  let now = picking(tree, seed);
  for (const { path } of fields.length > 0 ? texts : []) {
    const field = fields[Math.floor(next() * fields.length)]?.path ?? "";
    const facts: Facts = { for: field, ...(next() < 0.4 && { onlyIn: "wrong" }) };
    const { tree: after, wrong } = withChanges(now, [{ do: "set", box: path, facts }]);
    // One in a row of a list can only be for a field in the same row.
    now = wrong.length > 0 || next() < 0.2 ? now : after;
  }
  return now;
}

/**
 * The same page, but it scrolls, and so does every box in it that takes the rest. Nobody can draw that. But whoever tries a
 * page in a low window gets it.
 */
export function scrolling({ boxes, arrows }: Tree): Tree {
  const change = (box: Box, isPage = false): Box => {
    const isLong = (!box.row || box.wraps) && box.inside && (isPage || (box.rest && !box.many));
    return {
      ...box,
      ...(isLong && { scrolls: box.scrolls ?? true }),
      ...(box.inside && { inside: box.inside.map((one) => change(one)) }),
    };
  };
  return { boxes: boxes.map((box) => change(box, true)), arrows };
}

/** A flag whose left third has a color of its own. The address holds all of it, so it needs no server. */
const flag = ([left, right]: readonly [string, string], wide: number, high: number): string => {
  const [size, third] = [`viewBox="0 0 ${wide} ${high}"`, wide / 3];
  const all = `<path fill="${left}" d="M0 0H${wide}V${high}H0z"/>`;
  const last = `<path fill="${right}" d="M${third} 0H${wide}V${high}H${third}z"/>`;
  const drawn = `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${all}${last}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(drawn)}`;
};
/** What code gives to a picture: nothing, only what it says, or a flag that is wider or higher than its box. */
const FACES = [
  {},
  { src: null, says: SAYS[1] },
  { src: null, says: "" },
  { src: flag(["#2b7a78", "#def2f1"], 30, 20), says: SAYS[6] },
  { src: flag(["#5c4b7d", "#f0e6ff"], 10, 30), says: "", fit: "whole" },
] as const;

/** Lets some words stand out in all that one reads. These have numbers of their own as well. */
export function marking(seed: number): typeof asTheyAre {
  const next = numbers(seed + 3_000_000);
  return (says, { kind }) => (isUsed(kind) ? says : cut(says, next));
}
const asTheyAre = (says: string, _box: Box): unknown => says;
/** What there is to choose from: words of all lengths. */
const OPTIONS = SAYS.map((says, id) => ({ id, says }));

const nothing = (): void => undefined;
/** Values for a screen, as code would give them. `sayIt` says how the words of a box are given. */
export function randomValues(tree: Tree, screen: string, seed: number, sayIt = asTheyAre): unknown {
  const [next, nextFace] = [numbers(seed), numbers(-seed)];
  const one = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const [nextTyped, nextSorted] = [numbers(seed + 2_000_000), numbers(seed + 4_000_000)];
  const [nextWrong, nextChosen] = [numbers(seed + 5_000_000), numbers(seed + 6_000_000)];
  const nextPulled = numbers(seed + 8_000_000);
  /** What stands in a field: mostly nothing, and only in one for many lines some of them. */
  const typedIn = ({ lines, takes }: Box): string => {
    const typed = SAYS[Math.floor(nextTyped() * SAYS.length * 2)] ?? "";
    if (takes) {
      return typed && PICKED[takes as PickedOnly];
    }
    return lines === undefined ? typed.replaceAll("\n", " ") : typed.repeat(3);
  };
  /** In one out of three choices, nothing is chosen. And now and then, there is nothing to choose from. */
  const chosenIn = (box: Box): object => {
    const at = Math.floor(nextChosen() * OPTIONS.length * 1.5);
    const options = nextChosen() < 0.1 ? undefined : OPTIONS;
    if (box.several) {
      const first = OPTIONS[at]?.id;
      const second = OPTIONS[at + 1]?.id;
      const value =
        first === undefined
          ? []
          : second !== undefined && nextChosen() < 0.4
            ? [first, second]
            : [first];
      return { value, options };
    }
    return { value: OPTIONS[at]?.id ?? null, options };
  };
  /** Some have no number yet, and some have one that no step leads to, or that is beyond their ends. */
  const pulledIn = (): object => {
    const value = nextPulled() < 0.25 ? null : Math.round(nextPulled() * 1400 - 200) / 10;
    const range = [{}, {}, { least: -50, most: 50, step: 5 }, { most: 7 }, { least: 3, step: 0.1 }];
    return { value, ...range[Math.floor(nextPulled() * range.length)] };
  };
  const ownOf = (name: string, box: Box): unknown => {
    if (name === "says") {
      return sayIt(one(SAYS), box);
    }
    if (box.kind === "slider") {
      return nothing;
    }
    return name === "value" ? typedIn(box) : ({ to: "/there", on: true }[name] ?? nothing);
  };
  /**
   * Only the head of a table shows it. Where not even a letter has room, each browser puts the sign elsewhere, so a narrow one never
   * gets any.
   */
  const sortedOf = ({ box, own }: Needed): object =>
    own.length > 0 && !looksLikeField(box.kind) && (box.wide ?? 100) >= 100 && nextSorted() < 0.3
      ? { sorted: "up" }
      : {};
  /** What is wrong with a field: nothing, what the drawing says, or something else. */
  const wrongIn = (): object => ({
    wrong: [false, true, ...SAYS][Math.floor(nextWrong() * (SAYS.length + 2))],
  });
  const all = ({ box, own, states, inside, ...others }: Needed): object => ({
    ...(box.kind === "picture" && FACES[Math.floor(nextFace() * FACES.length)]),
    ...(others.canBeWrong && wrongIn()),
    ...sortedOf({ box, own, states, inside, ...others }),
    ...Object.fromEntries(own.map((name) => [name, ownOf(name, box)])),
    ...(own.includes("onChoose") && (box.kind === "slider" ? pulledIn() : chosenIn(box))),
    ...Object.fromEntries(inside.map((kid) => [kid.key, valueOf(kid)])),
    ...(states.length > 0 && { is: next() < 0.2 ? null : one(states) }),
  });
  const valueOf = (needed: Needed): unknown => {
    if (needed.group !== "rows") {
      return all(needed);
    }
    const items = Array.from({ length: Math.floor(next() * 5) }, (_, id) => id);
    return { items, shared: undefined, row: () => all(needed) };
  };
  return all(needs(tree, screen));
}

/** The same values, but each row says the same whenever somebody asks. So two can make a page of them. */
export function steady(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(steady);
  }
  if (typeof value !== "object" || value === null || isMarked(value)) {
    return value;
  }
  const { row, ...others } = value as { readonly row?: (...all: unknown[]) => unknown };
  const known = new Map<unknown, unknown>();
  const own = Object.fromEntries(Object.entries(others).map(([name, one]) => [name, steady(one)]));
  const rowOnce = (item: unknown, ...all: unknown[]): unknown => {
    if (!known.has(item)) {
      known.set(item, steady(row?.(item, ...all)));
    }
    return known.get(item);
  };
  return row ? { ...value, row: rowOnce } : own;
}

/** Arabic letters join. A box can be so narrow that it breaks them apart, and there a canvas gives up. */
function inPlainWords<T>(value: T): T {
  if (isMarked(value)) {
    // Its words have been plain before they were marked.
    return value;
  }
  if (typeof value === "string") {
    return (/[\u0600-\u06ff]/.test(value) ? "Good morning, I bring coffee" : value) as T;
  }
  if (Array.isArray(value)) {
    return value.map(inPlainWords) as T;
  }
  if (typeof value === "function" && value.length === 0) {
    return ((...all: unknown[]) =>
      inPlainWords((value as (...some: unknown[]) => unknown)(...all))) as T;
  }
  return typeof value === "object" && value !== null
    ? (Object.fromEntries(Object.entries(value).map(([key, one]) => [key, inPlainWords(one)])) as T)
    : value;
}
/**
 * A random screen as a page: one with plain words, one in which some of them stand out, one of those with a table on it, or one whose
 * texts are for its fields.
 */
export function randomPage(seed: number, kind: "random" | "marks" | "table" | "fields"): Filled {
  const tree = kind === "table" ? randomTable(seed) : randomTree(seed, true);
  const drawing = (kind === "fields" ? forming(tree, seed) : tree) as unknown as Drawing;
  const mark = kind === "random" ? asTheyAre : marking(seed);
  const sayIt: typeof asTheyAre = (says, box) => mark(inPlainWords(says), box);
  const values = randomValues(drawing, "Page", seed, sayIt);
  return { drawing: inPlainWords(drawing), screen: "Page", values: inPlainWords(values) };
}

/** The same page, but code gives something to each picture as well, and always the same to one with the same address. */
export function withFaces({ drawing, screen, values }: Filled): Filled {
  const into = ({ box, key, inside }: Needed, value: unknown): unknown => {
    const isPicture = box.kind === "picture" && !box.inside;
    const own = typeof value === "function" && isPicture ? { onPress: value } : value;
    if (own === null || (own === undefined ? !isPicture : typeof own !== "object")) {
      return own;
    }
    const kids = inside.map((kid) => [kid.key, given(kid, (own as Values | undefined)?.[kid.key])]);
    const face = isPicture ? FACES[key.length % FACES.length] : {};
    return { ...own, ...face, ...Object.fromEntries(kids) };
  };
  const given = (needed: Needed, value: unknown): unknown => {
    if (needed.group !== "rows" || !value) {
      return into(needed, value);
    }
    const { row, ...rows } = value as Each<unknown>;
    return { ...rows, row: (...all: Parameters<typeof row>) => into(needed, row(...all)) };
  };
  return { drawing, screen, values: given(needs(drawing, screen), values) };
}
type Values = Readonly<Record<string, unknown>>;
