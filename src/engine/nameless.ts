// Why nobody knows what a button is for when they can't see it. A sign is called like its box, and that helps nobody either as
// long as the box is only called "Button 2". Only what watches a page loads this.
import { isUsed } from "#bones/tree";
import { handsOf, type Part } from "#engine/given";
import { calledIn, isSpoken, isToldInside } from "#engine/heard";
import type { Cell } from "#engine/page";

/** Names that say what a box is, and not what it's for. A board gives each new box such a name. */
const PLAIN =
  /^(box|row|column|screen|button|link|text|title|picture|image|icon|field|toggle|switch|model)( ?\d+)?$/i;

/** Nothing comes back when all is well, or when nobody can use the box. */
export function whyNameless(part: Part, cell: Cell): string | undefined {
  const { at, box, holds, holdsUsed } = cell;
  const words = part.words[at] ?? "";
  const { onPress, called } = handsOf(part.given[at]);
  const isAsked = isUsed(box.kind) || (typeof onPress === "function" && !holdsUsed);
  if (!isAsked || part.isThere[at] !== true) {
    return undefined;
  }
  if (called === undefined || !isSpoken(called)) {
    const isTold = isSpoken(words) || (holds && isToldInside(part, cell));
    return isTold || !PLAIN.test(box.name)
      ? undefined
      : `whoever can't see it only hears "${calledIn(part, cell)}". Call the box by what it does, such as "Open menu"`;
  }
  return isSpoken(words) && !plain(called).includes(plain(words))
    ? `one sees "${words}", but it's called "${called}". Whoever speaks to their computer says what they see, so that has to be in there`
    : undefined;
}
const plain = (words: string): string => words.toLowerCase().replaceAll(/\s+/g, " ").trim();
