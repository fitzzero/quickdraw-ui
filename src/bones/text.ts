// The short text of a drawing: one line is one box, and the arrows stand at the end. It's for
// talking and for the board. A repository keeps a drawing as typed code.
import { seek, short, wrongLevel } from "#bones/address";
import { withFacts } from "#bones/anew";
import { FieldFinder } from "#bones/field-finder";
import { Hints } from "#bones/hints";
import { ARROW, HAS_A_MARK, nameSaid, saidAs, wrongName } from "#bones/names";
import { inOrder, type Lost, type Written } from "#bones/resolve";
import { type Arrow, type Box, entries, entriesOf, type Entry, type Tree } from "#bones/tree";
import {
  bare,
  head,
  leftOut,
  nameOf,
  readFact,
  readPieces,
  type Said,
  sayFacts,
  type Shorten,
  split,
  straightQuotes,
  together,
} from "#bones/words";

/** A drawing as short text. What `readText` makes of it says the same. */
export function writeText(tree: Tree): string {
  const fields = new FieldFinder(tree);
  return writeWith(tree, (address, withScreen, from) =>
    from ? fields.short(address, from) : short(tree, address, withScreen),
  );
}
/** The same with other addresses than the shortest ones. `from` is the text whose field that is. */
export function writeWith(
  tree: Tree,
  shorten: (address: string, withScreen?: boolean, from?: Entry) => string,
): string {
  const lines = entries(tree).flatMap((entry, k) => {
    const { box, path, parent } = entry;
    const say: Shorten = (address, withScreen, isField) =>
      saidAs(shorten(address, withScreen, isField ? entry : undefined));
    const line = "  ".repeat(path.split(".").length - 1) + sayBox(box, say);
    return box.kind === "screen" && !parent && k > 0 ? ["", line] : [line];
  });
  const arrows = tree.arrows.map((arrow) => sayArrow(arrow, (address) => saidAs(shorten(address))));
  return [...lines, ...(arrows.length > 0 ? ["", ...arrows] : []), ""].join("\n");
}
/** A box as its line says it. When its name is also what it says, it stands there once, in quotes. */
export function sayBox({ name, inside: _inside, ...facts }: Box, shorten: Shorten): string {
  const { words, ...others } = facts;
  const isSameWords = words === name && facts.moreWords === undefined;
  const about = sayFacts(isSameWords ? others : facts, shorten);
  const said = isSameWords ? JSON.stringify(name) : saidAs(name);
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
  /**
   * Nothing is lost: it stands in the drawing as somebody has written it. But one sees nothing of it yet, such as a part in a state
   * that nobody has drawn.
   */
  readonly isHint?: true;
}
/** A drawing that was read line by line, and what had to be left out of it. */
export interface ReadLines {
  readonly tree: Tree;
  readonly wrong: readonly WrongLine[];
}

/** Reads a short text. It never throws: what can't be read is left out, and has its line in `wrong`. */
export function readText(text: string): ReadLines {
  const wrong: WrongLine[] = [];
  const fail: Fail = (line, what) => {
    wrong.push({ line, what });
  };
  const { boxes, arrows, lineOf } = readRows(rowsIn(text), fail);
  const [hints, written]: [Hints, Written] = [new Hints(), new Map()];
  const tell = (lost: Lost): void => fail(lineOf(lost.of), sayLost(lost));
  const tree = inOrder({ boxes, arrows }, tell, seek, false, written);
  hints.from(written, lineOf);
  return { tree, wrong: [...wrong, ...hints.in(tree)].sort((a, b) => a.line - b.line) };
}
// Whoever reads single lines wants to say the same.
export { Hints } from "#bones/hints";

/** Hears what is wrong in a line. */
export type Fail = (line: number, what: string) => void;

