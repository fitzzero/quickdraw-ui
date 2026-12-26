// Whether an answer is right. Generous about its form, strict about what it says.
import type { Question } from "./ask";
import { KINDS, means } from "./tree";

/**
 * What an answer consists of: names, a name and a side, a direction and a number, a number,
 * one of the choices, or words from the screen.
 */
export type Reply = "names" | "place" | "size" | "number" | "choice" | "words";

/** Without what doesn't matter: capitals, quotes, stars, spaces, and the end of a sentence. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/["'`*“”„‘’«»]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s.!?;:,]+$/, "");

const noArticle = (text: string): string => text.replace(/^(?:the|an?) /, "");

/** Whether all of these are the same and there is at least one. */
const all = (found: readonly string[], key: string | undefined): boolean =>
  found.length > 0 && found.every((one) => one === key);

const WHAT = [...KINDS, "box", "row", "column", "toggle", "model"].map((word) =>
  word.toLowerCase(),
);
/** What a line may say before a name and behind it: "each service Vint", "Main fill". */
const BEFORE = new RegExp(`^(?:each )?(?:(?:${WHAT.join("|")}) )?`);
const BEHIND = / (?:box|screen|fill)$/;

/** Whether a piece of an answer means the box at this address. */
function isBox(piece: string, path: string, names: readonly string[]): boolean {
  const said = plain(piece).replace(/\s*[>/]\s*/g, ".");
  const short = noArticle(said);
  // Another box may be called just that: "Service Access" doesn't mean "Access".
  const isName = names.some((name) => plain(name) === short);
  const bare = isName ? short : short.replace(BEFORE, "").replace(BEHIND, "");
  return [said, short, bare].some((one) => one !== "" && means(plain(path), one));
}

function isList(answer: string, key: readonly string[], names: readonly string[]): boolean {
  const matches = (pieces: readonly string[]): boolean =>
    pieces.every((piece) => key.some((path) => isBox(piece, path, names))) &&
    key.every((path) => pieces.some((piece) => isBox(piece, path, names)));
  const cut = (at: RegExp): string[] => {
    const pieces = answer.split(at).filter((piece) => plain(piece) !== "");
    // "Nobody; none can always be seen" names one box, and then says that there are no others.
    const said = pieces.filter((piece) => !/^(?:none|no (?:others?|box))\b/.test(plain(piece)));
    return said.length > 0 ? said : pieces;
  };
  // "and" may also be a part of a name, so commas come first.
  return matches(cut(/[,;]/)) || matches(cut(/[,;&]| and /i));
}

const SIDES = new Map([
  ["right", /\bright\b/],
  ["left", /\bleft\b/],
  ["below", /\b(?:below|beneath|under|underneath|down)\b/],
  ["above", /\b(?:above|over|up)\b/],
]);
const DIRECTIONS = new Map([
  ["horizontal", /\b(?:horizontal(?:ly)?|width|wide)\b/],
  ["vertical", /\b(?:vertical(?:ly)?|height|high|tall)\b/],
]);
const found = (text: string, words: ReadonlyMap<string, RegExp>): string[] =>
  [...words].filter(([, word]) => word.test(text)).map(([name]) => name);

const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

function numbersIn(text: string): string[] {
  const words = NUMBERS.flatMap((word, index) =>
    new RegExp(`\\b${word}\\b`).test(text) ? [String(index)] : [],
  );
  return text.match(/\d+/g) ?? words;
}

/** A box and a side, in any order and wording: "Menu, right" or "right of it: Menu". */
function isPlace(
  answer: string,
  [path = "", side]: readonly string[],
  names: readonly string[],
): boolean {
  const any = [...names]
    .sort((a, b) => b.length - a.length)
    .map((name) => plain(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const address = `(?:${any})(?:\\.(?:${any}))*(?![\\w-])`;
  // "right of Menu" names the box that was asked about.
  const text = plain(answer).replace(
    new RegExp(`\\b(?:of|after|from|under|below|beneath) (?:the )?${address}`, "g"),
    (part) => part.split(" ")[0] ?? "",
  );
  const boxes = text.match(new RegExp(`(?<![\\w-])${address}`, "g")) ?? [];
  const rest = text.replace(new RegExp(`(?<![\\w-])${address}`, "g"), " ");
  return (
    boxes.length > 0 &&
    boxes.every((box) => isBox(box, path, names)) &&
    all(found(rest, SIDES), side)
  );
}

function isChoice(answer: string, [letter, words = ""]: readonly string[]): boolean {
  const said = plain(answer);
  const right = noArticle(plain(words));
  if (noArticle(said) === right) {
    return true;
  }
  const [, first, rest = ""] = /^\(?([a-g])\)?(?:[\s).:,-]+(.*))?$/.exec(said) ?? [];
  return first === letter && (rest === "" || noArticle(rest) === right);
}

function isWords(answer: string, words: string): boolean {
  const quoted = /^[^"“”]*["“]([^"“”]*)["”][^"“”]*$/.exec(answer)?.[1];
  return [answer, quoted ?? answer].some((one) => plain(one) === plain(words));
}

/** Whether an answer is right just as it stands. */
function isJustRight({ reply, key, names }: Question, answer: string): boolean {
  if (plain(answer) === "") {
    return false;
  }
  const [first = "", second] = key;
  switch (reply) {
    case "names":
      return isList(answer, key, names);
    case "place":
      return isPlace(answer, key, names);
    case "size":
      return all(found(plain(answer), DIRECTIONS), first) && all(numbersIn(plain(answer)), second);
    case "number":
      return all(numbersIn(plain(answer)), first);
    case "choice":
      return isChoice(answer, key);
    case "words":
      return isWords(answer, first);
  }
}

/**
 * An answer without the remark in brackets behind it, such as "Stock (a guess)". Whoever names
 * another box in there, a number, or says "or", hasn't made up their mind.
 */
function withoutRemark(answer: string, names: readonly string[]): string {
  const [, said = answer, remark = ""] = /^(.*\S)\s*\(([^()]*)\)\W*$/.exec(answer) ?? [];
  const words = ` ${remark.replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  // Names start with a capital letter, and "from the name" isn't the box called Name.
  const isOpen =
    /\bor\b|\d/i.test(remark) ||
    names.some((name) => words.includes(` ${name} `) && !said.includes(name));
  return isOpen ? answer : said;
}

/** Whether an answer is right. */
export const isRight = (question: Question, answer: string): boolean =>
  isJustRight(question, answer) || isJustRight(question, withoutRemark(answer, question.names));

/**
 * The answers by their number. When a number comes twice, the later one counts. A single
 * question may be answered without one.
 */
export function numbered(text: string, asked: number): Map<number, string> {
  const line = /^\W*(?:q(?:uestion)? ?)?(\d+)\W{0,3}[:.)\]–-]\W{0,3}?(\S.*)?$/i;
  const answers = new Map<number, string>();
  for (const row of text.split("\n")) {
    const [, number, answer = ""] = line.exec(row.trim()) ?? [];
    if (number !== undefined) {
      answers.set(Number(number), answer.trim());
    }
  }
  return answers.size === 0 && asked === 1 ? new Map([[1, text.trim()]]) : answers;
}

/** The key of a question, the way somebody would answer it. */
export function inWords({ reply, key }: Question): string {
  const names = key.map((path) => path.split(".").at(-1) ?? path);
  switch (reply) {
    case "names":
    case "place":
      return names.join(", ");
    case "size":
      return key.join(", ");
    case "choice":
    case "number":
    case "words":
      return key[0] ?? "";
  }
}
