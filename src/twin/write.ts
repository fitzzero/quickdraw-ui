// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import type { Tree } from "#bones/tree";
import { isLong } from "#engine/list";
import { type Cell, type Page, prepare } from "#engine/page";
import { inDark, larger, type Skin } from "#skin/skin";
import { inLetters } from "#twin/ahead";
import { contrast } from "#twin/contrast";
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
  const [first, ...others] = sheetsOf(
    page,
    drawing,
    (rules, when, isColors): Sheet => ({
      ...{ rules, ...(when && { when }), ...(isColors && { isColors }) },
    }),
  );
  const letters = inLetters(page, prepare(drawing, screen, larger(skin, 2)));
  const sheets = [{ rules: `${first?.rules}\n${letters}` }, ...others];
  return {
    head: sheets.map(({ rules, when, isColors }) => sheetHtml(rules, when, isColors)).join(""),
    sheets,
    body: pageHtml(page, part, rowsHtml),
  };
}
type Make<T> = (rules: string, when?: Sheet["when"], isColors?: true) => T;
/** The style sheets of a page: for the light, and for the dark when its skin knows about that. */
export function sheetsOf<T>(page: Page, drawing: Tree, make: Make<T>): readonly T[] {
  const { screen, skin } = page;
  const night = skin.dark && prepare(drawing, screen, inDark(skin));
  const both = (rulesOf: (side: Page) => string, isColors?: true): readonly T[] =>
    night
      ? [make(rulesOf(page), "day", isColors), make(rulesOf(night), "night", isColors)]
      : [make(rulesOf(page), undefined, isColors)];
  return [make(`${sizes(page)}\n${contrast(page)}`), ...both(hands), ...both(colors, true)];
}
/** One of them as HTML. */
export const sheetHtml: Make<string> = (rules, when, isColors) => {
  const media = `media="${when === "day" ? "not all and " : ""}(prefers-color-scheme:dark)"`;
  return `<style data-qd${isColors ? " data-colors" : ""}${when ? ` ${media}` : ""}>\n${rules}\n</style>\n`;
};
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
