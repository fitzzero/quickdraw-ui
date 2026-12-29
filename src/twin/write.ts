// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { AT_REST, type OwnSketch, placesAny, sketchOf } from "#engine/sketch";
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
  highOf,
  pageHtml,
  rowHtml,
  type RowsOf,
  type Stills,
} from "#twin/html";
import { MADE, madeBy } from "#twin/made";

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

export function write(filled: Filled, skin: Skin): Written {
  const { drawing, screen, values, behind } = filled;
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  // On paper, no name stands where what lies behind the page wants it.
  const paper = behind ? "\n@media print{.qd .on-screen{display:none}}" : "";
  const sheets = sheetsOf(
    page,
    drawing,
    (rules, when, isColors): Sheet => ({
      ...{ rules: rules + paper, ...(when && { when }), ...(isColors && { isColors }) },
    }),
  );
  const stills: Stills = (one, cell) => {
    const isPage = one === part && cell.up < 0;
    const own = isPage ? (behind as OwnSketch | undefined) : sketchOf(one, cell);
    const still = own ? stillOf(own, isPage ? part : cell, skin) : "";
    return own && isPage ? still + groupHtml(own) : still;
  };
  const made = ` ${MADE}="${madeBy(filled)}"`;
  return {
    head: sheets.map(({ rules, when, isColors }) => sheetHtml(rules, when, isColors)).join(""),
    sheets,
    body: pageHtml(page, part, rowsWith(stills), stills).replace(/^<\w+/, (tag) => tag + made),
  };
}
/** Nobody knows yet how large a box is that no drawing says a size of, or a window. So it's drawn for this, and stretches. */
const [SIZE, WINDOW] = [100, [1280, 800]] as const;
/** Nothing is on its way there. And nobody knows yet who reads it, so what has depth has that. */
const STILL = { isCalm: true, isFlat: false } as const;
/**
 * The first moment of what code draws, in this box or behind this page. A skin that knows day and night gets one of each, and a
 * browser shows the right one.
 */
function stillOf(sketch: OwnSketch, home: Cell | Part, skin: Skin): string {
  const sides = skin.dark
    ? ([
        [skin, " by-day"],
        [inDark(skin), " by-night"],
      ] as const)
    : ([[skin, ""]] as const);
  const [cell, { usual = [SIZE, SIZE] }] = ["list" in home ? undefined : home, sketch];
  const [wide, high] = cell?.size ?? WINDOW;
  const size = { wide: wide < 0 ? usual[0] : wide, high: high < 0 ? usual[1] : high };
  const names = new Set<string>();
  const ask = (name: string): undefined => void names.add(name);
  const boxes = { ...AT_REST, place: ask, sizeOf: ask };
  return sides
    .map(([{ paper }, when]) => {
      const html = sketch.open().html({ ...size, ...boxes, paper, time: 0, ...STILL });
      const isOnScreen = "list" in home && placesAny(home, names);
      const as = `${when}${isOnScreen ? " on-screen" : ""}`;
      return frameHtml(html, !cell, cell && highOf(cell, size.high), as);
    })
    .join("");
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
  // Of what code draws, a page that a build wrote has one for each side.
  const other = (side: Page): string =>
    night ? `\n.by-${side === night ? "day" : "night"}{display:none}` : "";
  return [make(sizes(page)), ...both((side) => hands(side) + other(side)), ...both(colors, true)];
}
/** One of them as HTML. */
export const sheetHtml: Make<string> = (rules, when, isColors) => {
  const media = `media="${when === "day" ? "not all and " : ""}(prefers-color-scheme:dark)"`;
  return `<style data-qd${isColors ? " data-colors" : ""}${when ? ` ${media}` : ""}>\n${rules}\n</style>\n`;
};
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
