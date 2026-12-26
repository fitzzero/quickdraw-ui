// What both wordings share: how a line is taken apart, the facts that read the same in both,
// and what the reader says about a word it doesn't know.
import {
  type Box,
  type Drawing,
  type Facts,
  KINDS,
  type Kind,
  SIDES,
  type Side,
  Wrong,
} from "./tree";

export const PLACES = [
  "middle",
  "left",
  "right",
  "top",
  "bottom",
  "top left",
  "top right",
  "bottom left",
  "bottom right",
] as const;

/** Every fact that both wordings write in the same way, once each. */
export const SHARED = [
  "390 x 844",
  "280 wide",
  "64 high",
  "12 thick",
  "scrolls",
  ...PLACES,
  ...SIDES.map((side) => `${side} Home`),
  "400 behind Home",
  "turned 30 left",
  "turned 30 right",
];

export const isKind = (word: string): word is Kind => KINDS.some((kind) => kind === word);
const isSide = (word: string): word is Side => SIDES.some((side) => side === word);

export function quote(words: string): string {
  if (words.includes('"')) {
    throw new Error(`words can't hold a quote: ${words}`);
  }
  return `"${words}"`;
}

/** A name or an address without the quotes that somebody may have put around it. */
export const bare = (name: string): string => name.replace(/^"(.*)"$/, "$1");

