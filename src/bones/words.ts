// The words of the short text: what each one means, and how a box is said with them. What reads
// and what writes stand here together, and a test sends every word there and back.
import { saidAs } from "#bones/names";
import {
  asOf,
  type Facts,
  isSame,
  isSwitch,
  type Kind,
  KINDS,
  packedStates,
  PLACES,
  saidStates,
  sayLines,
  type Side,
  SIDES,
} from "#bones/tree";
import { takenAs, TAKES } from "#bones/takes";

/** What a word says about a box. A fact that is there as `undefined` is one that it takes away. */
export type Said = { readonly [F in keyof Facts]?: Facts[F] | undefined };

/** Two kinds are called something else here than in code. Models were asked about these names. */
const NAMES = new Map<Kind, string>([
  ["toggle", "switch"],
  ["model", "3D model"],
]);
export const nameOf = (kind: Kind): string => NAMES.get(kind) ?? kind;
/** Whoever writes the name from the code is understood as well. */
const kindOf = (word: string): Kind | undefined =>
  KINDS.find((kind) => kind === word || nameOf(kind) === word);

type Means = (...values: readonly string[]) => Said;
const beside = (side: Side): readonly (readonly [says: string, means: Means])[] => [
  [`# ${side} @`, (by, to) => ({ near: [{ side, to, by: Number(by) }] })],
  [`${side} @`, (to) => ({ near: [{ side, to }] })],
];
/** These three are said as a number and their own name. */
const SIZES = ["wide", "high", "thick"] as const;
/** These are there or not. */
const FLAGS = [
  ...(["row", "wraps", "column", "several", "table", "rest", "many"] as const),
  ...(["scrolls", "on", "disabled", "placed"] as const),
] as const;
/** One of them can be there in another way as well. */
export const FROM_THE_END = "scrolls from the end";
/** In which state one always sees a part. It's so short that it would be near to many a slip: "a button" means a button. */
const AS = "as @";
/** Every word but the kinds, the places and what a field takes. # is a number, @ the name of a state or an address. */
const WORDS: readonly (readonly [says: string, means: Means])[] = [
  ["same as @", (same) => ({ same })],
  ["example", () => ({ example: true })],
  ["for @", (field) => ({ for: field })],
  ["# x #", (wide, high) => ({ wide: Number(wide), high: Number(high) })],
  ...SIZES.map((fact) => [`# ${fact}`, (size: string) => ({ [fact]: Number(size) })] as const),
  ["# lines", (lines) => ({ lines: Number(lines) })],
  ["up to # lines", (upTo) => ({ lines: { upTo: Number(upTo) } })],
  ...FLAGS.map((fact) => [fact, () => ({ [fact]: true })] as const),
  [FROM_THE_END, () => ({ scrolls: "from the end" })],
  ["over @", (over) => ({ over })],
  ...SIDES.flatMap(beside),
  ["turned # left", (turned) => ({ turned: Number(turned) })],
  ["turned # right", (turned) => ({ turned: -Number(turned) })],
  ["only in @", (onlyIn) => ({ onlyIn })],
  [AS, (as) => ({ as })],
];
/** Other ways chats write these. Read as the board's own words, and never suggested for typos. */
const OTHER_WORDS: readonly (readonly [says: string, means: Means])[] = [
  ["# tall", (high) => ({ high: Number(high) })],
  ["height:? #", (high) => ({ high: Number(high) })],
  ["width:? #", (wide) => ({ wide: Number(wide) })],
  ["# line", (lines) => ({ lines: Number(lines) })],
  ["up to # line", (upTo) => ({ lines: { upTo: Number(upTo) } })],
  ["scrolls (?:from|at) (?:the |its )?(?:end|bottom)", () => ({ scrolls: "from the end" })],
];
const PATTERNS = [...WORDS, ...OTHER_WORDS].map(([says, means]) => {
  // The web counts in px, and so does everybody who knows it.
  const pattern = says
    .replaceAll("#", String.raw`(\d+(?:\.\d+)?)(?: ?px)?`)
    .replace(" x ", " ?[x×] ?")
    .replace("@", "(.+)");
  return { means, pattern: new RegExp(`^${pattern}$`) };
});

