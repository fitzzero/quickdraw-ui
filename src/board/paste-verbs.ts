// Lines that change a board, as somebody writes them who has read the language once. Which text is meant that way, and
// what is forgiven: a sentence around them, a capital, an arrow without its verb, and a name that a later line adds.
import { LISTED } from "#board/paste-read";
import type { Lies } from "#board/rows";
import { readSideAxis } from "#board/settle";
import { noteList, splitColonFree } from "#board/split-lines";
import { isAboutSteps, removedBy, saysStep } from "#board/walk-lines";
import { isIn, seek } from "#bones/address";
import {
  arrowLine,
  asksIn,
  canonicalVerb,
  isPlace,
  splitMove,
  splitSwap,
  unlisted,
} from "#bones/lines";
import { readArrow, rowsIn, type WrongLine } from "#bones/text";
import type { Tree } from "#bones/tree";
import { bare, head, readFact, split } from "#bones/words";

const VERB =
  /^(line\s+up|put|write|add|create|set|change|move|rename|remove|delete|swap)(?=[\s:]|$)\s*/i;
/** These are only about a board. No box is ever called so, and `tellBoard` knows them with a capital. */
const ON_BOARD = new Set(["line up", "put", "write"]);
const IN_QUOTES = /^"(?:[^"\\]|\\.)*"$/;

/** What stands behind a verb. */
interface Rest {
  readonly raw: string;
  readonly subject: string;
  readonly parts: readonly string[];
  readonly isQuoted: boolean;
  /** Whether it names something that is on the board. */
  readonly isThere: boolean;
  readonly tree: Tree;
}
const isSide = (part: string): boolean => readSideAxis(part) !== undefined;
/** A remark can also stand at a box. */
const isAt = (part: string): boolean => isSide(part) || /^(?:at|on) /i.test(part);
/** Whether one of these pieces says something about a box that only the language does. */
const saysMore = (parts: readonly string[]): boolean =>
  parts.some((part) => isPlace(part) || isSide(part) || readFact(part.replace(/^not? /, "")));
/** What it takes so that a line with this verb surely is one. "Add a map later" begins with a verb, too. */
const SURE: Readonly<Record<string, (rest: Rest) => boolean>> = {
  add: ({ parts }) => saysMore(parts),
  set: ({ parts }) => saysMore(parts),
  move: ({ parts }) => saysMore(parts),
  put: ({ parts }) => parts.some(isSide),
  write: ({ isQuoted, parts }) => isQuoted && parts.some(isAt),
  rename: ({ isQuoted, isThere, parts }) => (isQuoted || isThere) && parts.length === 1,
  remove: ({ isQuoted, isThere, parts }) => (isQuoted || isThere) && parts.length === 0,
  swap: ({ raw, tree }) => {
    const pair = splitSwap(raw);
    return pair !== undefined && isOn(tree, pair[0]) && isOn(tree, pair[1]);
  },
  "line up": ({ isQuoted, subject, parts, tree }) =>
    isQuoted ? parts.length > 0 : subject === "" && parts.some((name) => isOn(tree, name)),
};
const isOn = (tree: Tree, name: string): boolean =>
  typeof seek(tree, bare(name)) === "object" ||
  typeof seek(tree, bare(name).replaceAll(" > ", ".")) === "object";

/** Whether a line is about the walk, and not about a box. */
export const isStep = (said: string, tree: Tree): boolean =>
  isAboutSteps(said, (name) => isOn(tree, name));

