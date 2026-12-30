// One out of a list as HTML: the browser's own `<select>`. It has the press, the keys, the first letters that lead to an entry, and the
// list that a phone opens for one. It lies on all of its box, see-through while the engine draws, and what one sees of it are the words
// of the chosen one and a sign at the end. Only the word `choice` brings this along.
import type { Part } from "#engine/given";
import { chosenAt, optionsIn } from "#engine/options";
import type { Cell } from "#engine/page";
import { SIGN, type Skin } from "#skin/skin";
import { css } from "#twin/color";
import { fontOf } from "#twin/css";
import { EMPTY } from "#twin/off";
import { clean, hintIn } from "#twin/says";

const px = (size: number): string => `${size}px`;

/**
 * The element, and the sign behind it. `says` is all that the element says about its box. A browser that is asked to load the page
 * once more would bring back what somebody has chosen the last time, and no code would know.
 */
export const choiceHtml = (part: Part, cell: Cell, says: string): string =>
  `<select class="in" autocomplete="off"${says}>${listHtml(part, cell)}</select>` +
  `<i class="e" aria-hidden="true">${SIGN.says}</i>`;
/**
 * What stands in its list. First comes the hint, which one sees as long as nothing is chosen, and which nobody can choose. Every option
 * is known by its number, because an `id` can be a text or a number, and HTML only knows texts.
 */
function listHtml(part: Part, cell: Cell): string {
  const [words, now] = [wordsIn(part, cell), nowIn(part, cell)];
  return words
    .map((says, k) => {
      const about = k === 0 ? '"" disabled hidden' : `"${k}"`;
      return `<option value=${about}${k === now ? " selected" : ""}>${clean(says)}</option>`;
    })
    .join("");
}
/** All words in the list, the hint first. */
export const wordsIn = (part: Part, cell: Cell): readonly string[] => [
  hintIn(part, cell),
  ...optionsIn(part.given[cell.at]).map(({ says }) => says),
];
/** Which of them one sees right now, by its number in there. */
export const nowIn = ({ given }: Part, { at }: Cell): number => 1 + chosenAt(given[at]);

/** What holds for every one of them. Its sign takes no press away from it. */
export const RULES: readonly string[] = [
  ".qd select{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
  `.qd .e{flex:none;width:${px(SIGN.wide)};display:flex;align-items:center;justify-content:center;pointer-events:none}`,
];
/**
 * The sign stands behind the element, and its margin takes back all of the room for that. So it lies on the end of the box, and nothing
 * needs a `position`, by which a browser would draw it after its neighbors.
 */
export const signRule = (me: string, { look: { padX, words } }: Cell): string =>
  `${me}>.e{margin:0 ${px(padX)} 0 ${px(-padX - SIGN.wide)};${fontOf(words)}}`;
/**
 * The list that a browser opens. In Chrome, its entries have the colors of their element, and that has none while the engine draws. So
 * they always have some of their own.
 */
export const listRule = ({ paper }: Skin): string =>
  `.qd option{color:${css(paper.ink)};background:${css(paper.ground)}}`;
/** As long as nothing is chosen, one sees the hint, in the color of all hints. */
export const hintRule = ({ paper }: Skin): string => `.qd ${EMPTY}{color:${css(paper.hint)}}`;
