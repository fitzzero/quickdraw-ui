// The words of a drawing as running code. Each one adds a fact and hands on a new chain.
// words.ts has their types, and check.ts what the compiler refuses in a whole drawing.
import {
  canBeExample,
  canBeOff,
  canBeOn,
  canHaveLines,
  ONLY_AGAIN,
  ONLY_FIELD,
  resolve,
  wrongSize,
} from "#bones/resolve";
import {
  asOf,
  type Arrow,
  type Box,
  type Facts,
  type Kind,
  packedStates,
  type Place,
  type Side,
  statesOf,
  type Tree,
} from "#bones/tree";
import type { Drawing, Right, Tops } from "#draw/check";
import {
  HOLDS_NOTHING,
  NOTHING_OWN,
  ONLY_SPOKEN,
  ONLY_TURNED,
  ONLY_USED,
  SAY_WHICH,
  SAYS_NOTHING,
  TWIN,
  WORDS_FIRST,
} from "#draw/sentences";
import type { Holder, Part, Plain, Says, SaysField, SaysTurned, Screen } from "#draw/words";

/** What a chain has said so far. */
interface Said {
  readonly facts: Facts;
  readonly to: readonly Pick<Arrow, "to" | "does">[];
  readonly inside: Inside;
  /** Whether it can hold boxes. */
  readonly holds: boolean;
  /** Where it stands in its file, when a tool reads it. */
  readonly line?: number;
}
export const SAID = Symbol("said");
/** Called with words it says them, called with boxes it holds them. */
export interface Chain {
  (what: string | Inside): Chain;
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
  example: word((from) => only(from, canBeExample, ONLY_SPOKEN, { example: true })),
  on: word((from) => only(from, canBeOn, ONLY_TURNED, { on: true })),
  disabled: word((from) => only(from, canBeOff, ONLY_USED, { disabled: true })),
  row: word((from) => hold(from, { row: true })),
  column: word((from) => hold(from, {})),
  wide: given((from, wide: number) => add(from, { wide })),
  high: given((from, high: number) => add(from, { high })),
  lines: given((from, lines: number) => only(from, canHaveLines, ONLY_FIELD, { lines })),
  linesUpTo: given((from, upTo: number) =>
    only(from, canHaveLines, ONLY_FIELD, { lines: { upTo } }),
  ),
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
    if (why !== undefined) {
      throw new Error(why);
    }
    return add(from, { turned: side === "left" ? degrees : -degrees });
  }),
  onlyIn: given((from, onlyIn: string) => withState(from, onlyIn)),
  as: given((from, as: string) => {
    const { facts, ...said } = from[SAID];
    if (facts.same === undefined) {
      throw new Error(ONLY_AGAIN);
    }
    const all = packedStates([...asOf(facts), as]);
    return chain({ ...said, facts: { ...facts, ...(all !== undefined && { as: all }) } });
  }),
  to: given((from, to: string, does?: string) => {
    const said = from[SAID];
    return chain({ ...said, to: [...said.to, { to, does: does ?? "" }] });
  }),
  states: given((from, states: Readonly<Record<string, Inside>>) => from(together(states))),
}) as object;

