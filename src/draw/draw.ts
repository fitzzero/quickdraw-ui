// The words of a drawing as running code. Each one adds a fact and hands on a new chain.
// words.ts has their types, and check.ts what the compiler refuses in a whole drawing.
import { IS_SMALL, isSmall } from "#bones/names";
import { resolve, wrongSize, type Wrong } from "#bones/resolve";
import {
  asOf,
  type Arrow,
  type Box,
  type Facts,
  type Kind,
  packedStates,
  type Place,
  saidStates,
  type Side,
  type Tree,
} from "#bones/tree";
import { bringThem as bringChoices } from "#choice-kit";
import { bringThem as bringSliders } from "#slider-kit";
import { bringThem as bringTables } from "#table-kit";
import type { Drawing, Right, Tops } from "#draw/check";
import { HOLDS_NOTHING, NO_BOX, SAY_WHICH, TWIN, WORDS_FIRST } from "#draw/sentences";
import type {
  EmptyScreen,
  Holder,
  Lined,
  Part,
  Plain,
  PlainSlider,
  Says,
  SaysChoice,
  SaysField,
  SaysLink,
  SaysText,
  SaysTurned,
  Wraps,
} from "#draw/words";
import { linked, type OwnLink } from "#engine/linked";

/** What a chain has said so far. */
interface Said {
  readonly facts: Facts;
  readonly to: readonly Pick<Arrow, "to" | "does">[];
  readonly inside: Inside;
  /** Whether it can hold boxes. */
  readonly holds: boolean;
  /** What doesn't go together in it. Nobody knows yet what the box is called, so `drawing` says it. */
  readonly wrong: readonly string[];
  /** Where it stands in its file, when a tool reads it. */
  readonly line?: number;
}
export const SAID = Symbol("said");
/** Called with words it says them, called with boxes it holds them. Only a link knows a second value, and then it's no box. */
export interface Chain {
  (what: string | Inside, ...to: readonly OwnLink["to"][]): Chain;
  readonly [SAID]: Said;
}
type Inside = Readonly<Record<string, Chain>>;

/** A word without brackets, such as `rest`. */
const word = (act: (from: Chain) => Chain): PropertyDescriptor => ({
  get(this: Chain) {
    return act(this);
  },
});
/** A word with something in brackets, such as `wide(280)`. */
const given = <V extends readonly unknown[]>(
  act: (from: Chain, ...values: V) => Chain,
): PropertyDescriptor => ({
  value(this: Chain, ...values: V) {
    return act(this, ...values);
  },
});
const near = (side: Side): PropertyDescriptor =>
  given((from, to: string, by?: number) => {
    const { facts, ...said } = from[SAID];
    const place = { side, to, ...(by !== undefined && { by }) };
    return chain({ ...said, facts: { ...facts, near: [...(facts.near ?? []), place] } });
  });

/** Every word that can follow another one. All chains share them, so a box costs little. */
const WORDS = Object.create(null, {
  rest: word((from) => add(from, { rest: true })),
  many: word((from) => add(from, { many: true })),
  scrolls: word((from) => add(from, { scrolls: true })),
  scrollsFromTheEnd: word((from) => add(from, { scrolls: "from the end" })),
  example: word((from) => add(from, { example: true })),
  on: word((from) => add(from, { on: true })),
  disabled: word((from) => add(from, { disabled: true })),
  wraps: word((from) => add(from, { wraps: true })),
  several: word((from) => add(from, { several: true })),
  for: given((from, field: string) => add(from, { for: field })),
  takes: given((from, takes: NonNullable<Facts["takes"]>) => add(from, { takes })),
  row: word((from) =>
    from[SAID].facts.kind === "choice" ? openWay(from, { row: true }) : hold(from, { row: true }),
  ),
  column: word((from) =>
    from[SAID].facts.kind === "choice" ? openWay(from, { column: true }) : hold(from, {}),
  ),
  wide: given((from, wide: number) => add(from, { wide })),
  high: given((from, high: number) => add(from, { high })),
  lines: given((from, lines: number) => add(from, { lines })),
  linesUpTo: given((from, upTo: number) => add(from, { lines: { upTo } })),
  thick: given((from, thick: number) => add(from, { thick })),
  over: given((from, over: string) => add(from, { over })),
  at: given((from, at: Place) => add(from, { at })),
  behind: near("behind"),
  inFrontOf: near("in front of"),
  rightOf: near("right of"),
  leftOf: near("left of"),
  above: near("above"),
  below: near("below"),
  turned: given((from, degrees: number, side: "left" | "right") => {
    // A minus would turn it to the other side, and nobody would notice.
    const why = wrongSize("turned", degrees);
    return why === undefined
      ? add(from, { turned: side === "left" ? degrees : -degrees })
      : refused(from, why);
  }),
  placed: word((from) => add(from, { placed: true })),
  onlyIn: given((from, onlyIn: string) => withState(from, onlyIn)),
  as: given((from, state: string) => {
    const said = from[SAID];
    const as = packedStates([...asOf(said.facts), state]);
    return chain({ ...said, facts: { ...said.facts, ...(as !== undefined && { as }) } });
  }),
  to: given((from, to: string, does?: string) => {
    const said = from[SAID];
    return chain({ ...said, to: [...said.to, { to, does: does ?? "" }] });
  }),
  states: given((from, states: Readonly<Record<string, Inside>>) => {
    const boxes = Object.entries(states).flatMap(([onlyIn, inside]) =>
      Object.entries(inside).map(([name, one]) => [name, withState(one, onlyIn, true)] as const),
    );
    const names = boxes.map(([name]) => name);
    const twin = names.find((name, at) => names.indexOf(name) !== at);
    const next = from(Object.fromEntries(boxes));
    // An object keeps only the last one, and nobody would notice.
    return twin === undefined ? next : refused(next, `"${twin}" ${TWIN}`);
  }),
}) as object;