/** Something in quotes at the end, and what stands before it. */
const QUOTED = /^(.*?) ?("(?:[^"\\]|\\.)*")$/;
/** \" is a quote and \n a new line, as in JSON. A backslash that means nothing there is a backslash. */
function unquote(text: string): string {
  try {
    return JSON.parse(text) as string;
  } catch {
    return text.slice(1, -1);
  }
}
/** A name or an address without quotes. No name has any, but somebody may have put them around it. */
export const bare = (address: string): string => address.replaceAll('"', "");

/** These say that something isn't so. No drawing needs them, but whoever writes may say it all the same. */
const WITHOUT = new Map<string, Said>([
  // A table puts its rows below each other as well, but a column is none.
  ["column", { row: undefined, wraps: undefined, table: undefined }],
  ["off", { on: undefined }],
  ["enabled", { disabled: undefined }],
  ["as usual", { as: undefined }],
]);
/** What somebody types into a field, said with a word before it as well: "takes an email". */
const TAKING = /^takes (?:an? |the )?(.+)$/;
/** Reads one fact. Nothing comes back when nobody knows the word. */
export function readFact(text: string): Said | undefined {
  const [, word = text, quoted] = QUOTED.exec(text) ?? [];
  const words = quoted === undefined ? {} : { words: unquote(quoted) };
  if (word === "") {
    return words;
  }
  const kind = kindOf(word);
  // A plain box has no word of its own, but code calls it box or column, and so do agents.
  if (kind || word === "box") {
    return { kind, ...words };
  }
  // `example "Ada"` says both at once.
  if (word === "example" && quoted !== undefined) {
    return { example: true, ...words };
  }
  const without = WITHOUT.get(text);
  if (without) {
    return without;
  }
  // "at bottom" is how typed code says it.
  const at = PLACES.find((place) => place === text.replace(/^at (?:the )?/, ""));
  if (at) {
    return { at };
  }
  const [, taken] = TAKING.exec(text) ?? [];
  const takes = taken === undefined ? undefined : takenAs(taken);
  return takes ? { takes } : byPattern(text);
}
/** A word with a number, a name or an address in it. */
function byPattern(text: string): Said | undefined {
  for (const { means, pattern } of PATTERNS) {
    const found = pattern.exec(text);
    if (found) {
      return means(...found.slice(1).map(bare));
    }
  }
  return undefined;
}

const OTHER_FACTS: ReadonlyMap<string, "wide" | "high" | "scrolls" | "takes"> = new Map([
  ["tall", "high"],
  ["height", "high"],
  ["width", "wide"],
  // Whichever way it does that, and whatever that is.
  ["scrolls", "scrolls"],
  ["takes", "takes"],
]);
/** What a box says with this word, for somebody who leaves the value out: "not wide", "not behind". */
export function saidWith(word: string, box: Facts): Said | undefined {
  const mapped = OTHER_FACTS.get(word);
  if (mapped) {
    return { [mapped]: box[mapped] };
  }
  const like = [`# ${word}`, `${word} @`, `${word} # left`];
  const [, means] = WORDS.find(([says]) => like.includes(says)) ?? [];
  const [fact] = means ? (Object.keys(means("", "")) as (keyof Facts)[]) : [];
  return fact === "near"
    ? { near: box.near?.filter(({ side }) => side === word) }
    : fact && { [fact]: box[fact] };
}

/** Makes an address as short as it can be. A part used again also names its screen. And a text for a field finds the nearest one. */
export type Shorten = (address: string, withScreen?: boolean, isField?: boolean) => string;

type Say = (box: Said, short: Shorten) => string;
const [sayWide, sayHigh, sayThick] = SIZES.map(
  (fact): Say =>
    ({ [fact]: size }) =>
      size === undefined ? "" : `${size} ${fact}`,
) as [Say, Say, Say];
const hasBoth = ({ wide, high }: Said): boolean => wide !== undefined && high !== undefined;
const saySize: Say = (box, short) =>
  hasBoth(box) ? `${box.wide} x ${box.high}` : sayWide(box, short) + sayHigh(box, short);
