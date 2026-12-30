// Why nobody knows what a button is for when they can't see it. A sign is called like its box, and that helps nobody either as
// long as the box is only called "Button 2". Only what watches a page loads this.
import { isUsed } from "#bones/tree";
import { handsOf, holdsMore, type Part } from "#engine/given";
import { heardName, isPlainName, isSpoken, isToldInside, textsFor } from "#engine/heard";
import type { Cell } from "#engine/page";

/** Nothing comes back when all is well, or when nobody can use the box. */
export function whyNameless(part: Part, cell: Cell): string | undefined {
  const { at, box } = cell;
  const { onPress, called } = handsOf(part.given[at]);
  const isAsked = isUsed(box.kind) || (typeof onPress === "function" && !holdsMore(part, cell));
  if (!isAsked || part.isThere[at] !== true) {
    return undefined;
  }
  if (called === undefined || !isSpoken(called)) {
    return isTold(part, cell) || !isPlainName(box.name)
      ? undefined
      : `whoever can't see it only hears "${heardName(part, cell)}". Call the box by what it does, such as "Open menu"`;
  }
  const words = part.words[at] ?? "";
  return isSpoken(words) && !plain(called).includes(plain(words))
    ? `one sees "${words}", but it's called "${called}". Whoever speaks to their computer says what they see, so that has to be in there`
    : undefined;
}
/** Whether something else says what it's for: its own words, those that stand in it, or a label. */
function isTold(part: Part, cell: Cell): boolean {
  const { at, holds, texts } = cell;
  const isLabelled = texts !== undefined && textsFor(part, cell)[0].length > 0;
  return isLabelled || isSpoken(part.words[at]) || (holds && isToldInside(part, cell));
}
const plain = (words: string): string => words.toLowerCase().replaceAll(/\s+/g, " ").trim();
