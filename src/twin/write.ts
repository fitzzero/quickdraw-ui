// A whole page as text: its first picture, for whoever sends it to a browser. That's a build today,
// and a server later. There's no script in it, and it needs none to look right.
import type { Filled } from "#draw/fill";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { AT_REST, type OwnSketch, placesAny, sketchOf } from "#engine/sketch";
import { type Cell, prepare } from "#engine/page";
import { inDark, type Skin } from "#skin/skin";
import { frameHtml, groupHtml, highOf } from "#twin/frame";
import {
  type Ahead,
  FIRST,
  firstOf,
  indexOf,
  keyOf,
  pageHtml,
  roomBefore,
  rowHtml,
  type RowsOf,
} from "#twin/html";
import { MADE, madeBy } from "#twin/made";
import { type Sheet, sheetHtml, sheetsAhead } from "#twin/sheets";
import { bringThem } from "#twin/table-kit";

export interface Written {
  /** Its style sheets. A page shows nothing before it has them, so they come first. */
  readonly head: string;
  /** The same sheets as data, for whoever writes their elements themselves. */
  readonly sheets: readonly Sheet[];
  /** Its HTML. It goes into an element with the class `qd`, which has the size of the page. */
  readonly body: string;
}

export function write(filled: Filled, skin: Skin): Written {
  bringThem();
  const { drawing, screen, values, behind } = filled;
  const page = prepare(drawing, screen, skin);
  const part = newPart(page);
  take(part, values);
  const still: Ahead["still"] = (one, cell) => {
    const isPage = one === part && cell.up < 0;
    const own = isPage ? (behind as OwnSketch | undefined) : sketchOf(one, cell);
    const text = own ? stillOf(own, isPage ? part : cell, skin) : "";
    return own && isPage ? text + groupHtml(own) : text;
  };
  // Whether some words stand out is only known once all rows are there. All such words have the same kit.
  const marks = [...part.marks];
  const ahead = { still, rowsAt: rowsOnce(marks) };
  const made = ` ${MADE}="${madeBy(filled)}"`;
  const body = pageHtml(page, part, rowsWith(ahead), ahead);
  const sheets = sheetsAhead(page, drawing, behind !== undefined, marks.find(Boolean)?.kit);
  return {
    head: sheets.map(({ rules, when, isColors }) => sheetHtml(rules, when, isColors)).join(""),
    sheets,
    body: body.replace(/^<\w+/, (tag) => tag + made),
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
const rowsWith = (ahead: Ahead): RowsOf => {
  const rowsHtml: RowsOf = (list, part) => {
    const count = rowsOf(part, list)?.items?.length ?? 0;
    const index = indexOf(part, list);
    return ahead
      .rowsAt(part, list)
      .map((row, k) => {
        const room = k === 0 ? roomBefore(list, row, count) : 0;
        return rowHtml(row, rowsHtml, list, count, { room, index, ahead });
      })
      .join("");
  };
  return rowsHtml;
};
/**
 * The rows that the page has of each list. The player adds the others. A table wants to know all of them before it's written. All words in
 * them of which some stand out go into `marks`.
 */
function rowsOnce(marks: Part["marks"]): Ahead["rowsAt"] {
  const known = new WeakMap<Part, Map<number, readonly Part[]>>();
  return (part, list) => {
    const lists = known.get(part) ?? new Map<number, readonly Part[]>();
    known.set(part, lists);
    const rows = lists.get(list.at) ?? makeRows(part, list, marks);
    lists.set(list.at, rows);
    return rows;
  };
}
function makeRows(part: Part, list: Cell, marks: Part["marks"]): readonly Part[] {
  const given = rowsOf(part, list);
  const { rows } = list;
  if (!given?.items || !rows || !part.isThere[list.at]) {
    return [];
  }
  const { items, row, shared } = given;
  const from = firstOf(part.list, list, items.length);
  return items.slice(from, from + FIRST).map((item, k) => {
    const one = newPart(rows);
    take(one, row(item as never, shared as never));
    marks.push(...one.marks);
    one.number = from + k;
    one.key = keyOf(part, item);
    return one;
  });
}
