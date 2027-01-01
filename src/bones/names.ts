// What a box can be called: every notation has to be able to write it, and code to use it.
import type { Box } from "#bones/tree";

/**
 * What `fill` calls a box's own values. They stand beside the names of the boxes inside it. A new word there doesn't belong in
 * this list: a stored board can have any other name, and typed code has no small ones.
 */
const TAKEN = [
  "is",
  "says",
  "to",
  "value",
  "on",
  "onPress",
  "onType",
  "onEnter",
  "onToggle",
  "onClose",
] as const;
export const IS_SMALL =
  "start this name with a capital letter, because small words are those of fill";
export type Small =
  | ("a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m")
  | ("n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z");
/** Whether it could be a word of `fill` one day. In typed code no name is. On a board, people write as they like. */
export const isSmall = (name: string): boolean => /^[a-z]/.test(name);
export const IS_A_NUMBER = "a number alone can't be a name, so put a word before it";
export const HAS_A_MARK = "a name can't hold . : , / quotes or ->";

/** Why a box can't have this name, if it can't. */
export function wrongName(name: string): string | undefined {
  // Code keeps the boxes in an object, and an object puts whole numbers first.
  if (/^-?\d+$/.test(name)) {
    return IS_A_NUMBER;
  }
  if (TAKEN.some((word) => word === name)) {
    return IS_SMALL;
  }
  // An object has some names already, such as toString. TypeScript 5.9 crashes on them.
  if (name in {}) {
    return `"${name}" is a word of JavaScript, so give the box another name`;
  }
  return wrongState(name);
}

/** Why a state can't be called this, if it can't. */
export function wrongState(name: string): string | undefined {
  if (name === "") {
    return "a name can't be empty";
  }
  if (/[.:,/"]|->|^```|\\$/.test(name)) {
    return `${HAS_A_MARK}: ${name}`;
  }
  return isOneLine(name)
    ? undefined
    : `a name can't start or end with a space, or go on in a new line: "${name}"`;
}

/** What the short text reads as an arrow. Whoever writes one in a chat has more than one sign for it. */
export const ARROW = /->|=>|→|⟶|[–—]>/;
/** What a name can hold, and the short text would take for something else: an arrow, or the quotes that a phone makes. */
const SIGN = new RegExp(`${ARROW.source}|[“”„‘]`);
const SIGNS = new RegExp(SIGN, "g");
export const hasSign = (text: string): boolean => SIGN.test(text);
/**
 * A name or an address as the short text says it, with quotes around what isn't meant there: `Checkout "→" Paid`. When all of
 * it stands in quotes, two more say that it's a name alone, and not also what the box says.
 */
export function saidAs(name: string): string {
  const signs = [...name.matchAll(SIGNS)];
  const [from = 0, last] = [signs[0]?.index, signs.at(-1)];
  if (!last) {
    return name;
  }
  const to = last.index + last[0].length;
  const said = `${name.slice(0, from)}"${name.slice(from, to)}"${name.slice(to)}`;
  return from === 0 && to === name.length ? `${said}""` : said;
}
/** The name that `saidAs` has said. All other quotes stay, and no name can hold those. */
export const nameSaid = (said: string): string =>
  said.replaceAll(/"([^"]+)"(?:"")?/g, (all, held: string) => (SIGN.test(held) ? held : all));

/** Something in straight quotes, or what stands between two of those. */
const QUOTED = /"(?:[^"\\]|\\.)*"|[^"]+/g;
/**
 * A short text from before 0.3, which had those signs in its names without any quotes. But it always said an arrow as ` -> `. So
 * every other sign outside of quotes belongs to a name. What an arrow does stays as it is.
 */
export const withOlderNames = (text: string): string =>
  text
    .split("\n")
    .map((raw) => {
      const line = raw.trimStart();
      const [name = ""] = line.startsWith('"') ? [] : (/^[^:,]*/.exec(line) ?? []);
      const about = line.slice(name.length);
      const said = name
        .split(" -> ")
        .map((end) => saidAs(end))
        .join(" -> ");
      const facts = about.replaceAll(QUOTED, (one) =>
        one.startsWith('"') ? one : one.replaceAll(SIGNS, (sign) => `"${sign}"`),
      );
      const indent = raw.slice(0, raw.length - line.length);
      return `${indent}${said}${name.includes(" -> ") ? about : facts}`;
    })
    .join("\n");

/** Nobody reads a longer one. */
const MOST = 60;
/** These words without what no name can have. That can leave nothing of them. */
export const cleaned = (words: string): string =>
  words
    .replaceAll(/->|[.:,/"`\\\p{Cc}\u2028\u2029]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, MOST)
    .trim();

/** Whether a text fits into the short text without quotes. */
export const isOneLine = (text: string): boolean =>
  text === text.trim() && !/[\p{Cc}\u2028\u2029]/u.test(text);

/** What a board calls the box that it puts around two others, so that they stand side by side. */
export const ROW = "Row";
/** And so that they stand below each other. */
export const COLUMN = "Column";
/**
 * Whether a box only puts others in order. Nobody drew it, so it shows nothing itself. That ends when it
 * gets a name of its own or a kind. And one of many is meant to be seen, as is what lies on top.
 */
export const isUndrawn = ({ name, kind, many, over, same }: Box): boolean =>
  !(kind ?? many ?? over ?? same) && /^(Row|Column)( \d+)?$/.test(name);
/** Whether a name only says what a box is, and not what it's for. A board gives such a name to each new box. */
export const isPlainName = (name: string): boolean =>
  name === "" ||
  /^(box|row|column|table|screen|button|link|text|title|picture|image|icon|field|choice|toggle|switch|tick|slider|model)( ?\d+)?$/i.test(
    name,
  );
/** Whether two pages are the same one for two devices, such as "Sign in" and "Sign in phone": one more word says which. */
export const isPair = (left: string, right: string): boolean =>
  right.startsWith(`${left} `) && /^\s*\S+\s*$/.test(right.slice(left.length + 1));