/** Whatever else can't be, `resolve` knows. This is only for what one doesn't see in the facts any more. */
const refused = (from: Chain, why: string): Chain => {
  const said = from[SAID];
  return chain({ ...said, wrong: [...said.wrong, why] });
};
function add(from: Chain, facts: Facts): Chain {
  const said = from[SAID];
  const twice = Object.keys(facts).find((fact) => fact in said.facts);
  return twice === undefined
    ? chain({ ...said, facts: { ...said.facts, ...facts } })
    : refused(from, `"${twice}" is said twice`);
}
/** Makes a row or a column of a box. A screen is a column until it says `row`. */
function hold(from: Chain, facts: Facts): Chain {
  const { holds, facts: before } = from[SAID];
  if (holds && before.kind !== "screen") {
    return refused(from, "a box is a row or a column, not both");
  }
  const { [SAID]: said } = add(from, facts);
  return chain({ ...said, holds: true });
}
/** Opens a choice side by side or below each other, without letting boxes stand in it. */
function openWay(from: Chain, facts: Facts): Chain {
  const { facts: before } = from[SAID];
  if (before.row || before.column) {
    return refused(from, "a box is a row or a column, not both");
  }
  return add(from, facts);
}
/** Another state that has to hold as well. One from `.states` comes first, so the writer groups by it. */
function withState(from: Chain, state: string, isOuter = false): Chain {
  const said = from[SAID];
  const before = saidStates(said.facts);
  const onlyIn = packedStates(isOuter ? [state, ...before] : [...before, state]);
  return chain({ ...said, facts: { ...said.facts, ...(onlyIn !== undefined && { onlyIn }) } });
}
/** Why these words or boxes can't stand in the brackets, if they can't. A part used again, a choice, a slider and a plain box say so later. */
function whyNot({ facts, holds }: Said, isWords: boolean, isStart: boolean): string | undefined {
  const { kind, same } = facts;
  if (isWords) {
    return isStart || kind === undefined ? undefined : WORDS_FIRST;
  }
  // In a choice and in a slider, no way of saying it would help.
  const isLater = holds || same !== undefined || kind === "choice" || kind === "slider";
  return isLater ? undefined : kind === undefined ? HOLDS_NOTHING : SAY_WHICH;
}
function chain(said: Said, isStart = false): Chain {
  const next: (...all: Parameters<Chain>) => Chain = (what, ...to) => {
    if (isStart && said.facts.kind === "link" && to.length > 0) {
      return linked({ says: what as string, to: to[0] }) as unknown as Chain;
    }
    const isWords = typeof what === "string";
    const isMore = isStart && isWords && said.facts.kind === "choice" && to.length > 0;
    const allStrings = isMore && to.every((one): one is string => typeof one === "string");
    const more = allStrings ? { moreWords: to } : {};
    const after = isWords ? add(self, { words: what, ...more }) : chain({ ...said, inside: what });
    const why =
      to.length > 0 && !allStrings
        ? "only words in quotes can stand here"
        : whyNot(said, isWords, isStart);
    return why === undefined ? after : refused(after, why);
  };
  const self = Object.assign(next, { [SAID]: said });
  Object.setPrototypeOf(self, WORDS);
  return self;
}

/** The same chain, and it knows its line. */
export const onLine = (from: Chain, line: number): Chain => chain({ ...from[SAID], line });

/** The types know more than a running chain does. This is the one place where the two meet. */
const start = <T>(facts: Facts, holds = false): T =>
  chain({ facts, to: [], inside: {}, holds, wrong: [] }, true) as T;
const kind = <const K extends Kind>(one: K): Says<K> => start({ kind: one });

