// The words of a box in the HTML. We're the only ones who write them, unless somebody has the page translated or read aloud.
// Then others put elements around our words, or other ones in their place.
import type { OwnWords } from "#engine/marks";
import type { Attributes } from "#twin/html";
import type * as Marked from "#web/marked";

/** The elements in which words stand out. All others have been put there by somebody else. */
export const OURS = "b,code";
/** Who writes, reads and draws those. It comes along with the first ones. */
export const playerOf = ({ kit }: OwnWords): typeof Marked => kit.player as typeof Marked;

/** Where they stand: in the element of the box, or one step further in where it shares the rest. */
export function homeOf(element: Element): Element {
  const inside = element.firstElementChild;
  return inside?.className === "in" ? inside : element;
}
/** Writes them, in the place of whatever stands there. */
export function writeWords(element: Element, words = "", marks?: OwnWords): void {
  const home = homeOf(element);
  const { firstChild, lastChild } = home;
  if (marks) {
    playerOf(marks).write(home, marks);
  } else if (!(firstChild instanceof Text) || firstChild !== lastChild) {
    home.textContent = words;
  } else if (firstChild.data !== words) {
    firstChild.data = words;
  }
}
/** Whether nothing stands there but these. */
export function saysOnly(element: Element, words = "", marks?: OwnWords): boolean {
  const home = homeOf(element);
  const { childElementCount, textContent } = home;
  return marks
    ? playerOf(marks).isIn(home, marks)
    : childElementCount === 0 && plain(textContent ?? "") === plain(words);
}
/** Whether others have put elements into the words of a box. */
export const isMixed = (element: Element): boolean =>
  homeOf(element).querySelector(`:not(${OURS})`) !== null;
/** As a browser reads them: it knows only one end of a line, and no letter with the number 0. */
const plain = (words: string): string => words.replaceAll(/\r\n?/g, "\n").replaceAll("\0", "");

/** What an element says otherwise than before. Without `before`, that's all of it. */
export const newIn = (now: Attributes, before?: Attributes): Attributes =>
  before
    ? Object.fromEntries(Object.entries(now).filter(([name, value]) => before[name] !== value))
    : now;