/** Whether a line surely changes something. Between ``` marks, its verb says enough. */
export function isChange(said: string, { tree, notes }: Lies, isMarked: boolean): boolean {
  if (!isStep(said, tree)) {
    return changesBox(said, tree, isMarked);
  }
  const isThere = (number: number): boolean =>
    number <= noteList(notes).filter(({ step }) => step).length;
  return isMarked || saysStep(said) || isThere(removedBy(said) ?? Infinity);
}
function changesBox(said: string, tree: Tree, isMarked: boolean): boolean {
  const { isLower, verb, rest } = verbOf(said);
  if (verb === "") {
    const arrow = /^(?:arrow|connect):?\s+/i.test(said)
      ? arrowLine(said, (name) => isOn(tree, name))
      : undefined;
    const parsed = arrow === undefined ? undefined : readArrow(arrow.slice(4));
    return Boolean(parsed && (isMarked || isOn(tree, parsed.from) || isOn(tree, parsed.to)));
  }
  const [subject, about] = splitUp(verb, rest, tree);
  const [isThere, isQuoted] = [isOn(tree, subject), IN_QUOTES.test(subject)];
  // A page can be called "Add card".
  if (!isLower && !ON_BOARD.has(verb) && !isThere && !isQuoted) {
    return false;
  }
  const isArrow = readArrow(rest) !== undefined;
  return (
    isMarked ||
    isArrow ||
    SURE[verb]?.({ raw: rest, subject, parts: split(about), isQuoted, isThere, tree }) === true
  );
}
/** The box that a line is about, and what it says about it. Some leave out the colon between them. */
function splitUp(verb: string, rest: string, tree: Tree): readonly [string, string] {
  const [subject, about] =
    verb === "move" ? splitMove(rest, (name) => isOn(tree, name)) : head(rest);
  const free = about === "" ? splitColonFree(rest) : undefined;
  return free && (IN_QUOTES.test(free[0]) || isOn(tree, free[0])) ? free : [subject, about];
}
function verbOf(said: string): {
  readonly word: string;
  readonly isLower: boolean;
  readonly verb: string;
  readonly rest: string;
} {
  const [all = "", raw = ""] = VERB.exec(said) ?? [];
  const word = raw.replace(/\s+/, " ");
  const lower = word.toLowerCase();
  return {
    word,
    isLower: word === lower,
    verb: canonicalVerb(lower),
    rest: said.slice(all.length).trim(),
  };
}

