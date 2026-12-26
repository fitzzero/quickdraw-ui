// The drawing as typed code: names are keys, facts are a chain, and an arrow stands at the box
// it starts from. A box that holds others says which way they go: `row` or `column`. Only a
// screen needs no word for it. What the screen says stands in brackets behind the kind.
// `draw.d.ts` has the words, so the compiler refuses a wrong one.
import { type Box, type Drawing, type Kind, type Side, short, spots } from "./tree";

/** What a chain starts with. */
export const STARTS: ReadonlyMap<string, Kind | undefined> = new Map<string, Kind | undefined>([
  ["box", undefined],
  ["screen", "screen"],
  ["title", "title"],
  ["text", "text"],
  ["picture", "picture"],
  ["button", "button"],
  ["link", "link"],
  ["field", "field"],
  // `switch` is a word of the language itself.
  ["toggle", "switch"],
  ["model", "3D model"],
  ["service", "service"],
  ["database", "database"],
  ["files", "files"],
  ["queue", "queue"],
  ["job", "job"],
  ["external", "external"],
]);

export const BESIDE: ReadonlyMap<string, Side> = new Map<string, Side>([
  ["behind", "behind"],
  ["inFrontOf", "in front of"],
  ["rightOf", "right of"],
  ["leftOf", "left of"],
  ["above", "above"],
  ["below", "below"],
]);

/** One word of a chain. Without values it has no brackets. */
interface Word {
  readonly word: string;
  readonly values: readonly (string | number)[];
}

type Shorten = (path: string, screen?: boolean) => string;

const say = (word: string, ...values: readonly (string | number)[]): Word => ({ word, values });
const wordFor = <T>(words: ReadonlyMap<string, T>, meaning: T): string =>
  [...words].find(([, one]) => one === meaning)?.[0] ?? "";
const flag = (is: true | undefined, word: string): Word[] => (is ? [say(word)] : []);
const fact = (value: string | number | undefined, word: string): Word[] =>
  value === undefined ? [] : [say(word, value)];

/** Which way the boxes inside go, where that has to be said. */
function wayOf({ kind, row, kids = [] }: Box): "row" | "column" | undefined {
  if (row) {
    return "row";
  }
  return kids.length > 0 && kind !== "screen" ? "column" : undefined;
}

/** What a chain starts with, for this box. */
function startOf(box: Box, shorten: Shorten): Word {
  if (box.same !== undefined) {
    return say("same", shorten(box.same, true));
  }
  if (box.kind === undefined) {
    return say(wayOf(box) ?? "box");
  }
  return say(wordFor(STARTS, box.kind), ...(box.words === undefined ? [] : [box.words]));
}

/** Where a box is, when its neighbors don't say so. */
const placeOf = ({ over, at, near = [], turned }: Box, shorten: Shorten): Word[] => [
  ...fact(over && shorten(over), "over"),
  ...fact(at, "at"),
  ...near.map(({ side, to, by }) =>
    say(wordFor(BESIDE, side), shorten(to), ...(by === undefined ? [] : [by])),
  ),
  ...(turned === undefined ? [] : [say("turned", Math.abs(turned), turned > 0 ? "left" : "right")]),
];

/**
 * A box as a chain, the words always in the same order. Those without brackets come first:
 * right before the boxes inside, one of them would make the formatter break the chain.
 */
function chainOf(box: Box, shorten: Shorten): Word[] {
  const [start, way] = [startOf(box, shorten), wayOf(box)];
  return [
    start,
    ...(way === undefined || way === start.word ? [] : [say(way)]),
    ...flag(box.rest, "rest"),
    ...flag(box.many, "many"),
    ...flag(box.scrolls, "scrolls"),
    ...fact(box.w, "wide"),
    ...fact(box.h, "high"),
    ...fact(box.thick, "thick"),
    ...placeOf(box, shorten),
  ];
}

/** Whether everything inside is there only in one state, and those of one state stand together. */
function inStates(kids: readonly Box[]): boolean {
  const states = kids.map(({ state }) => state);
  const turns = states.filter((state, index) => index === 0 || state !== states[index - 1]);
  return states.every((state) => state !== undefined) && new Set(turns).size === turns.length;
}

/** A line may be this long, as in the rest of the repository. */
const LINE = 100;

/** Words in the quotes that need fewer backslashes, as the formatter wants it. */
function quote(words: string): string {
  const plain = JSON.stringify(words);
  const count = (mark: string): number => words.split(mark).length - 1;
  return count('"') > count("'")
    ? `'${plain.slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'")}'`
    : plain;
}
const key = (name: string): string =>
  /^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u.test(name) ? name : quote(name);
const show = (one: string | number): string => (typeof one === "string" ? quote(one) : String(one));
const print = ({ word, values }: Word): string =>
  values.length === 0 ? word : `${word}(${values.map(show).join(", ")})`;

