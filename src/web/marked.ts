// Words of which some stand out, in the HTML of a page that runs. Only what is different gets written. So marked words and the place of
// a cursor stay as they are, while an answer comes in bit by bit, and so does a link that has the focus.
import { marksOf } from "#engine/given";
import type { OwnWords } from "#engine/marks";
import type { Cell } from "#engine/page";
import { pressesIn } from "#marks/html";
import type { Spot, Twin } from "#web/twin";

export { read } from "#web/strips";

/** Nothing runs or loads in there. */
function madeOf({ html }: OwnWords): DocumentFragment {
  const made = document.createElement("template");
  made.innerHTML = html;
  return made.content;
}
export const write = (home: Element, words: OwnWords): void => match(home, madeOf(words));
/** Whether nothing stands there but these. Others can say more about our elements, and nobody sees that. */
export const isIn = (home: Element, words: OwnWords): boolean => isSame(home, madeOf(words));
function isSame(home: Node, made: Node): boolean {
  const [own, wanted] = [[...home.childNodes], [...made.childNodes]];
  return (
    own.length === wanted.length &&
    own.every((one, k) => {
      const next = wanted[k] as Node;
      const isAlike = one.nodeName === next.nodeName && one.nodeValue === next.nodeValue;
      return isAlike && isSame(one, next);
    })
  );
}
const cellOf = ({ part, at }: Spot): Cell => part.list.cells[at] as Cell;
/**
 * What a press on a link in the words of this box calls. As for a box, code says that anew, so it's never an old function. But a link has no
 * name there, only a number. So when code says other words by now than those that one sees, it's the function behind these. Where a link has
 * an address, there is none: the browser goes there by itself.
 */
export function pressOf(twin: Twin, spot: Spot, link: Element): (() => void) | undefined {
  const [seen, now] = [spot.part.marks[spot.at], marksOf(cellOf(spot), twin.givenTo(spot))];
  const words = now?.html === seen?.html ? now : seen;
  return pressesIn(words?.stretches ?? [])[Number(link.getAttribute(PRESS) ?? -1)];
}
/** Whether the links in there look otherwise while a hand is on them. */
export const hasLit = (spot: Spot): boolean =>
  cellOf(spot).look.marks?.all.some(({ link }) => link?.hover !== undefined) === true;

const PRESS = "data-press";
/** What our links say about themselves. */
const SAYS = ["href", "role", "tabindex", PRESS] as const;
const sayOf = (one: Node): string | null | undefined =>
  one instanceof Element ? (one.getAttribute("href") ?? one.textContent) : undefined;
/** Whether this is the same thing as before: another text there is still a text, but a link that leads elsewhere is another one. */
const isStill = (one: Node | undefined, next: Node | undefined): boolean =>
  one !== undefined &&
  next !== undefined &&
  one.nodeName === next.nodeName &&
  (one.nodeName !== "A" || sayOf(one) === sayOf(next));
/**
 * Makes what is in the first one the same as in the second one, and keeps as much of it as it can. What stands at both ends is still the
 * same when something comes or goes between them.
 */
function match(home: Node, made: Node): void {
  const [own, wanted] = [[...home.childNodes], [...made.childNodes]];
  const most = Math.min(own.length, wanted.length);
  let [start, end] = [0, 0];
  while (start < most && isStill(own[start], wanted[start])) {
    start++;
  }
  while (end < most - start && isStill(own.at(-1 - end), wanted.at(-1 - end))) {
    end++;
  }
  const behind = own[own.length - end] ?? null;
  const between = own.splice(start, own.length - start - end);
  const fresh = wanted.splice(start, wanted.length - start - end);
  own.forEach((one, k) => settle(one, wanted[k] as Node));
  // A link that says something else now is still the one in this place. But when it only stands elsewhere, none of the others takes over
  // its element: whoever is about to press it would press another one.
  const said = new Set(fresh.map(sayOf));
  const isOther = (one: Node, next: Node): boolean => !isStill(one, next) && said.has(sayOf(one));
  for (const [k, next] of fresh.entries()) {
    const one = between[k];
    if (one?.nodeName === next.nodeName && !isOther(one, next)) {
      settle(one, next);
    } else if (one) {
      home.replaceChild(next, one);
    } else {
      home.insertBefore(next, behind);
    }
  }
  for (const one of between.slice(fresh.length)) {
    home.removeChild(one);
  }
}
/** Gives an element or a text all that this one says. */
function settle(own: Node, made: Node): void {
  if (own instanceof Text && made instanceof Text) {
    edit(own, made.data);
    return;
  }
  if (own instanceof HTMLAnchorElement && made instanceof HTMLAnchorElement) {
    for (const name of SAYS) {
      const value = made.getAttribute(name);
      if (value === null) {
        own.removeAttribute(name);
      } else if (value !== own.getAttribute(name)) {
        own.setAttribute(name, value);
      }
    }
  }
  match(own, made);
}
/** Writes only the letters between those that stay at both ends. */
function edit(node: Text, now: string): void {
  const { data } = node;
  const most = Math.min(data.length, now.length);
  let [start, end] = [0, 0];
  while (start < most && data[start] === now[start]) {
    start++;
  }
  while (end < most - start && data.at(-1 - end) === now.at(-1 - end)) {
    end++;
  }
  if (start + end < Math.max(data.length, now.length)) {
    node.replaceData(start, data.length - start - end, now.slice(start, now.length - end));
  }
}