/** The name of a block in a chat, and its buttons. */
const LABEL = /^(?:(?:plain ?)?text|quickdraw|copy(?: code)?|edit)$/i;
/** How a sentence ends. */
const ENDS = /[.!?:…]["”’)]*$/;
/** A sentence that goes on or ends in a piece of a line. What stands in quotes is free, and an address has no spaces. */
const isInSentence = (part: string): boolean =>
  /[.:](?:\s|$)|[!?…]$/.test(part.replaceAll(/"(?:[^"\\]|\\.)*"/g, ""));
/** Whether a row can't be a line of the language. One that was meant as such has a verb, an arrow or a fact in it. */
function isProse(row: string): boolean {
  const said = unlisted(row);
  const { isLower, verb } = verbOf(said);
  const parts = split(head(said)[1]).filter((part) => !isInSentence(part));
  const isLine =
    saysStep(said) || (verb !== "" && isLower) || readArrow(said) !== undefined || saysMore(parts);
  return !isLine && (LABEL.test(row) || LISTED.test(row) || ENDS.test(said));
}
/**
 * The same text without the sentences around its lines. Somebody who marks a whole answer in a chat gets them along, but
 * not the ``` marks between. The others keep their numbers.
 */
export function withoutProse(text: string): string {
  const [rows, lines] = [rowsIn(text), text.split("\n")];
  const least = rows.reduce((so, { indent }) => Math.min(so, indent), Infinity);
  rows.forEach(({ line, indent, text: row }, k) => {
    // With something in it, it's a box, whatever that is called.
    const isAlone = (rows[k + 1]?.indent ?? least) <= indent;
    if (indent === least && isAlone && isProse(row)) {
      lines[line - 1] = "";
    }
  });
  return lines.join("\n");
}

/** The pages that are there once all of these lines are done. */
export function pagesWith(tree: Tree, lines: readonly string[]): ReadonlySet<string> {
  const added = lines.flatMap((said) => {
    const [subject, about] = head(said.replace(/^(?:add|create) /i, ""));
    return split(about).includes("screen") ? [bare(subject)] : [];
  });
  return new Set([...tree.boxes.map(({ name }) => name), ...added]);
}
/** One of several such lines as it was meant. `isFirst` is for one that is in no other box. */
export function meant(
  said: string,
  isFirst: boolean,
  tree: Tree,
  pages: ReadonlySet<string>,
): string {
  if (isStep(said, tree)) {
    return said;
  }
  const arrow = arrowLine(said, (name) => isOn(tree, name));
  if (arrow !== undefined) {
    return arrow;
  }
  const { word, verb } = verbOf(said);
  if (verb !== "" && (!isFirst || ON_BOARD.has(verb))) {
    return said;
  }
  if (verb !== "") {
    const rest = said.slice(word.length).trim();
    return `${verb} ${verb === "add" ? inItsPage(rest, tree, pages) : rest}`;
  }
  const parts = split(head(said)[1]);
  const isBox = parts.length > 0 && parts.every((part) => readFact(part));
  return isFirst && isBox ? `add ${inItsPage(said, tree, pages)}` : said;
}
/** Whatever lies over a page stands in it, such as a dialog. Not everybody says that, so this adds its address. */
function inItsPage(rest: string, tree: Tree, pages: ReadonlySet<string>): string {
  const [subject, about] = head(rest);
  const parts = split(about);
  const [over] = parts.flatMap((part) => /^over (.+)$/.exec(part)?.[1] ?? []).map(bare);
  const isElsewhere = parts.some((part) => part === "screen" || isPlace(part) || isSide(part));
  if (over === undefined || isElsewhere || /\.| > /.test(subject)) {
    return rest;
  }
  const found = seek(tree, over);
  const page = pages.has(over) ? over : typeof found === "object" && found.path.split(".")[0];
  return page ? `${page}.${rest}` : rest;
}

const FITS = /^"(.+)" fits \d+ boxes: (.+)$/;
/**
 * A dialog that has just come has a "Cancel", and so has another one on the board. An arrow to that name means the new
 * one. `added` are the boxes that these lines add. Nothing comes back when no arrow gets any clearer.
 */
export function clearer(
  lines: readonly string[],
  wrong: readonly WrongLine[],
  added: readonly string[],
): readonly string[] | undefined {
  const next = [...lines];
  for (const { line, what } of wrong) {
    const [, name = "", all = ""] = FITS.exec(what) ?? [];
    const [own, ...more] = all.split(", ").filter((path) => added.some((one) => isIn(path, one)));
    const [, start = "", said = ""] =
      /^(\s*(?:add|create) )(.+)$/i.exec(lines[line - 1] ?? "") ?? [];
    const arrow = readArrow(said);
    if (own !== undefined && more.length === 0 && arrow) {
      const [from, to] = [arrow.from, arrow.to].map((end) => (end === name ? own : end));
      next[line - 1] = `${start}${from} -> ${to}${arrow.does && ": "}${arrow.does}`;
    }
  }
  return next.some((line, k) => line !== lines[k]) ? next : undefined;
}

/** Nobody writes more boxes than that in each other from the inside out. */
const ROUNDS = 10;
/**
 * A line can name what only a later one adds. So whatever can't be done yet goes once more behind all others, for as
 * long as that helps. What is wrong in the end has the number that its line has in the text.
 */
export function inAnyOrder<T extends { readonly wrong: readonly WrongLine[] }>(
  lines: readonly string[],
  tell: (lines: string) => T,
  /** Whether a line has to stay where it is. */
  isFixed: (line: string) => boolean,
): T {
  const inOrder = (all: readonly number[]): string => all.map((k) => lines[k]).join("\n");
  let order: readonly number[] = lines.map((_, k) => k);
  let told = tell(inOrder(order));
  for (let round = 0; round < ROUNDS && told.wrong.length > 0; round++) {
    const next = lateLast(order, inOrder(order), told.wrong, isFixed);
    const then = tell(inOrder(next));
    if (then.wrong.length >= told.wrong.length) {
      break;
    }
    [told, order] = [then, next];
  }
  const wrong = told.wrong.map(({ line, what }) => ({ line: (order[line - 1] ?? 0) + 1, what }));
  return { ...told, wrong };
}
/** The same lines with those behind all others that can't be done. A box goes with all that is in it. */
function lateLast(
  order: readonly number[],
  text: string,
  wrong: readonly WrongLine[],
  isFixed: (line: string) => boolean,
): readonly number[] {
  const isWrong = new Set(wrong.map(({ line }) => line));
  const late = asksIn(text)
    .filter(({ said }) => !isFixed(said))
    .map(({ line, below }) => [line, ...below.map((row) => row.line)])
    .filter((own) => own.some((line) => isWrong.has(line)))
    .flat();
  const isLate = new Set(late);
  return [
    ...order.filter((_, k) => !isLate.has(k + 1)),
    ...late.map((line) => order[line - 1] ?? 0),
  ];
}
