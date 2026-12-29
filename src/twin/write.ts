// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { isLong } from "#engine/list";
import { type Cell, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { FIRST, firstOf, pageHtml, rowHtml } from "#twin/html";
import { MADE, madeBy } from "#twin/made";
import { type Sheet, sheetHtml, sheetsAhead } from "#twin/sheets";

export interface Written {
  /** Its style sheets. A page shows nothing before it has them, so they come first. */
  readonly head: string;
  /** The same sheets as data, for whoever writes their elements themselves. */
  readonly sheets: readonly Sheet[];
  /** Its HTML. It goes into an element with the class `qd`, which has the size of the page. */
  readonly body: string;
}

export function write(filled: Filled, skin: Skin): Written {
  const { drawing, screen, values } = filled;
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  const sheets = sheetsAhead(page, drawing);
  const made = ` ${MADE}="${madeBy(filled)}"`;
  return {
    head: sheets.map(({ rules, when, isColors }) => sheetHtml(rules, when, isColors)).join(""),
    sheets,
    body: pageHtml(page, part, rowsHtml).replace(/^<\w+/, (tag) => tag + made),
  };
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