/** Cuts a text at every comma that isn't inside quotes. */
export function split(text: string): string[] {
  const parts = text.match(/(?:[^",]|"[^"]*"?)+/g) ?? [];
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/** What stands before the first colon that isn't inside quotes, and what stands after it. */
export function head(text: string): [before: string, after: string] {
  const before = /^(?:[^":]|"[^"]*"?)*/.exec(text)?.[0] ?? "";
  return [before.trim(), text.slice(before.length + 1).trim()];
}

export function checkName(name: string, words?: string): void {
  if (name === "") {
    throw new Error("this box needs a name");
  }
  if (!/[.:,"]|->/.test(name)) {
    return;
  }
  throw new Error(
    words === name
      ? `words with . : or , need a name of their own, like Hint: text "${words}"`
      : `a name can't hold . : , or quotes: ${name}`,
  );
}

/** How far two words are apart: how many letters have to change. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (const [i, letter] of [...a].entries()) {
    const next = [i + 1];
    for (const [j, other] of [...b].entries()) {
      const swap = (row[j] ?? 0) + (letter === other ? 0 : 1);
      next.push(Math.min((row[j + 1] ?? 0) + 1, (next[j] ?? 0) + 1, swap));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/** Says that a word means nothing here, and which known one is nearest. */
export function unknown(word: string, known: readonly string[]): Error {
  // A number says nothing about which word was meant.
  const plain = (text: string): string => text.replace(/\d+/g, "0");
  const [near] = known
    .map((other) => ({ other, far: distance(plain(word), plain(other)) }))
    .sort((a, b) => a.far - b.far);
  const guess = near && near.far <= Math.max(1, Math.floor(word.length / 3)) ? near.other : "";
  return new Error(`I don't know "${word}"${guess === "" ? "" : `, did you mean "${guess}"?`}`);
}

/** A fact that reads the same in both wordings. */
export function readShared(text: string): Facts | undefined {
  const size = /^(\d+) x (\d+)$/.exec(text);
  if (size) {
    return { w: Number(size[1]), h: Number(size[2]) };
  }
  const one = /^(\d+) (wide|high|thick)$/.exec(text);
  if (one) {
    const side = one[2] === "wide" ? "w" : "h";
    return { [one[2] === "thick" ? "thick" : side]: Number(one[1]) };
  }
  const turned = /^turned (\d+) (left|right)$/.exec(text);
  if (turned) {
    return { turned: Number(turned[1]) * (turned[2] === "left" ? 1 : -1) };
  }
  const near = /^(?:(\d+) )?(behind|in front of|right of|left of|above|below) (.+)$/.exec(text);
  const side = near?.[2];
  if (near && side !== undefined && isSide(side)) {
    const by = near[1] === undefined ? {} : { by: Number(near[1]) };
    return { near: [{ side, to: bare(near[3] ?? ""), ...by }] };
  }
  if (text === "scrolls") {
    return { scrolls: true };
  }
  return PLACES.some((place) => place === text) ? { at: text } : undefined;
}

/** Adds a fact to a box. The same kind of fact can't be there twice, only places can. */
export function take(box: Facts, fact: Facts, text: string): void {
  const { near, ...rest } = fact;
  for (const key of Object.keys(rest) as (keyof Facts)[]) {
    if (box[key] !== undefined) {
      throw new Error(`"${text}" doesn't go with what this line says before it`);
    }
  }
  Object.assign(box, rest, near && { near: [...(box.near ?? []), ...near] });
}

export function sizes({ w, h, thick }: Facts): string[] {
  const flat = [
    ...(w === undefined ? [] : [h === undefined ? `${w} wide` : `${w} x ${h}`]),
    ...(h === undefined || w !== undefined ? [] : [`${h} high`]),
  ];
  return thick === undefined ? flat : [...flat, `${thick} thick`];
}

/** Writes an address as short as it can be. */
export type Shorten = (path: string) => string;

export function places({ at, near = [], turned }: Facts, shorten: Shorten): string[] {
  return [
    ...(at === undefined ? [] : [at]),
    ...near.map(({ side, to, by }) => `${by ? `${by} ` : ""}${side} ${shorten(to)}`),
    ...(turned === undefined
      ? []
      : [`turned ${Math.abs(turned)} ${turned > 0 ? "left" : "right"}`]),
  ];
}

/** How far a row is indented. */
const indent = (row: string): number => row.length - row.trimStart().length;

export interface Line {
  readonly line: number;
  /** How many levels it's indented. */
  readonly depth: number;
  readonly text: string;
}

/** The lines of a text that say something. */
export function lines(text: string): Line[] {
  return text.split("\n").flatMap((raw, index) => {
    const said = raw.trim();
    const space = raw.slice(0, indent(raw));
    if (said === "") {
      return [];
    }
    if (space.includes("\t") || space.length % 2 === 1) {
      throw new Wrong(index + 1, "indent with two spaces a level");
    }
    return [{ line: index + 1, depth: space.length / 2, text: said }];
  });
}

/** Runs `act` for one line. When that fails, the error names the line. */
export function onLine<T>(line: number, act: () => T): T {
  try {
    return act();
  } catch (error) {
    throw error instanceof Wrong
      ? error
      : new Wrong(line, error instanceof Error ? error.message : "");
  }
}

/** Takes everything off that isn't around a line this deep. The last one left is around it. */
export function closeTo(open: { depth: number }[], depth: number): void {
  while ((open.at(-1)?.depth ?? -1) >= depth) {
    open.pop();
  }
  if (depth !== (open.at(-1)?.depth ?? -1) + 1) {
    throw new Error("indented too far");
  }
}

/** Empties a row and everything inside it, and says how many rows that were. */
function drop(rows: string[], at: number): number {
  const own = indent(rows[at] ?? "");
  const after = rows.findIndex(
    (row, index) => index > at && row.trim() !== "" && indent(row) <= own,
  );
  const gone = [...rows.keys()]
    .slice(at, after === -1 ? undefined : after)
    .filter((index) => rows[index]?.trim() !== "");
  for (const index of gone) {
    rows[index] = "";
  }
  return gone.length;
}

/** A turn that no drawing has. A box that gets it is never the same as another one. */
export const SPOILED = 9999;

/**
 * Reads as much of a text as can be read. A box with a fact that can't be read is there, so
 * what is inside it keeps its place, but it isn't the box it was. A line that can't be read
 * at all is dropped, with everything inside. `lost` counts the dropped ones.
 */
export function readMost(
  read: (text: string) => Drawing,
  text: string,
): { drawing: Drawing; lost: number } {
  const rows = text.split("\n");
  const tried = new Map<number, number>();
  let lost = 0;
  for (;;) {
    try {
      return { drawing: read(rows.join("\n")), lost };
    } catch (error) {
      if (!(error instanceof Wrong) || (rows[error.line - 1] ?? "").trim() === "") {
        throw error;
      }
      const at = error.line - 1;
      const row = rows[at] ?? "";
      const [name, facts] = head(row.trim());
      const times = tried.get(at) ?? 0;
      tried.set(at, times + 1);
      const space = row.slice(0, indent(row));
      if (facts !== "" && times === 0) {
        rows[at] = `${space}${name}: turned ${SPOILED} left`;
      } else if (facts !== "" && times === 1) {
        // It may be a line that has no facts, but holds others.
        rows[at] = space + name;
        lost += 1;
      } else {
        lost += drop(rows, at) - (times === 2 ? 1 : 0);
      }
    }
  }
}

/** Name and words of a box. Words that are also its name stand there once. */
export const naming = (box: Box): string => (box.words === box.name ? quote(box.name) : box.name);
