// The words of a box in the HTML. We're the only ones who write them, unless somebody has the page translated or read aloud.
// Then others put elements around our words, or other ones in their place.
import type { Part } from "#engine/given";
import type { OwnWords } from "#engine/marks";
import type { Cell } from "#engine/page";
import { type Attributes, canChange, levelsOf, listNameOf, saidOf } from "#twin/html";
import type * as Marked from "#web/marked";
import { setAll } from "#web/rows";

/** A link in a text. One that is a box has the class of that, such as `b12`. And others can give any class to ours. */
const LINK = "a:not([class^=b])";
export const isLink = (element: Element): boolean => element.matches(LINK);
export const linksIn = (element: Element): readonly Element[] => [
  ...element.querySelectorAll(LINK),
];
/** The elements in which words stand out. All others have been put there by somebody else. */
export const OURS = `b,code,${LINK}`;
/** Who writes, reads and draws those. It comes along with the first ones. */
export const playerOf = ({ kit }: OwnWords): typeof Marked => kit.player as typeof Marked;

/** Where they stand: in the element of the box, or one step further in where it shares the rest. */
export function homeOf(element: Element): Element {
  const inside = element.firstElementChild;
  return inside?.className === "in" ? inside : element;
}
/** Writes them, in the place of whatever stands there. Says whether there is a link now that wasn't, or none any more. */
export function writeWords(element: Element, words = "", marks?: OwnWords): boolean {
  const home = homeOf(element);
  const { firstChild, lastChild } = home;
  const hadLink = linksIn(home).length > 0;
  if (marks) {
    playerOf(marks).write(home, marks);
  } else if (!(firstChild instanceof Text) || firstChild !== lastChild) {
    home.textContent = words;
  } else if (firstChild.data !== words) {
    firstChild.data = words;
  }
  return hadLink !== (marks?.hasLinks === true);
}
/** Whether nothing stands there but these. */
export function saysOnly(element: Element, words = "", marks?: OwnWords): boolean {
  const home = homeOf(element);
  const { childElementCount, textContent } = home;
  return marks
    ? playerOf(marks).isIn(home, marks)
    : childElementCount === 0 && plain(textContent ?? "") === plain(words);
}
/** Whether an element such as ours ends in the middle of a word. Nobody but an extension does that, or hardly ever. */
const cutsWords = (home: Element): boolean =>
  [...home.querySelectorAll(OURS)].some(
    ({ textContent, nextSibling }) =>
      /[\p{L}\p{N}]$/u.test(textContent ?? "") &&
      /^[\p{L}\p{N}]/u.test(nextSibling?.textContent ?? ""),
  );
/**
 * Whether others have put elements into the words of a box. They can also be such as ours: with some extensions, each word begins with a
 * few bold letters. All others like that are from when a build has written the page. By now, the same words can be plain ones.
 */
export function isMixed(element: Element, words = ""): boolean {
  const home = homeOf(element);
  return (
    home.querySelector(`:not(${OURS})`) !== null ||
    (cutsWords(home) && plain(home.textContent ?? "") === plain(words))
  );
}
/** As a browser reads them: it knows only one end of a line, and no letter with the number 0. */
const plain = (words: string): string => words.replaceAll(/\r\n?/g, "\n").replaceAll("\0", "");

/** What an element says otherwise than before. Without `before`, that's all of it. */
export const newIn = (now: Attributes, before?: Attributes): Attributes =>
  before
    ? Object.fromEntries(Object.entries(now).filter(([name, value]) => before[name] !== value))
    : now;

/** All that an element says beside its words. */
export const heardOf = (part: Part, cell: Cell): Attributes =>
  cell.rows ? listNameOf(part, cell) : canChange(cell) ? saidOf(part, cell) : {};

export function rankTitles(part: Part, elementAt: (at: number) => HTMLElement): void {
  for (const [at, level] of levelsOf(part, (one) => elementAt(one).localName)) {
    setAll(elementAt(at), { "aria-level": level });
  }
}

export function tellRowMenus(row: Part, elementAt: (at: number) => HTMLElement): void {
  for (const cell of row.list.cells) {
    if (cell.menus) {
      const { "aria-expanded": isOpen, "aria-controls": menu } = saidOf(row, cell);
      setAll(elementAt(cell.at), { "aria-expanded": isOpen, "aria-controls": menu });
    }
  }
}
