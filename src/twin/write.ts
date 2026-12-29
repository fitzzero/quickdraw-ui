// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import type { Tree } from "#bones/tree";
import { isLong } from "#engine/list";
import { type Cell, type Page, prepare } from "#engine/page";
import { inDark, type Skin } from "#skin/skin";
import { colors, hands, sizes } from "#twin/css";
import { FIRST, firstOf, pageHtml, rowHtml } from "#twin/html";
import { MADE, madeBy } from "#twin/made";

export interface Written {
  /** Its style sheets. A page shows nothing before it has them, so they come first. */
  readonly head: string;
  /** Its HTML. It goes into an element with the class `qd`, which has the size of the page. */
  readonly body: string;
}

export function write(filled: Filled, skin: Skin): Written {
  const { drawing, screen, values } = filled;
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  const made = ` ${MADE}="${madeBy(filled)}"`;
  const body = pageHtml(page, part, rowsHtml).replace(/^<\w+/, (tag) => tag + made);
  return { head: sheetsOf(page, drawing), body };
}
/** The style sheets of a page: for the light, and for the dark when its skin knows about that. */
export function sheetsOf(page: Page, drawing: Tree): string {
  const { screen, skin } = page;
  if (!skin.dark) {
    return sheet(sizes(page)) + sheet(hands(page)) + sheet(colors(page), COLORS);
  }
  const dark = prepare(drawing, screen, inDark(skin));
  return [
    sheet(sizes(page)),
    sheet(hands(page), BY_DAY) + sheet(hands(dark), BY_NIGHT),
    sheet(colors(page), COLORS + BY_DAY) + sheet(colors(dark), COLORS + BY_NIGHT),
  ].join("");
}
function rowsHtml(list: Cell, part: Part): string {
  const given = rowsOf(part, list);
  if (!given?.items || !list.rows) {
    return "";
  }
  const { items, row, shared } = given;
  const one = newPart(list.rows);
  // The player adds the others.
  const from = firstOf(part.list, list, items.length);
  const room = isLong(list, items.length) ? from * (list.pitch ?? 0) : 0;
  return items
    .slice(from, from + FIRST)
    .map((item, k) => {
      take(one, row(item as never, shared as never));
      one.number = from + k;
      return rowHtml(one, rowsHtml, list, items.length, k === 0 ? room : 0);
    })
    .join("");
}

/** The player finds the sheets by their mark. Those for color are off while the engine draws. */
const COLORS = " data-colors";
const BY_DAY = ' media="not all and (prefers-color-scheme:dark)"';
const BY_NIGHT = ' media="(prefers-color-scheme:dark)"';
const sheet = (rules: string, about = ""): string =>
  `<style data-qd${about}>\n${rules}\n</style>\n`;