const hasValues = ({ values }: Word): boolean => values.length > 0;

/** A call with every value on a line of its own. */
const tear = ({ word, values }: Word, pad: string): string =>
  `${word}(\n${values.map((one) => `${pad}  ${show(one)},\n`).join("")}${pad})`;

/** A chain with every call on a line of its own. `last` is how its last word reads. */
function apart(chain: readonly Word[], pad: string, last: string): string {
  const [start, ...rest] = chain;
  // Words without brackets stay with the start, or with the call behind them. But a start with
  // words is a call itself, and stands alone.
  const first = start && hasValues(start) ? 0 : rest.findIndex(hasValues);
  const groups = [
    chain
      .slice(0, first + 1)
      .map(print)
      .join("."),
  ];
  let open = "";
  for (const word of rest.slice(first)) {
    open += `.${word === chain.at(-1) ? last : print(word)}`;
    if (hasValues(word)) {
      groups.push(open);
      open = "";
    }
  }
  return [...groups, ...(open === "" ? [] : [open])].join(`\n${pad}`);
}

interface Laid {
  readonly text: string;
  /** Whether what is inside stands one step further in. */
  readonly isDeep: boolean;
}

/**
 * Writes a chain the way the formatter leaves it: in one line, or with every call on a line
 * of its own when that's too long. `holds` says whether a bracket with boxes comes behind it.
 */
function layOut(chain: readonly Word[], room: number, pad: string, holds: boolean): Laid {
  const last = chain.at(-1);
  const calls = chain.slice(1).filter(hasValues).length;
  const line = chain.map(print).join(".");
  if (!last || calls === 0) {
    return { text: line, isDeep: false };
  }
  // Right before the boxes, a call with two values gets torn apart, unless it shares its line
  // with another one.
  const isTorn = holds && last.values.length > 1;
  // `states({` is a call as well, and a third one makes it a long chain.
  const hasStates = last.word === "states";
  if (line.length > room || (hasStates && chain.filter(hasValues).length > 1)) {
    const deeper = `${pad}  `;
    const end = isTorn ? tear(last, deeper) : print(last);
    return { text: apart(chain, deeper, end), isDeep: hasStates };
  }
  const before = chain.slice(0, -1).map(print);
  const text = isTorn && calls === 1 ? [...before, tear(last, pad)].join(".") : line;
  return { text, isDeep: false };
}

export function write(drawing: Drawing): string {
  const all = spots(drawing);
  const paths = new Map(all.map((spot) => [spot.box, spot.path]));
  const shorten: Shorten = (path, screen = false) => short(all, path, screen);
  const used = new Set(["drawing"]);

  /** One box with everything inside it. `state` is the one that a line around it names. */
  const lines = (box: Box, depth: number, state?: string): string[] => {
    const pad = "  ".repeat(depth);
    const kids = box.kids ?? [];
    const grouped = kids.length > 0 && inStates(kids);
    const arrows = drawing.arrows.filter(({ from }) => from === paths.get(box));
    const chain = [
      ...chainOf(box, shorten),
      ...(state === undefined ? fact(box.state, "onlyIn") : []),
      ...arrows.map(({ to, does }) => say("to", shorten(to), ...(does === "" ? [] : [does]))),
      ...(grouped ? [say("states")] : []),
    ];
    used.add(chain[0]?.word ?? "");
    const end = kids.length === 0 ? "," : "({";
    const room = LINE - pad.length - key(box.name).length - 2 - end.length;
    const { text, isDeep } = layOut(chain, room, pad, kids.length > 0);
    const first = `${pad}${key(box.name)}: ${text}${end}`;
    if (kids.length === 0) {
      return [first];
    }
    const [inner, edge] = isDeep ? [depth + 1, `${pad}  `] : [depth, pad];
    const states = [...new Set(kids.map((kid) => kid.state ?? ""))];
    const inside = grouped
      ? states.flatMap((one) => [
          `${edge}  ${key(one)}: {`,
          ...kids.filter((kid) => kid.state === one).flatMap((kid) => lines(kid, inner + 2, one)),
          `${edge}  },`,
        ])
      : kids.flatMap((kid) => lines(kid, inner + 1));
    return [first, ...inside, `${edge}}),`];
  };

  const boxes = drawing.boxes.flatMap((box, index) => [
    ...(box.kind === "screen" && index > 0 ? [""] : []),
    ...lines(box, 1),
  ]);
  const names = [...used].sort();
  const imports = `import { ${names.join(", ")} } from "./draw";`;
  return [
    imports.length <= LINE ? imports : `import {\n  ${names.join(",\n  ")},\n} from "./draw";`,
    "",
    "export default drawing({",
    ...boxes,
    "});",
    "",
  ].join("\n");
}