/** Everything that a line can say about its box, always in this order. "" when it doesn't. */
const SAYS: readonly Say[] = [
  ({ same }, short) => (same === undefined ? "" : `same as ${short(same, true)}`),
  (box) =>
    asOf(box)
      .map((one) => `as ${saidAs(one)}`)
      .join(", "),
  ({ kind, words, moreWords = [] }) => {
    const first = [kind ? nameOf(kind) : [], words === undefined ? [] : JSON.stringify(words)]
      .flat()
      .join(" ");
    return [first, ...moreWords.map((one) => JSON.stringify(one))]
      .filter((one) => one !== "")
      .join(", ");
  },
  ({ example }) => (example ? "example" : ""),
  ({ for: field }, short) => (field === undefined ? "" : `for ${short(field, false, true)}`),
  ({ takes }) => (takes === undefined ? "" : `takes ${takes}`),
  saySize,
  ({ lines }) => (lines === undefined ? "" : sayLines(lines)),
  sayThick,
  ...FLAGS.map(
    (fact): Say =>
      (box) =>
        box[fact] === undefined ? "" : box[fact] === true ? fact : FROM_THE_END,
  ),
  ({ over }, short) => (over === undefined ? "" : `over ${short(over)}`),
  ({ at = "" }) => at,
  ({ near = [] }, short) =>
    near.map(({ side, to, by }) => `${by ?? ""} ${side} ${short(to)}`.trim()).join(", "),
  ({ turned }) =>
    turned === undefined ? "" : `turned ${Math.abs(turned)} ${turned > 0 ? "left" : "right"}`,
  (box) =>
    saidStates(box)
      .map((one) => `only in ${saidAs(one)}`)
      .join(", "),
];
/** What a line says about its box behind the name. */
export const sayFacts = (box: Said, short: Shorten): string =>
  SAYS.map((say) => say(box, short))
    .filter((said) => said !== "")
    .join(", ");
const asItIs: Shorten = (address) => address;
/** What is different now: "120 wide (was 90 wide), rest, no longer many". */
export function sayNews(before: Facts, after: Facts, short: Shorten): string {
  const [news, gone]: [string[], string[]] = [[], []];
  // Like goes with like: how high it was says nothing about how wide it is.
  const all = SAYS.flatMap((say) =>
    say === saySize && !(hasBoth(before) && hasBoth(after)) ? [sayWide, sayHigh] : [say],
  );
  for (const say of all) {
    // To make an address short, somebody looks through the whole page. Mostly it's still the same one, and then nobody has to.
    if (say(before, asItIs) === say(after, asItIs)) {
      continue;
    }
    const [was, is] = [say(before, short), say(after, short)];
    if (was !== is && is === "") {
      gone.push(was);
    } else if (was !== is) {
      news.push(was === "" ? is : `${is} (was ${was})`);
    }
  }
  // They stand at the end, so nobody takes a new fact for one of them.
  return [...news, gone.length === 0 ? [] : `no longer ${gone.join(", ")}`].flat().join(", ");
}

/** A part of a line, and what it says about the box. */
export interface Piece {
  readonly text: string;
  readonly said: Said;
}
/**
 * Reads the parts of a line. What nobody knows is left out, and so is what contradicts another part. `was` is what is
 * known about its box already.
 */
export function readPieces(
  parts: readonly string[],
  fail: (what: string) => void,
  was: Facts = {},
): readonly Piece[] {
  const ofKind = kindIn(parts, was);
  const isChoice = ofKind === "choice";
  const before = new Map<string, unknown>();
  const isOther = ([slot, value]: readonly [string, unknown]): boolean =>
    before.has(slot) && !isSame(before.get(slot), value);
  let isState = false;
  const pieces = parts.flatMap((text) => {
    const said = readOwnFact(text, ofKind, before) ?? readFact(text);
    isState = said ? said.onlyIn !== undefined : isState;
    const slots = slotsOf(said ?? {}, isChoice);
    if (!said || slots.some(isOther)) {
      const why = "it contradicts what this line says before";
      fail(said ? leftOut(text, why) : unknown(text, isState));
      return [];
    }
    for (const [slot, value] of slots) {
      before.set(slot, value);
    }
    if (said.moreWords !== undefined) {
      before.set("moreWords", said.moreWords);
    }
    return [{ text, said }];
  });
  const { kind = was.kind } = together(pieces);
  // A switch is off, or a tab that was on. Whoever says it about something else means that it's dead.
  const isLost = ({ text }: Piece): boolean => text === "off" && !isSwitch(kind) && !was.on;
  if (pieces.some(isLost)) {
    fail(leftOut("off", "it isn't on. What is there but can't be used is `disabled`"));
  }
  return pieces.filter((one) => !isLost(one));
}
/** What kind the line makes of its box, before any other parts are weighed against it. */
function kindIn(parts: readonly string[], was: Facts): Kind | undefined {
  for (const text of parts) {
    const said = readFact(text);
    if (said && "kind" in said) {
      return said.kind;
    }
  }
  return was.kind;
}
/**
 * On a choice, `column` opens its options downwards, and further quoted words are its other example options. Elsewhere, a column is what each
 * box is anyway. But nothing stands in a slider, so there it's a mistake (`wrongSlider` in src/bones/resolve.ts).
 */