function add(from: Chain, facts: Facts): Chain {
  const said = from[SAID];
  const twice = Object.keys(facts).find((fact) => fact in said.facts);
  if (twice !== undefined) {
    throw new Error(`"${twice}" is said twice`);
  }
  return chain({ ...said, facts: { ...said.facts, ...facts } });
}
/** A fact that only some boxes can have. */
function only(from: Chain, isFor: (box: Facts) => boolean, why: string, facts: Facts): Chain {
  if (!isFor(from[SAID].facts)) {
    throw new Error(why);
  }
  return add(from, facts);
}
/** Makes a row or a column of a box. A screen is a column until it says `row`. */
function hold(from: Chain, facts: Facts): Chain {
  const { holds, facts: before } = from[SAID];
  if (holds && before.kind !== "screen") {
    throw new Error("a box is a row or a column, not both");
  }
  const { [SAID]: said } = add(from, facts);
  return chain({ ...said, holds: true });
}
/** Another state that has to hold as well. One from `.states` comes first, so the writer groups by it. */
function withState(from: Chain, state: string, isOuter = false): Chain {
  const said = from[SAID];
  const before = statesOf(said.facts);
  const onlyIn = packedStates(isOuter ? [state, ...before] : [...before, state]);
  return chain({ ...said, facts: { ...said.facts, ...(onlyIn !== undefined && { onlyIn }) } });
}
/** The boxes of all states, and each one knows its state. */
function together(states: Readonly<Record<string, Inside>>): Inside {
  const boxes = Object.entries(states).flatMap(([onlyIn, inside]) =>
    Object.entries(inside).map(([name, box]) => [name, withState(box, onlyIn, true)] as const),
  );
  const names = boxes.map(([name]) => name);
  const twin = names.find((name, at) => names.indexOf(name) !== at);
  if (twin !== undefined) {
    // An object would keep only the last one, and nobody would notice.
    throw new Error(`"${twin}" ${TWIN}`);
  }
  return Object.fromEntries(boxes);
}
/** Why these words or boxes can't stand in the brackets, if they can't. */
function refuse(
  { facts, holds }: Said,
  what: string | Inside,
  isStart: boolean,
): string | undefined {
  if (facts.same !== undefined) {
    return NOTHING_OWN;
  }
  const isPlain = facts.kind === undefined;
  if (typeof what !== "string") {
    return holds ? undefined : isPlain ? HOLDS_NOTHING : SAY_WHICH;
  }
  return isPlain ? SAYS_NOTHING : isStart ? undefined : WORDS_FIRST;
}
function chain(said: Said, isStart = false): Chain {
  const next = (what: string | Inside): Chain => {
    const why = refuse(said, what, isStart);
    if (why !== undefined) {
      throw new Error(why);
    }
    return typeof what === "string" ? add(self, { words: what }) : chain({ ...said, inside: what });
  };
  const self = Object.assign(next, { [SAID]: said });
  Object.setPrototypeOf(self, WORDS);
  return self;
}

/** The same chain, and it knows its line. */
export const onLine = (from: Chain, line: number): Chain => chain({ ...from[SAID], line });

/** The types know more than a running chain does. This is the one place where the two meet. */
const start = <T>(facts: Facts, holds = false): T =>
  chain({ facts, to: [], inside: {}, holds }, true) as T;
const kind = <const K extends Kind>(one: K): Says<K> => start({ kind: one });

/** A plain box that holds nothing. */
export const box: Plain<"box"> = start({});
/** A box that holds others, from left to right. */
export const row: Holder<"row"> = start({ row: true }, true);
/** A box that holds others, from top to bottom. */
export const column: Holder<"column"> = start({}, true);
/** A page. What is inside goes from top to bottom, unless it says `row`. */
export const screen: Screen = start({ kind: "screen" }, true);

/** A heading: `title("Your chats")`. Without words, code gives them. */
export const title = kind("title");
/** Words to read: `text("No chats yet.")`. Without words, code gives them. */
export const text = kind("text");
/** A photo, an icon or a chart. */
export const picture = kind("picture");
/** Something to press: `button("Save")`. */
export const button: SaysTurned<"button"> = start({ kind: "button" });
/** It leads to another page: `link("Home")`. Code says where, such as "/home". */
export const link: SaysTurned<"link"> = start({ kind: "link" });
/** Something to type into. Its words stand there while it's empty. */
export const field: SaysField = start({ kind: "field" });
/** A switch, to turn something on and off. */
export const toggle: SaysTurned<"toggle"> = start({ kind: "toggle" });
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
  const { tree, wrong } = resolve(treeOf(boxes as unknown as Inside));
  if (wrong.length > 0) {
    // The compiler can't see these. So here they are, all of them at once.
    const list = wrong.map((one) => `  ${one.box}: ${one.what}`);
    throw new Error(`Mistakes in this drawing:\n${list.join("\n")}`);
  }
  return tree as Drawing<D>;
}
function treeOf(boxes: Inside): Tree {
  const arrows: Arrow[] = [];
  const read = (inside: Inside, before: string): readonly Box[] =>
    Object.entries(inside).map(([name, one]) => {
      const { facts, to, inside: own } = one[SAID];
      const path = before + name;
      arrows.push(...to.map((arrow) => ({ from: path, ...arrow })));
      return { name, ...facts, inside: read(own, `${path}.`) };
    });
  return { boxes: read(boxes, ""), arrows };
}
