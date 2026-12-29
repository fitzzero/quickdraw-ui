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

export interface Written {
  /** Its style sheets. A page shows nothing before it has them, so they come first. */
  readonly head: string;
  /** The same sheets as data, for whoever writes their elements themselves. */
  readonly sheets: readonly Sheet[];
  /** Its HTML. It goes into an element with the class `qd`, which has the size of the page. */
  readonly body: string;
}

/** A style sheet of a page. Its element says `data-qd`, and `data-colors` as well when it only has colors: so `play` finds it. */
export interface Sheet {
  readonly rules: string;
  /** It only counts by day, or at night. Without this, always. */
  readonly when?: "day" | "night";
  /** It has nothing but colors, and is off while the engine draws. */
  readonly isColors?: true;
}

export function write({ drawing, screen, values }: Filled, skin: Skin): Written {
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  const sheets = sheetsOf(page, drawing);
  return { head: headOf(sheets), sheets, body: pageHtml(page, part, rowsHtml) };
}
/** The style sheets of a page: for the light, and for the dark when its skin knows about that. */
export function sheetsOf(page: Page, drawing: Tree): readonly Sheet[] {
  const { screen, skin } = page;
  const night = skin.dark && prepare(drawing, screen, inDark(skin));
  const sides = night
    ? ([
        [page, { when: "day" }],
        [night, { when: "night" }],
      ] as const)
    : ([[page, {}]] as const);
  return [
    { rules: sizes(page) },
    ...sides.map(([side, when]) => ({ rules: hands(side), ...when })),
    ...sides.map(([side, when]) => ({ rules: colors(side), ...when, isColors: true as const })),
  ];
}
const MEDIA = {
  day: "not all and (prefers-color-scheme:dark)",
  night: "(prefers-color-scheme:dark)",
};
/** The same as HTML. */
export const headOf = (sheets: readonly Sheet[]): string =>
  sheets
    .map(({ rules, when, isColors }) => {
      const about = `${isColors ? " data-colors" : ""}${when ? ` media="${MEDIA[when]}"` : ""}`;
      return `<style data-qd${about}>\n${rules}\n</style>\n`;
    })
    .join("");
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