function readOwnFact(
  text: string,
  kind: Kind | undefined,
  before: ReadonlyMap<string, unknown>,
): Said | undefined {
  if (text === "column" && (kind === "choice" || kind === "slider")) {
    return { column: true };
  }
  if (kind !== "choice") {
    return undefined;
  }
  const [, word = text, quoted] = QUOTED.exec(text) ?? [];
  if (quoted === undefined) {
    return undefined;
  }
  if (!before.has("words")) {
    const base = readFact(text);
    return base && "words" in base ? { ...base, moreWords: undefined } : undefined;
  }
  if (word !== "") {
    return undefined;
  }
  const prior = (before.get("moreWords") as readonly string[] | undefined) ?? [];
  return { moreWords: [...prior, unquote(quoted)] };
}
/** All that is said once. Every side is a slot of its own, so a box can stand between two others. */
const slotsOf = (
  { near = [], onlyIn, as, ...facts }: Said,
  isChoice = false,
): readonly (readonly [string, unknown])[] => [
  ...Object.entries(facts).filter(([key]) => !(isChoice && key === "moreWords")),
  ...(isChoice && (facts.row || facts.column)
    ? [["way", facts.row ? "row" : "column"] as const]
    : []),
  ...saidStates({ onlyIn }).map((one) => [`only in ${one}`, one] as const),
  ...asOf({ as }).map((one) => [`as ${one}`, one] as const),
  ...near.map((one) => [one.side, one] as const),
];
/** What several parts of a line say. */
export function together(pieces: readonly Piece[]): Said {
  const near = new Map(pieces.flatMap(({ said }) => said.near ?? []).map((one) => [one.side, one]));
  const states = packedStates(pieces.flatMap(({ said }) => saidStates(said)));
  const as = packedStates(pieces.flatMap(({ said }) => asOf(said)));
  const all = Object.fromEntries(pieces.flatMap(({ said }) => Object.entries(said))) as Said;
  return {
    ...all,
    ...(states !== undefined && { onlyIn: states }),
    ...(as !== undefined && { as }),
    ...(near.size > 0 && { near: [...near.values()] }),
  };
}