/** A line that says something. */
export interface Row {
  readonly line: number;
  /** How many spaces stand before it. A tab counts as two. */
  readonly indent: number;
  readonly text: string;
}
export const rowsIn = (text: string): readonly Row[] =>
  text.split("\n").flatMap((raw, k) => {
    const [said, start] = [raw.trim(), raw.length - raw.trimStart().length];
    // Whoever copies a text out of a chat often brings the marks around it along.
    return said === "" || /^```\w*$/.test(said)
      ? []
      : [
          {
            line: k + 1,
            indent: raw.slice(0, start).replaceAll("\t", "  ").length,
            text: straight(said),
          },
        ];
  });

/** With straight quotes, so nothing else here has to know others. But what an arrow does stays as somebody has said it. */
function straight(said: string): string {
  const line = straightQuotes(said);
  const [ends] = head(line);
  const at = said.search(/[:,]/);
  return line === said || at === -1 || !readArrow(ends) ? line : ends + said.slice(at);
}

/** What some rows say. Nothing in it has been looked up yet. */
export interface Drawn {
  readonly boxes: readonly Box[];
  readonly arrows: readonly Arrow[];
  readonly lineOf: (one: Box | Arrow) => number;
}
export function readRows(rows: readonly Row[], fail: Fail): Drawn {
  const lines = new Map<Box | Arrow, number>();
  const arrows: Arrow[] = [];
  const read: Read[] = [];
  const levelOf = levels(rows, fail);
  let last = -1;
  for (const row of rows) {
    const { line, text } = row;
    const arrow = readArrow(text);
    if (arrow) {
      arrows.push(arrow);
      lines.set(arrow, line);
      continue;
    }
    last = levelOf(row, last + 1);
    const why = wrongLevel(last);
    if (why === undefined) {
      read.push({ line, level: last, box: readBox(text, (what) => fail(line, what)) });
    } else {
      fail(line, why);
    }
  }
  return { boxes: nest(read, lines), arrows, lineOf: (one) => lines.get(one) ?? 0 };
}
/**
 * Says how many boxes are around a row. A level is two spaces. When every row fits four, it's four.
 * A whole text may stand further in, as it does in the middle of a chat.
 */
function levels(rows: readonly Row[], fail: Fail): (row: Row, deepest: number) => number {
  const least = rows.reduce((so, { indent }) => Math.min(so, indent), Infinity);
  const wide = rows.every(({ indent }) => (indent - least) % 4 === 0) ? 4 : 2;
  return ({ line, indent }, deepest) => {
    const spaces = indent - least;
    const level = Math.floor(spaces / wide);
    if (spaces % wide !== 0) {
      fail(line, `indented by ${spaces} spaces, and a level is ${wide}`);
    }
    if (level > deepest) {
      fail(line, "indented too far, so it counts as inside the box above");
    }
    return Math.min(level, deepest);
  };
}
interface Read {
  readonly line: number;
  readonly level: number;
  readonly box: Box;
}
/** Puts every box into the one around it. From the last row on, what is in a box is ready before it. */
function nest(read: readonly Read[], lines: Map<Box | Arrow, number>): readonly Box[] {
  const ready: Box[][] = [];
  for (const { line, level, box: own } of [...read].reverse()) {
    const inside = ready[level + 1] ?? [];
    ready[level + 1] = [];
    const box = inside.length === 0 ? own : { ...own, inside: inside.reverse() };
    lines.set(box, line);
    (ready[level] ??= []).push(box);
  }
  return (ready[0] ?? []).reverse();
}

/** Says what is left out and why, with the words of its line. */
export function sayLost({ what, of, gone }: Lost): string {
  if (gone) {
    return leftOut(
      sayFacts(gone, (address) => address),
      what,
    );
  }
  if (!("name" in of)) {
    return what;
  }
  // Somebody took a whole sentence for the name: "Nothing here."
  const kind = nameOf(of.kind ?? "text");
  const why =
    of.words === of.name && what.startsWith(HAS_A_MARK)
      ? `words with . : , / or quotes need a name of their own, like Hint: ${kind} ${JSON.stringify(of.words)}`
      : what;
  // A box that can't stay takes along what is in it, and nobody shall look for that.
  const count = entriesOf(of).length - 1;
  const all = count === 1 ? "the box" : `the ${count} boxes`;
  return count === 0 ? why : `${why}. So ${all} in it can't stay either`;
}
/** Reads the line of a box. */
function readBox(line: string, fail: (what: string) => void): Box {
  const [first, about] = head(line);
  return named(first, together(readPieces(split(about), fail)));
}
const QUOTED_NAME = /^"(?:[^"\\]|\\.)*"$/;
/** A box with its name, which stands in quotes when it's also what the box says: `"Save": button`. */
export function named(first: string, facts: Said): Box {
  const inQuotes = QUOTED_NAME.test(first) ? readFact(first)?.words : undefined;
  const name = inQuotes ?? nameSaid(first);
  const hasMark = wrongName(name)?.startsWith(HAS_A_MARK) === true;
  // A box without a kind says nothing. Then somebody has put quotes around a name, unless those words can't be a name.
  const isSaid =
    inQuotes !== undefined && facts.words === undefined && (facts.kind !== undefined || hasMark);
  return withFacts({ name }, isSaid ? { ...facts, words: name } : facts);
}

/** Reads the line of an arrow. Nothing comes back when it's the line of a box. */
export function readArrow(line: string): Arrow | undefined {
  const [ends, does] = head(line);
  // What stands in quotes is a name, also when it looks like an arrow.
  const masked = ends.replaceAll(/"(?:[^"\\]|\\.)*"/g, (name) => "x".repeat(name.length));
  const found = ARROW.exec(masked);
  if (!found) {
    return undefined;
  }
  const [from, to] = [ends.slice(0, found.index), ends.slice(found.index + found[0].length)].map(
    (end) => bare(end).trim(),
  );
  return !from || !to ? undefined : { from, to, does };
}
