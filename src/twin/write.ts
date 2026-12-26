// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { type Cell, prepare } from "#engine/page";
import { inDark, type Skin } from "#skin/skin";
import { colors, sizes } from "#twin/css";
import { pageHtml, rowHtml } from "#twin/html";

export interface Written {
  /** Its style sheets. A page shows nothing before it has them, so they come first. */
  readonly head: string;
  /** Its HTML. It goes into an element with the class `qd`, which has the size of the page. */
  readonly body: string;
}
/** More rows than any screen shows at once. The player adds the others. */
const MOST_ROWS = 24;

export function write({ drawing, screen, values }: Filled, skin: Skin): Written {
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  const body = pageHtml(page, part, rowsHtml);
  const light = colors(page);
  if (!skin.dark) {
    return { head: sheet(sizes(page)) + sheet(light, ALWAYS), body };
  }
  const dark = colors(prepare(drawing, screen, inDark(skin)));
  return { head: sheet(sizes(page)) + sheet(light, BY_DAY) + sheet(dark, BY_NIGHT), body };
}
function rowsHtml(list: Cell, part: Part): string {
  const given = rowsOf(part, list);
  if (!given?.items || !list.rows) {
    return "";
  }
  const { items, row, shared } = given;
  const one = newPart(list.rows);
  return items
    .slice(0, MOST_ROWS)
    .map((item) => {
      take(one, row(item as never, shared as never));
      return rowHtml(one, rowsHtml);
    })
    .join("");
}

/** The sheets for color have a mark, so that the player finds them and switches them off. */
const ALWAYS = " data-colors";
const BY_DAY = `${ALWAYS} media="not all and (prefers-color-scheme:dark)"`;
const BY_NIGHT = `${ALWAYS} media="(prefers-color-scheme:dark)"`;
const sheet = (rules: string, about = ""): string => `<style${about}>\n${rules}\n</style>\n`;