export const leftOut = (text: string, why: string): string => `\`${text}\` is left out: ${why}`;
/** What is said about a word that nobody knows. `isState`: it stands behind the name of a state. */
export function unknown(text: string, isState = false): string {
  if (text.replaceAll(/"(?:[^"\\]|\\.)*"/g, "").includes('"')) {
    return leftOut(text, "a quote is missing");
  }
  const [, taken] = TAKING.exec(text) ?? [];
  const guess = taken === undefined ? nearest(text) : nearTaking(taken);
  if (guess === undefined && taken !== undefined) {
    return `I don't know \`${text}\`, so it's left out. A field takes one of these: ${TAKES.join(", ")}`;
  }
  if (guess === undefined && isState) {
    return leftOut(text, "it looks like another state, and a box is there in one state only");
  }
  const ask = guess === undefined ? "" : `. Did you mean \`${guess}\`?`;
  return `I don't know \`${text}\`, so it's left out${ask}`;
}
const nearTaking = (word: string): string | undefined => {
  const best = nearestOf(word, TAKES);
  return best && `takes ${best}`;
};
/** The word that somebody probably meant, with the numbers, the name and the quotes as they wrote them. */
function nearest(text: string): string | undefined {
  const [, plain = text, quoted = ""] = QUOTED.exec(text) ?? [];
  const name = plain.split(" ").at(-1) ?? "";
  const says = WORDS.flatMap(([one]) => {
    const numbers = plain.match(/\d+/g) ?? [];
    return one === AS ? [] : one.replace("@", name).replaceAll("#", () => numbers.shift() ?? "9");
  });
  const takes = TAKES.map((one) => `takes ${one}`);
  const best = nearestOf(plain, [...KINDS.map(nameOf), ...PLACES, ...takes, ...says]);
  return best && `${best} ${quoted}`.trim();
}
/** The one of these that somebody meant with a slip or two. Nothing, when two are equally near. */
export function nearestOf(word: string, all: readonly string[]): string | undefined {
  if (word.length > 40) {
    // That's no word with a slip in it, and to count them would take long.
    return undefined;
  }
  let far = Math.max(1, Math.floor(word.length / 3)) + 1;
  let best: string | undefined;
  for (const one of all) {
    // A slip can be at one end, but hardly ever at both. And this is quick, which counting isn't.
    const isLike = one[0] === word[0] || one.at(-1) === word.at(-1);
    const slips =
      isLike && Math.abs(one.length - word.length) <= far ? slipsBetween(word, one) : far + 1;
    if (slips < far) {
      [best, far] = [one, slips];
    } else if (slips === far) {
      best = undefined;
    }
  }
  return best;
}
/** How many letters have to change until one word is the other. */
function slipsBetween(a: string, b: string): number {
  // How many it takes from the start of one to each start of the other.
  const row = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (let i = 0; i < a.length; i++) {
    let before = i;
    row[0] = i + 1;
    for (let k = 0; k < b.length; k++) {
      const swapped = before + (a[i] === b[k] ? 0 : 1);
      before = row[k + 1] ?? 0;
      row[k + 1] = Math.min(before + 1, (row[k] ?? 0) + 1, swapped);
    }
  }
  return row[b.length] ?? 0;
}

/** Something in quotes, also when the last quote is missing. Or a mark, or what stands in between. */
const PIECES = /"(?:[^"\\]|\\.)*(?:"|\\?$)|[,:]|[^",:]+/g;
/** Cuts a text at every comma that isn't inside quotes. */
export function split(text: string): readonly string[] {
  const parts = [""];
  for (const [piece] of text.matchAll(PIECES)) {
    if (piece === ",") {
      parts.push("");
    } else {
      parts.push(`${parts.pop() ?? ""}${piece}`);
    }
  }
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}
/** The name at the start of a line, and what stands behind it. No name has a colon or a comma. */
export function head(text: string): readonly [name: string, about: string] {
  let at = 0;
  for (const [piece] of text.matchAll(PIECES)) {
    if (piece === ":" || piece === ",") {
      return [text.slice(0, at).trim(), text.slice(at + 1).trim()];
    }
    at += piece.length;
  }
  return [text.trim(), ""];
}

/** Something in quotes from here on, or a mark that opens it. */
const OPENS = /"(?:[^"\\]|\\.)*"|[“„]|(?<![\p{L}\p{N}])‘([^‘]*?)’(?![\p{L}\p{N}])/gu;
/** Turns outer curly quotes on a line into straight quotes, keeping every quote inside of words as written. */
export function straightQuotes(line: string): string {
  if (!/[“”„‘’]/.test(line)) {
    return line;
  }
  const ends = new Map([
    ["“", nextOf(line, "”")],
    ["„", nextOf(line, "”“")],
  ]);
  const all = new RegExp(OPENS);
  let [said, at] = ["", 0];
  for (let one = all.exec(line); one; one = all.exec(line)) {
    const [mark, single] = one;
    const end = ends.get(mark)?.(all.lastIndex);
    const inner = end === undefined ? single : line.slice(all.lastIndex, end);
    all.lastIndex = end === undefined ? all.lastIndex : end + 1;
    said += line.slice(at, one.index) + (inner === undefined ? mark : inStraight(inner));
    at = all.lastIndex;
  }
  return said + line.slice(at);
}
const inStraight = (words: string): string =>
  `"${words.replaceAll(/\\.|"/g, (one) => (one === '"' ? String.raw`\"` : one))}"`;
/**
 * Where the next of these marks stands from a place on, which never goes back. It only looks at each letter once. So a line
 * with many quotes that never end is read as quickly as any other.
 */
function nextOf(line: string, marks: string): (from: number) => number | undefined {
  let at = 0;
  return (from) => {
    at = Math.max(at, from);
    while (at < line.length && !marks.includes(line.charAt(at))) {
      at += 1;
    }
    return at < line.length ? at : undefined;
  };
}
