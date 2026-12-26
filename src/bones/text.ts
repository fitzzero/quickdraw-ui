// The short text of a drawing: one line is one box, and the arrows stand at the end. It's for
// talking and for the board. A repository keeps a drawing as typed code.
import { short } from "#bones/address";
import { inOrder, withFacts } from "#bones/resolve";
import { type Arrow, type Box, entries, type Tree } from "#bones/tree";
import {
  bare,
  head,
  readPieces,
  type Said,
  sayFacts,
  type Shorten,
  split,
  together,
} from "#bones/words";

/** A drawing as short text. What `readText` makes of it says the same. */
export function writeText(tree: Tree): string {
  const shorten: Shorten = (address, withScreen) => short(tree, address, withScreen);
  const lines = entries(tree).flatMap(({ box, path, parent }, k) => {
    const line = "  ".repeat(path.split(".").length - 1) + sayBox(box, shorten);
    return box.kind === "screen" && !parent && k > 0 ? ["", line] : [line];
  });
  const arrows = tree.arrows.map((arrow) => sayArrow(arrow, shorten));
  return [...lines, ...(arrows.length > 0 ? ["", ...arrows] : []), ""].join("\n");
}
/** A box as its line says it. When its name is also what it says, it stands there once, in quotes. */
export function sayBox({ name, inside: _inside, ...facts }: Box, shorten: Shorten): string {
  const { words, ...others } = facts;
  const about = sayFacts(words === name ? others : facts, shorten);
  const said = words === name ? `"${name}"` : name;
  return about === "" ? said : `${said}: ${about}`;
}
/** An arrow as its line says it. */
export function sayArrow({ from, to, does }: Arrow, shorten: Shorten): string {
  const ends = `${shorten(from)} -> ${shorten(to)}`;
  return does === "" ? ends : `${ends}: ${does}`;
}

/** Something that can't be read or can't be, and where it stands. */
export interface WrongLine {
  /** Its line, or its place in a list of changes. The first one is 1. */
  readonly line: number;
  readonly what: string;
}
/** A drawing that was read line by line, and what had to be left out of it. */
export interface ReadLines {
  readonly tree: Tree;
  readonly wrong: readonly WrongLine[];
}

/** Reads a short text. It never throws: what can't be read is left out, and has its line in `wrong`. */
export function readText(text: string): ReadLines {
  const wrong: WrongLine[] = [];
  const lines = new Map<Box | Arrow, number>();
  const arrows: Arrow[] = [];
  const rows: Row[] = [];
  const said = text.split("\n").map((raw, k) => ({ line: k + 1, raw, text: raw.trim() }));
  const written = said.filter((one) => one.text !== "" && !FENCE.test(one.text));
  const levelOf = levels(written.map(({ raw }) => raw));
  for (const { line, raw, text: own } of written) {
    const fail = (what: string): void => {
      wrong.push({ line, what });
    };
    const arrow = readArrow(own);
    if (arrow) {
      arrows.push(arrow);
      lines.set(arrow, line);
    } else {
      const depth = levelOf(raw, (rows.at(-1)?.depth ?? -1) + 1, fail);
      rows.push({ line, depth, box: readBox(own, fail) });
    }
  }
  const tree = inOrder({ boxes: nest(rows, lines), arrows }, ({ what, of, isGone }) => {
    wrong.push({ line: lines.get(of) ?? 0, what: isGone ? what + withIt(of) : what });
  });
  return { tree, wrong: wrong.sort((a, b) => a.line - b.line) };
}
/** Whoever copies a text out of a chat often brings the marks around it along. */
export const FENCE = /^```\w*$/;

/** A box that can't stay takes along what is in it, and nobody shall look for that. */
function withIt(of: Box | Arrow): string {
  const count = "name" in of ? size(of) - 1 : 0;
  return count === 0
    ? ""
    : `. So ${count === 1 ? "the box" : `the ${count} boxes`} in it can't stay either`;
}
const size = ({ inside = [] }: Box): number => inside.reduce((sum, box) => sum + size(box), 1);

/**
 * Says how many boxes are around a line. A level is two spaces, or a tab. When every line fits
 * four, a level is four. A whole text may stand further in, as it does in the middle of a chat.
 */
function levels(
  lines: readonly string[],
): (line: string, deepest: number, fail: (what: string) => void) => number {
  const wide = (line: string): number =>
    [...line.slice(0, line.length - line.trimStart().length)].reduce(
      (sum, space) => sum + (space === "\t" ? 2 : 1),
      0,
    );
  const all = lines.map(wide);
  const least = Math.min(...all);
  const level = all.every((one) => (one - least) % 4 === 0) ? 4 : 2;
  return (line, deepest, fail) => {
    const spaces = wide(line) - least;
    const depth = Math.floor(spaces / level);
    if (spaces % level !== 0) {
      fail(`indented by ${spaces} spaces, and a level is ${level}`);
    }
    if (depth > deepest) {
      fail("indented too far, so it counts as inside the box above");
    }
    return Math.min(depth, deepest);
  };
}

interface Row {
  readonly line: number;
  /** How many boxes are around it. */
  readonly depth: number;
  readonly box: Box;
}
/** Puts every box into the one around it. From the last line on, what is in a box is ready before it. */
function nest(rows: readonly Row[], lines: Map<Box | Arrow, number>): readonly Box[] {
  const ready: Box[][] = [];
  for (const { line, depth, box: own } of [...rows].reverse()) {
    const inside = ready[depth + 1] ?? [];
    ready[depth + 1] = [];
    const box = inside.length === 0 ? own : { ...own, inside: inside.reverse() };
    lines.set(box, line);
    (ready[depth] ??= []).push(box);
  }
  return (ready[0] ?? []).reverse();
}

/** Reads the line of a box. */
function readBox(line: string, fail: (what: string) => void): Box {
  const [first, about] = head(line);
  return named(first, together(readPieces(split(about), fail)));
}
/** A box with its name, which stands in quotes when it's also what the box says: `"Save": button`. */
export function named(first: string, facts: Said): Box {
  const inQuotes = /^"([^"]*)"$/.exec(first)?.[1];
  const name = inQuotes ?? first;
  // A box without a kind says nothing. Then somebody has put quotes around a name, and that's all.
  const isSaid = inQuotes !== undefined && facts.kind !== undefined && facts.words === undefined;
  return withFacts({ name }, isSaid ? { ...facts, words: name } : facts);
}

/** Reads the line of an arrow. Nothing comes back when it's the line of a box. */
export function readArrow(line: string): Arrow | undefined {
  const [ends, does] = head(line);
  const [, from, to] = /^((?:[^"]|"[^"]*")+?) *-> *(.+)$/.exec(ends) ?? [];
  return from === undefined || to === undefined
    ? undefined
    : { from: bare(from), to: bare(to), does };
}