/** Such a word brings along all that only a page with it needs. So an app that never says it loads nothing of that. */
function withKit<T>(bring: () => void, facts: Facts, holds = false): T {
  bring();
  return start(facts, holds);
}

/** A plain box that holds nothing. */
export const box: Plain<"box"> = start({});
/** A box that holds others, from left to right. */
export const row: Holder<"row"> & Wraps<"row", never, true> = start({ row: true }, true);
/** A box that holds others, from top to bottom. */
export const column: Holder<"column"> = start({}, true);
/**
 * A box that holds rows, and all of them line up, column by column. The first one that isn't one of many is its head: that
 * says how wide a column is.
 */
// eslint-disable-next-line no-inline-comments -- By this, a bundler knows that nothing is lost when nobody uses the word.
export const table: Holder<"table"> = /* @__PURE__ */ withKit(bringTables, { table: true }, true);
/** A page. What is inside goes from top to bottom, unless it says `row`. */
export const screen: EmptyScreen = start({ kind: "screen" }, true);

/** A heading: `title("Your chats")`. Without words, code gives them. */
export const title: Says<"title"> & Lined<"title", never, false> = start({ kind: "title" });
/** Words to read: `text("No chats yet.")`. Without words, code gives them. */
export const text: SaysText = start({ kind: "text" });
/** A photo, an icon or a chart. */
export const picture = kind("picture");
/** Something to press: `button("Save")`. */
export const button: SaysTurned<"button"> & Lined<"button", never, false> = start({
  kind: "button",
});
/**
 * It leads to another page: `link("Home")`. Code says where, such as "/home". And in the words that code gives to a text, it's a part of
 * them: `words("See ", link("the plan", "/plans/7"))`.
 */
export const link: SaysLink = start({ kind: "link" });
/** Something to type into. Its words stand there while it's empty. */
export const field: SaysField = start({ kind: "field" });
/** One out of a list, which code gives: `choice("Choose a size")`. Its words stand there as long as nothing is chosen. */
// eslint-disable-next-line no-inline-comments -- As for a table.
export const choice: SaysChoice = /* @__PURE__ */ withKit(bringChoices, { kind: "choice" });
/** A switch, to turn something on and off. */
export const toggle: SaysTurned<"toggle"> = start({ kind: "toggle" });
/** A switch that looks like a tick, to turn something on and off: `tick("I've read the terms")`. */
export const tick: SaysTurned<"tick"> = start({ kind: "tick" });
/** A knob on a line, for a number that nobody types, such as how loud: `Loud: slider`. A text says what it's for, or else its name does. */
// eslint-disable-next-line no-inline-comments -- As for a table.
export const slider: PlainSlider = /* @__PURE__ */ withKit(bringSliders, { kind: "slider" });
/** A 3D model. */
export const model = kind("model");

/** A part of the back end that answers others. */
export const service = kind("service");
/** Where data stays. */
export const database = kind("database");
/** A place where files lie. */
export const files = kind("files");
/** Work that waits for its turn. */
export const queue = kind("queue");
/** Work that runs by itself, at a certain time or again and again. */
export const job = kind("job");
/** Something that belongs to somebody else. */
export const external = kind("external");

/** The same part once more, by its address: `same("Home.Sidebar")`. */
export const same = <const A extends string>(part: A): Part<`same as ${A}`> =>
  start({ same: part });

/** A whole drawing, as the only thing in its file: `export default drawing({ ... })`. */
export function drawing<const D extends Tops>(boxes: Right<D>): Drawing<D> {
  const refusals: Wrong[] = [];
  const { tree, wrong } = resolve(treeOf(boxes as unknown as Inside, refusals));
  // The compiler can't see most of these, and not everybody has one. So here they are, all of them at once.
  const list = new Set([...refusals, ...wrong].map((one) => `  ${one.box}: ${one.what}`));
  if (list.size > 0) {
    throw new Error(`Mistakes in this drawing:\n${[...list].join("\n")}`);
  }
  return tree as Drawing<D>;
}
/** What stands in the place of a box, and is none. */
const NOTHING: Said = { facts: {}, to: [], inside: {}, holds: false, wrong: [NO_BOX] };
function treeOf(boxes: Inside, refusals: Wrong[]): Tree {
  const arrows: Arrow[] = [];
  const read = (inside: Inside, before: string): readonly Box[] =>
    Object.entries(inside).map(([name, one]) => {
      const { facts, to, inside: own, wrong } = one[SAID] ?? NOTHING;
      const path = before + name;
      arrows.push(...to.map((arrow) => ({ from: path, ...arrow })));
      const all = isSmall(name) ? [IS_SMALL, ...wrong] : wrong;
      refusals.push(...all.map((what) => ({ box: path, what })));
      return { name, ...facts, inside: read(own, `${path}.`) };
    });
  return { boxes: read(boxes, ""), arrows };
}
