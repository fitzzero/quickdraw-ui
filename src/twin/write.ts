// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { AT_REST, type Sketch, sketchOf } from "#engine/sketch";
import type { Tree } from "#bones/tree";
import { isLong } from "#engine/list";
import { type Cell, type Page, prepare } from "#engine/page";
import { inDark, type Skin } from "#skin/skin";
import { colors, hands, sizes } from "#twin/css";
import {
  FIRST,
  firstOf,
  frameHtml,
  groupHtml,
  pageHtml,
  rowHtml,
  type RowsOf,
  type Stills,
} from "#twin/html";

export interface Written {
  /** Its style sheets. A page shows nothing before it has them, so they come first. */
  readonly head: string;
  /** Its HTML. It goes into an element with the class `qd`, which has the size of the page. */
  readonly body: string;
}

export function write({ drawing, screen, values, behind }: Filled, skin: Skin): Written {
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  const stills: Stills = (one, cell) => {
    const isPage = one === part && cell.up < 0;
    const own = isPage ? behind : sketchOf(one, cell);
    const still = own ? stillOf(own, isPage ? WINDOW : cell.size, skin, isPage) : "";
    return own && isPage ? still + groupHtml(own) : still;
  };
  return { head: sheetsOf(page, drawing), body: pageHtml(page, part, rowsWith(stills), stills) };
}
/** Nobody knows yet how large a box is that no drawing says a size of, or a window. So it's drawn for this, and stretches. */
const [SIZE, WINDOW] = [100, [1280, 800]] as const;
/** Nothing is on its way there. And nobody knows yet who reads it, so what has depth has that. */
const STILL = { isCalm: true, isFlat: false } as const;
/** The first moment of what code draws. A skin that knows day and night gets one of each, and a browser shows the right one. */
function stillOf(
  sketch: Sketch,
  [wide, high]: readonly [number, number],
  skin: Skin,
  isBehind: boolean,
): string {
  const sides = skin.dark
    ? ([
        [skin, " by-day"],
        [inDark(skin), " by-night"],
      ] as const)
    : ([[skin, ""]] as const);
  const { usual = [SIZE, SIZE] } = sketch;
  const size = { wide: wide < 0 ? usual[0] : wide, high: high < 0 ? usual[1] : high };
  return sides
    .map(([{ paper }, when]) => {
      const html = sketch.open().html({ ...size, ...AT_REST, paper, time: 0, ...STILL });
      return frameHtml(html, isBehind, when);
    })
    .join("");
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
    sheet(`${hands(page)}\n.by-night{display:none}`, BY_DAY) +
      sheet(`${hands(dark)}\n.by-day{display:none}`, BY_NIGHT),
    sheet(colors(page), COLORS + BY_DAY) + sheet(colors(dark), COLORS + BY_NIGHT),
  ].join("");
}
const rowsWith = (stills: Stills): RowsOf => {
  const rowsHtml: RowsOf = (list, part) => rowsIn(list, part, rowsHtml, stills);
  return rowsHtml;
};
function rowsIn(list: Cell, part: Part, rowsHtml: RowsOf, stills: Stills): string {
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
      return rowHtml(one, rowsHtml, list, items.length, k === 0 ? room : 0, stills);
    })
    .join("");
}

/** The player finds the sheets by their mark. Those for color are off while the engine draws. */
const COLORS = " data-colors";
const BY_DAY = ' media="not all and (prefers-color-scheme:dark)"';
const BY_NIGHT = ' media="(prefers-color-scheme:dark)"';
const sheet = (rules: string, about = ""): string =>
  `<style data-qd${about}>\n${rules}\n</style>\n`;
