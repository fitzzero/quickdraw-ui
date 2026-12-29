// A whole board as it's stored, and read again: maybe by another version. A number says which words it can have in it. So an
// older version leaves it alone, and doesn't store it without those that it can't read.
import { unknownBeside } from "#board/check";
import type { Start } from "#board/wire";
import { readText, type WrongLine, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";

/**
 * Goes up by one with each change after which a stored board or a stroke can say something that it couldn't before: a word,
 * a kind of change, or something beside the drawing. `kept/README.md` says how, and a test asks for it.
 */
export const KNOWS = 1;

/**
 * Comes to a page in the place of the board when a newer version has written that than the one that the server has. The
 * server sends it over the same line.
 */
export interface Newer {
  readonly isNewer: true;
}

/**
 * A newer version has written this board, and this one can't read all of it. Nothing is wrong with it: a server leaves it as
 * it's stored, and tells its pages.
 */
export class NewerBoard extends Error implements Newer {
  override readonly name = "NewerBoard";
  readonly isNewer = true;
  constructor(words: unknown) {
    super(
      `A newer version has written this board. It can have words up to number ${String(words)} in it, and this version knows those up to ${KNOWS}`,
    );
  }
}

/** Whether something that came is more than this version can read. When the number is no number, nobody knows. */
export function isNewer(item: object): boolean {
  const { isNewer: is, words = 0 } = item as { isNewer?: unknown; words?: unknown };
  return is === true || !(Number(words) <= KNOWS);
}

/** What a room makes of a stored board. */
export interface Read extends Pick<Start, "original"> {
  readonly tree: Tree;
  /** What it couldn't read. What stands beside the drawing has no lines, so that's line 0. */
  readonly wrong: readonly WrongLine[];
}
/** Reads a stored board, or throws a `NewerBoard`. What it can't read stays with the board, as it came. */
export function readStored(start: Start): Read {
  if (isNewer(start)) {
    throw new NewerBoard(start.words);
  }
  const { text, beside } = start;
  const { tree, wrong: lines } = readText(text);
  const wrong = [...unknownBeside(beside).map((what) => ({ line: 0, what })), ...lines];
  const original = wrong.length > 0 ? { text, beside } : start.original;
  return { tree, wrong, ...(original && { original }) };
}
/** What a room stores of its drawing. */
export const stored = (
  tree: Tree,
  { original }: Pick<Read, "original">,
): Pick<Start, "text" | "words" | "original"> => ({
  ...{ text: writeText(tree), words: KNOWS },
  ...(original && { original }),
});
