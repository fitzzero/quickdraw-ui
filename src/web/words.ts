// The words of a box in the HTML. We're the only ones who write them, unless somebody has the page translated or read aloud.
// Then others put elements around our words, or other ones in their place.
import type { Attributes } from "#twin/html";

/** Where they stand: in the element of the box, or one step further in where it shares the rest. */
export function homeOf(element: Element): Element {
  const inside = element.firstElementChild;
  return inside?.className === "in" ? inside : element;
}
/** Writes them, in the place of whatever stands there. */
export function writeWords(element: Element, words = ""): void {
  const home = homeOf(element);
  const { firstChild, lastChild } = home;
  if (!(firstChild instanceof Text) || firstChild !== lastChild) {
    home.textContent = words;
  } else if (firstChild.data !== words) {
    firstChild.data = words;
  }
}
/** Whether nothing stands there but these. */
export function saysOnly(element: Element, words = ""): boolean {
  const { childElementCount, textContent } = homeOf(element);
  return childElementCount === 0 && plain(textContent ?? "") === plain(words);
}
/** As a browser reads them: it knows only one end of a line, and no letter with the number 0. */
const plain = (words: string): string => words.replaceAll(/\r\n?/g, "\n").replaceAll("\0", "");

/** What an element says otherwise than before. Without `before`, that's all of it. */
export const newIn = (now: Attributes, before?: Attributes): Attributes =>
  before
    ? Object.fromEntries(Object.entries(now).filter(([name, value]) => before[name] !== value))
    : now;
