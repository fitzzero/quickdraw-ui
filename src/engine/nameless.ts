// Why nobody knows what a button is for when they can't see it. A sign is called like its box, and that helps nobody either as
// long as the box is only called "Button 2". Only what watches a page loads this.
import { wrongWords } from "#bones/resolve";
import { isFilled, isOpenChoice, isUsed } from "#bones/tree";
import { handsOf, holdsMore, type Part } from "#engine/given";
import { hasLabel, heardName, isPlainName, isSpoken, isToldInside } from "#engine/heard";
import type { Cell } from "#engine/page";

/** Nothing comes back when all is well, or when nobody can use the box. */
export function whyNameless(part: Part, cell: Cell): string | undefined {
  const { at, box } = cell;
  const { onPress, called } = handsOf(part.given[at]);
  const isAsked = isUsed(box.kind) || (typeof onPress === "function" && !holdsMore(part, cell));
  if (!isAsked || part.isThere[at] !== true) {
    return undefined;
  }
  const lacks = lackingWords(part, cell, called);
  if (lacks !== undefined) {
    return lacks;
  }
  if (!isSpoken(called)) {
    return isNamedByBox(part, cell)
      ? undefined
      : `whoever can't see it only hears "${heardName(part, cell)}". Call the box by what it does, such as "Open menu"`;
  }
  const words = readOn(part, cell);
  return isSpoken(words) && !plain(called ?? "").includes(plain(words))
    ? `one sees "${words}", but it's called "${called}". Whoever speaks to their computer says what they see, so that has to be in there`
    : undefined;
}
const lackingWords = (part: Part, cell: Cell, called: string | undefined): string | undefined =>
  hasLabel(part, cell) || needsNoWords(cell.box) || (isFilled(cell.box.kind) && isSpoken(called))
    ? undefined
    : wrongWords(cell.box, part.words[cell.at]);
const isNamedByBox = (part: Part, cell: Cell): boolean =>
  isTold(part, cell) || (!(cell.isOption || cell.isListOption) && !isPlainName(cell.box.name));
/** An open choice shows its options instead of a hint, and a slider shows no words at all. */
const needsNoWords = (box: Cell["box"]): boolean =>
  isOpenChoice(box) || box.moreWords !== undefined || box.kind === "slider";
/** What one reads on it. Nobody sees what a slider is called. */
const readOn = ({ words }: Part, { at, box }: Cell): string =>
  (box.kind === "slider" ? undefined : words[at]) ?? "";
/** Whether something else says what it's for: a label, its own words, or those that stand in it. */
const isTold = (part: Part, cell: Cell): boolean =>
  hasLabel(part, cell) || isSpoken(part.words[cell.at]) || (cell.holds && isToldInside(part, cell));
const plain = (words: string): string => words.toLowerCase().replaceAll(/\s+/g, " ").trim();
