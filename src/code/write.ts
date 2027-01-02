// Writes a drawing as typed code, the way the formatter leaves it.
import { short } from "#bones/address";
import { FieldFinder } from "#bones/field-finder";
import {
  asOf,
  type Box,
  entries,
  isMistake,
  type Lines,
  saidStates,
  type Side,
  type Tree,
  WRONG,
} from "#bones/tree";
import { named } from "#code/names";

const BESIDE: Readonly<Record<Side, string>> = {
  behind: "behind",
  "in front of": "inFrontOf",
  "right of": "rightOf",
  "left of": "leftOf",
  above: "above",
  below: "below",
};

/** One word of a chain. Without values it has no brackets. */
interface Word {
  readonly word: string;
  readonly values: readonly (string | number)[];
}

const say = (word: string, ...values: readonly (string | number | undefined)[]): Word => ({
  word,
  values: values.filter((one): one is string | number => one !== undefined),
});
const flag = (is: string | true | undefined, word: string): Word[] => (is ? [say(word)] : []);
const fact = (value: string | number | undefined, word: string): Word[] =>
  value === undefined ? [] : [say(word, value)];
const linesWord = (lines: Lines | undefined): Word[] =>
  typeof lines === "object" ? fact(lines.upTo, "linesUpTo") : fact(lines, "lines");
/** `label` is a text, and the path that of the field that it's for. */
type Shorten = (path: string, screen?: boolean, label?: Box) => string;

function startWord(box: Box, way: "row" | "column" | undefined, shorten: Shorten): Word {
  if (box.same !== undefined) {
    return say("same", shorten(box.same, true));
  }
  if (box.kind === undefined) {
    return say(box.table ? "table" : (way ?? "box"));
  }
  return say(box.kind, box.words, ...(box.moreWords ?? []));
}

function wayWord(box: Box, way: "row" | "column" | undefined): Word[] {
  if (box.kind === undefined && box.same === undefined) {
    return [];
  }
  // A screen goes downwards without saying so.
  return way === "row" || (way === "column" && box.kind !== "screen") ? [say(way)] : [];
}

function chainOf(box: Box, shorten: Shorten): Word[] {
  const way = box.row ? "row" : box.column || box.inside?.length ? "column" : undefined;
  const { near = [], turned } = box;
  const over = box.over === undefined ? undefined : shorten(box.over);
  const field = box.for === undefined ? undefined : shorten(box.for, false, box);
  return [
    startWord(box, way, shorten),
    ...asOf(box).map((one) => say("as", one)),
    ...flag(box.example, "example"),
    ...fact(field, "for"),
    ...fact(box.takes, "takes"),
    ...wayWord(box, way),
    ...flag(box.wraps, "wraps"),
    ...flag(box.several, "several"),
    ...flag(box.rest, "rest"),
    ...flag(box.many, "many"),
    ...flag(box.scrolls, box.scrolls === true ? "scrolls" : "scrollsFromTheEnd"),
    ...flag(box.on, "on"),
    ...flag(box.disabled, "disabled"),
    ...fact(box.wide, "wide"),
    ...fact(box.high, "high"),
    ...linesWord(box.lines),
    ...fact(box.thick, "thick"),
    ...fact(over, "over"),
    ...fact(box.at, "at"),
    ...near.map(({ side, to, by }) => say(BESIDE[side], shorten(to), by)),
    ...(turned === undefined
      ? []
      : [say("turned", Math.abs(turned), turned > 0 ? "left" : "right")]),
    ...flag(box.placed, "placed"),
  ];
}

const canBeStateKey = (state: string | undefined): state is string =>
  state !== undefined && !/^\d+$/.test(state) && !(state in {});
/** The state by which a box stands among others. That something is wrong with a field, each of its texts says by itself. */
function firstState(box: Box): string | undefined {
  const [first] = saidStates(box);
  return first === WRONG && isMistake(box) ? undefined : first;
}

/** Whether everything inside is there only in a state, and those of one state stand together. */
function inStates(kids: readonly Box[]): boolean {
  if (kids.length === 0 || !kids.every((kid) => canBeStateKey(firstState(kid)))) {
    return false;
  }
  const states = kids.map(firstState);
  const turns = states.filter((state, index) => index === 0 || state !== states[index - 1]);
  return new Set(turns).size === turns.length;
}

const LINE = 100;

/** Words in the quotes that need fewer backslashes, as the formatter wants it. */
function quote(words: string): string {
  const plain = JSON.stringify(words);
  const count = (mark: string): number => words.split(mark).length - 1;
  if (count('"') <= count("'")) {
    return plain;
  }
  const body = plain
    .slice(1, -1)
    .replace(/\\.|'/g, (match) => (match === '\\"' ? '"' : match === "'" ? "\\'" : match));
  return `'${body}'`;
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

/** Where a file takes its words from, unless somebody says another place. */
export const WORDS = "@fitzzero/quickdraw-ui/draw";

/**
 * A drawing as a file of typed code. Its names begin with a capital letter there, also those that have a small one on a board, and
 * its arrows and places go along. For whatever else names a box, `addressInCode` says how it's called in the file. `from` is where
 * that takes its words from, when that's another place than this package.
 */
export function writeCode(
  raw: Tree,
  { from = WORDS }: { readonly from?: string | undefined } = {},
): string {
  const { tree } = named(raw);
  const [all, fields] = [
    new Map(entries(tree).map((entry) => [entry.box, entry])),
    new FieldFinder(tree),
  ];
  const shorten: Shorten = (path, screen = false, label = undefined) => {
    const entry = label && all.get(label);
    return entry ? fields.short(path, entry) : short(tree, path, screen);
  };
  const used = new Set(["drawing"]);
  /** One box with everything inside it. `state` is the one that a line around it names. */
  const lines = (box: Box, depth: number, state?: string): string[] => {
    const pad = "  ".repeat(depth);
    const kids = box.inside ?? [];
    const grouped = inStates(kids);
    const arrows = tree.arrows.filter((arrow) => arrow.from === all.get(box)?.path);
    const ownStates = saidStates(box).filter((one) => one !== state);
    const chain = [
      ...chainOf(box, shorten),
      ...ownStates.map((one) => say("onlyIn", one)),
      ...arrows.map(({ to, does }) => say("to", shorten(to), does === "" ? undefined : does)),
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
    const states = [...new Set(kids.map((kid) => firstState(kid) ?? ""))];
    const inside = grouped
      ? states.flatMap((one) => [
          `${edge}  ${key(one)}: {`,
          ...kids
            .filter((kid) => firstState(kid) === one)
            .flatMap((kid) => lines(kid, inner + 2, one)),
          `${edge}  },`,
        ])
      : kids.flatMap((kid) => lines(kid, inner + 1));
    return [first, ...inside, `${edge}}),`];
  };
  const boxes = tree.boxes.flatMap((box, index) => [
    ...(box.kind === "screen" && index > 0 ? [""] : []),
    ...lines(box, 1),
  ]);
  const names = [...used].sort();
  const imports = `import { ${names.join(", ")} } from "${from}";`;
  return [
    imports.length <= LINE ? imports : `import {\n  ${names.join(",\n  ")},\n} from "${from}";`,
    "",
    "export default drawing({",
    ...boxes,
    "});",
    "",
  ].join("\n");
}
