// The words of the short text: what each one means, and how a box is said with them. What reads
// and what writes stand here together, and a test sends every word there and back.
import { type Facts, isSame, type Kind, KINDS, PLACES, type Side, SIDES } from "#bones/tree";

/** What a word says about a box. A fact that is there as `undefined` is one that it takes away. */
export type Said = { readonly [F in keyof Facts]?: Facts[F] | undefined };

/** Two kinds are called something else here than in code. Models were asked about these names. */
const NAMES = new Map<Kind, string>([
  ["toggle", "switch"],
  ["model", "3D model"],
]);
const nameOf = (kind: Kind): string => NAMES.get(kind) ?? kind;
/** Whoever writes the name from the code is understood as well. */
const kindOf = (word: string): Kind | undefined =>
  KINDS.find((kind) => kind === word || nameOf(kind) === word);

type Means = (...values: readonly string[]) => Said;
const beside = (side: Side): readonly (readonly [says: string, means: Means])[] => [
  [`# ${side} @`, (by, to) => ({ near: [{ side, to, by: Number(by) }] })],
  [`${side} @`, (to) => ({ near: [{ side, to }] })],
];
/** Every word but the kinds and the places. # is a number, @ the name of a state or an address. */
const WORDS: readonly (readonly [says: string, means: Means])[] = [
  ["same as @", (same) => ({ same })],
  ["# x #", (wide, high) => ({ wide: Number(wide), high: Number(high) })],
  ["# wide", (wide) => ({ wide: Number(wide) })],
  ["# high", (high) => ({ high: Number(high) })],
  ["# thick", (thick) => ({ thick: Number(thick) })],
  ["row", () => ({ row: true })],
  ["rest", () => ({ rest: true })],
  ["many", () => ({ many: true })],
  ["scrolls", () => ({ scrolls: true })],
  ["over @", (over) => ({ over })],
  ...SIDES.flatMap(beside),
  ["turned # left", (turned) => ({ turned: Number(turned) })],
  ["turned # right", (turned) => ({ turned: -Number(turned) })],
  ["only in @", (onlyIn) => ({ onlyIn })],
];
const PATTERNS = WORDS.map(([says, means]) => {
  const pattern = says
    .replaceAll("#", String.raw`(\d+(?:\.\d+)?)`)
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
  if (text === "column") {
    return { row: undefined };
  }
  const at = PLACES.find((place) => place === text);
  if (at) {
    return { at };
  }
  for (const { means, pattern } of PATTERNS) {
    const found = pattern.exec(text);
    if (found) {
      return means(...found.slice(1).map(bare));
    }
  }
  return undefined;
}

/** Makes an address as short as it can be. A part used again also names its screen. */
export type Shorten = (address: string, withScreen?: boolean) => string;

const size = ({ wide, high }: Facts): string => {
  if (wide !== undefined && high !== undefined) {
    return `${wide} x ${high}`;
  }
  return wide === undefined ? (high === undefined ? "" : `${high} high`) : `${wide} wide`;
};
/** Everything that a line can say about its box, always in this order. "" when it doesn't. */
const SAYS: readonly ((box: Facts, short: Shorten) => string)[] = [
  ({ same }, short) => (same === undefined ? "" : `same as ${short(same, true)}`),
  ({ kind, words }) =>
    [kind ? nameOf(kind) : [], words === undefined ? [] : JSON.stringify(words)].flat().join(" "),
  size,
  ({ thick }) => (thick === undefined ? "" : `${thick} thick`),
  ({ row }) => (row ? "row" : ""),
  ({ rest }) => (rest ? "rest" : ""),
  ({ many }) => (many ? "many" : ""),
  ({ scrolls }) => (scrolls ? "scrolls" : ""),
  ({ over }, short) => (over === undefined ? "" : `over ${short(over)}`),
  ({ at = "" }) => at,
  ({ near = [] }, short) =>
    near.map(({ side, to, by }) => `${by ?? ""} ${side} ${short(to)}`.trim()).join(", "),
  ({ turned }) =>
    turned === undefined ? "" : `turned ${Math.abs(turned)} ${turned > 0 ? "left" : "right"}`,
  ({ onlyIn }) => (onlyIn === undefined ? "" : `only in ${onlyIn}`),
];
/** What a line says about its box behind the name. */
export const sayFacts = (box: Facts, short: Shorten): string =>
  SAYS.map((say) => say(box, short))
    .filter((said) => said !== "")
    .join(", ");
/** What is different now: "120 wide (was 90 wide), rest, no longer many". */
export function sayNews(before: Facts, after: Facts, short: Shorten): string {
  const [news, gone]: [string[], string[]] = [[], []];
  for (const say of SAYS) {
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
/** Reads the parts of a line. What nobody knows is left out, and so is what contradicts another part. */
export function readPieces(
  parts: readonly string[],
  fail: (what: string) => void,
): readonly Piece[] {
  const pieces: Piece[] = [];
  for (const text of parts) {
    const said = readFact(text);
    if (!said) {
      fail(unknown(text));
      continue;
    }
    const before = new Map(Object.entries(together(pieces)));
    // It can stand beside several boxes. Everything else can only be said once.
    const isOther = ([fact, value]: [string, unknown]): boolean =>
      fact !== "near" && before.has(fact) && !isSame(before.get(fact), value);
    if (Object.entries(said).some(isOther)) {
      fail(leftOut(text, "it contradicts what this line says before"));
    } else {
      pieces.push({ text, said });
    }
  }
  return pieces;
}
/** What several parts of a line say. */
export function together(pieces: readonly Piece[]): Said {
  const near = pieces.flatMap(({ said }) => said.near ?? []);
  const all = Object.assign({}, ...pieces.map(({ said }) => said)) as Said;
  return near.length === 0 ? all : { ...all, near };
}

export const leftOut = (text: string, why: string): string => `\`${text}\` is left out: ${why}`;
/** What is said about a word that nobody knows. */
export function unknown(text: string): string {
  if ((text.match(/"/g) ?? []).length % 2 === 1) {
    return leftOut(text, "a quote is missing");
  }
  const guess = nearest(text);
  const ask = guess === undefined ? "" : `. Did you mean \`${guess}\`?`;
  return `I don't know \`${text}\`, so it's left out${ask}`;
}
/** The word that somebody probably meant, with the numbers, names and quotes as they wrote them. */
function nearest(text: string): string | undefined {
  const [, plain = text, quoted] = QUOTED.exec(text) ?? [];
  const words = plain.split(" ");
  const tries = [...KINDS.map(nameOf), ...PLACES, ...WORDS.map(([says]) => says)].map((says) => {
    // A name at the end can be anything, so only what stands before it is compared.
    const count = says.endsWith("@") ? says.split(" ").length - 1 : words.length;
    const start = words.slice(0, count).join(" ");
    const numbers = [...start.matchAll(/\d+/g)].map(([number]) => number);
    const guess = says
      .replaceAll("#", () => numbers.shift() ?? "9")
      .replace("@", () => words.slice(count).join(" ") || "Home");
    const far = distance(start.replaceAll(/\d+/g, "#"), says.replace(" @", ""));
    return { guess, far, isNear: far <= Math.max(1, Math.floor(start.length / 3)) };
  });
  const [best] = tries.filter(({ isNear }) => isNear).sort((a, b) => a.far - b.far);
  return best && [best.guess, quoted ?? []].flat().join(" ");
}
/** How many letters have to change until one word is the other. */
export function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (const [i, letter] of [...a].entries()) {
    const next = [i + 1];
    for (const [k, other] of [...b].entries()) {
      const swapped = (row[k] ?? 0) + (letter === other ? 0 : 1);
      next.push(Math.min((row[k + 1] ?? 0) + 1, (next[k] ?? 0) + 1, swapped));
    }
    row = next;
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
