// The drawing as typed code: names are keys, facts are a chain, and an arrow stands at the box
// it starts from. `draw.d.ts` has the words, so the compiler refuses a wrong one.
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

/** What a chain starts with, for this box. */
function startOf(box: Box, shorten: Shorten): Word {
  if (box.same !== undefined) {
    return say("same", shorten(box.same, true));
  }
  return say(box.kind === undefined && box.row ? "row" : wordFor(STARTS, box.kind));
}

/** Where a box is, when its neighbors don't say so. */
const placeOf = ({ over, at, near = [], turned }: Box, shorten: Shorten): Word[] => [
  ...fact(over && shorten(over), "over"),
  ...fact(at, "at"),
  ...near.map(({ side, to, by }) =>
    say(wordFor(BESIDE, side), shorten(to), ...(by === undefined ? [] : [by])),
  ),
  ...(turned === undefined ? [] : [say("turned", turned > 0 ? "left" : "right", Math.abs(turned))]),
];

/**
 * A box as a chain, the words always in the same order. Those without brackets come first:
 * right before the boxes inside, one of them would make the formatter break the chain.
 */
function chainOf(box: Box, shorten: Shorten): Word[] {
  const start = startOf(box, shorten);
  return [
    start,
    ...(start.word === "row" ? [] : flag(box.row, "row")),
    ...flag(box.rest, "rest"),
    ...flag(box.many, "many"),
    ...flag(box.scrolls, "scrolls"),
    ...fact(box.words, "says"),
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

const key = (name: string): string =>
  /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
const print = ({ word, values }: Word): string =>
  values.length === 0 ? word : `${word}(${values.map((one) => JSON.stringify(one)).join(", ")})`;

/**
 * Writes a chain the way the formatter leaves it: in one line, or with every call on a line
 * of its own when that's too long. `holds` says whether a bracket with boxes comes behind it.
 */
function layOut(chain: readonly Word[], room: number, pad: string, holds: boolean): string {
  const calls = chain.filter(({ values }) => values.length > 0);
  const [only, ...more] = calls;
  if (holds && only && more.length === 0 && only.values.length > 1) {
    const [before, last] = [chain.slice(0, -1), chain.at(-1)];
    const values = only.values.map((one) => `${pad}  ${JSON.stringify(one)},\n`).join("");
    return `${[...before.map(print), last?.word].join(".")}(\n${values}${pad})`;
  }
  const line = chain.map(print).join(".");
  // `states({` is a call as well, and a third one makes it a long chain.
  const long = chain.at(-1)?.word === "states" && calls.length > 1;
  if (line.length <= room && !long) {
    return line;
  }
  // Words without brackets stay with the start, or with the call behind them.
  const first = chain.findIndex(({ values }, index) => index > 0 && values.length > 0);
  const groups = [chain.slice(0, first).map(print).join(".")];
  let open = "";
  for (const word of chain.slice(first)) {
    open += `.${print(word)}`;
    if (word.values.length > 0) {
      groups.push(open);
      open = "";
    }
  }
  return [...groups, ...(open === "" ? [] : [open])].join(`\n${pad}  `);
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
    const first = `${pad}${key(box.name)}: ${layOut(chain, room, pad, kids.length > 0)}${end}`;
    if (kids.length === 0) {
      return [first];
    }
    const states = [...new Set(kids.map((kid) => kid.state ?? ""))];
    const inside = grouped
      ? states.flatMap((one) => [
          `${pad}  ${key(one)}: {`,
          ...kids.filter((kid) => kid.state === one).flatMap((kid) => lines(kid, depth + 2, one)),
          `${pad}  },`,
        ])
      : kids.flatMap((kid) => lines(kid, depth + 1));
    return [first, ...inside, `${pad}}),`];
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
