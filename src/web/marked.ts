// Words of which some stand out, in the HTML of a page that runs. Only what is different gets written. So marked words and the place of
// a cursor stay as they are, while an answer comes in bit by bit.
import type { OwnWords } from "#engine/marks";

export { read } from "#web/strips";

/** Nothing runs or loads in there. */
function madeOf({ html }: OwnWords): DocumentFragment {
  const made = document.createElement("template");
  made.innerHTML = html;
  return made.content;
}
export const write = (home: Element, words: OwnWords): void => match(home, madeOf(words));
/** Whether nothing stands there but these. */
export function isIn(home: Element, words: OwnWords): boolean {
  const [own, made] = [[...home.childNodes], [...madeOf(words).childNodes]];
  return own.length === made.length && made.every((one, k) => one.isEqualNode(own[k] as Node));
}

/** Makes what is in the first one the same as in the second one, and keeps as much of it as it can. */
function match(home: Node, made: Node): void {
  const wanted = [...made.childNodes];
  for (const [k, next] of wanted.entries()) {
    const own = home.childNodes[k];
    if (own instanceof Text && next instanceof Text) {
      edit(own, next.data);
    } else if (own?.nodeName === next.nodeName) {
      match(own, next);
    } else if (own) {
      home.replaceChild(next, own);
    } else {
      home.appendChild(next);
    }
  }
  while (home.childNodes.length > wanted.length) {
    home.lastChild?.remove();
  }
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
