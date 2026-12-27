// The name of a page stands above it, always as large, and beside it like small tabs the names of what lies on
// top of the page. One reads them, and a hand takes the page by them, or presses one. So whoever draws them
// and the hand ask the same function.
import { type Heading, NAME } from "#board/heading";
import { end, type Point, type Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import { nameIn } from "#bones/address";
import type { Part } from "#engine/given";
import type { Letters } from "#skin/skin";
import type { Sheet } from "#web/board/sheets";

export interface Title {
  /** What a press on it selects. */
  readonly path: string;
  /** What of the name there is room for. */
  readonly words: string;
  /** Where the words stand in the window. */
  readonly rect: Rect;
}
const LETTERS = { size: 13, weight: 600, line: 18 } as const;
export const titleLetters = (words: Letters): Letters => ({ ...words, ...LETTERS });
/** So far above its page. */
const ABOVE = NAME - LETTERS.line;
/** With less room than this, one couldn't read anything. */
const LEAST = 26;
/** The edge of a tab stands so far away from its words, and the tabs from each other. */
export const TAB = 6;
const BETWEEN = 8;
/** So far beyond its page a tab may go. Further away, the next page could begin. In pixels of the board. */
const BEYOND = 24;

/** A page: where it is right now, how large, and what lies on top of it. */
interface Lies extends Pick<Sheet, "name" | "at" | "tops"> {
  readonly glide: {
    readonly part: Pick<Part, "w" | "h" | "isThere">;
    readonly goal: { readonly part: Pick<Part, "w" | "h"> };
  };
}
/** How large it is. While it opens, the names already have their places as if it were open. */
const sizeOf = ({ glide: { part, goal } }: Lies, way: "w" | "h"): number =>
  Math.max(part[way][0] ?? 0, goal.part[way][0] ?? 0);
/** The board around the pages, as one sees it right now. */
export interface Around {
  readonly view: View;
  readonly pane: Pane;
  readonly sheets: { readonly all: readonly Lies[] };
  readonly sentences: { readonly from: (zoom: number) => readonly Pick<Heading, "rect">[] };
}
/**
 * What stands above each page, in their order. The name of the page comes first, and may go on over the free room
 * beside the page. Then come the tabs, as long as there is room above the page. There is nothing above one that is
 * out of sight, has no room for its name, or only opens in a moment.
 */
export function titlesOn(
  around: Around,
  wideOf: (words: string) => number,
): readonly (readonly Title[])[] {
  const rooms = roomsOn(around);
  return around.sheets.all.map((sheet, k) => titlesOf(sheet, rooms[k] ?? 0, around, wideOf));
}
function titlesOf(
  sheet: Lies,
  free: number,
  { view, pane }: Around,
  wideOf: (words: string) => number,
): readonly Title[] {
  const [x, y] = onPane(view, pane, sheet.at);
  const isThere = sheet.glide.part.isThere[0] === true;
  if (!isThere || free < LEAST || x > pane.wide || y < 0 || y - NAME > pane.high) {
    return [];
  }
  const over = Math.min(free, (sizeOf(sheet, "w") + BEYOND) * view.zoom);
  const titles: Title[] = [];
  let left = 0;
  for (const path of [sheet.name, ...sheet.tops]) {
    const isPage = titles.length === 0;
    const room = isPage ? free : over - left - TAB;
    if (room < LEAST) {
      break;
    }
    const words = cut(isPage ? path : nameIn(path), room, wideOf);
    const wide = Math.min(wideOf(words), room);
    const rect = { x: x + left, y: y - NAME, wide, high: LETTERS.line };
    titles.push({ path, words, rect });
    left += wide + BETWEEN + TAB * (isPage ? 1 : 2);
  }
  const last = titles.at(-1);
  return last && end(last.rect, 0) > 0 ? titles : [];
}
/** What each board has answered last. While somebody only pushes it, all of that stays the same. */
const known = new WeakMap<Around, readonly [was: readonly unknown[], rooms: readonly number[]]>();
/** How much room there is for the name of each page, in pixels of the window. */
function roomsOn(around: Around): readonly number[] {
  const { sheets, sentences, view } = around;
  const now = [view.zoom, sentences.from(view.zoom)] as unknown[];
  for (const sheet of sheets.all) {
    now.push(sheet.at, sizeOf(sheet, "w"), sizeOf(sheet, "h"));
  }
  const [was = [], before = []] = known.get(around) ?? [];
  if (was.length === now.length && was.every((one, k) => one === now[k])) {
    return before;
  }
  const alone = sheets.all.map(({ at }) => freeBeside(at, around));
  const hasName = alone.map((room) => room >= LEAST);
  // Whoever has no room for a name leaves what there is to the one before.
  const rooms = hasName.every(Boolean)
    ? alone
    : sheets.all.map(({ at }, k) => (hasName[k] ? freeBeside(at, around, hasName) : 0));
  known.set(around, [now, rooms]);
  return rooms;
}
/**
 * How far it is from here to whatever comes next, right above a page that begins here. `hasName` says for each page
 * whether it has one there, and without that, all of them do. While somebody zooms, every page asks about all others
 * in each picture. So this takes no array apart, which is slow until a browser knows the loop well.
 */
function freeBeside(
  here: Point,
  { view, sheets, sentences }: Around,
  hasName?: readonly boolean[],
): number {
  const [x, y] = here;
  const name = NAME / view.zoom;
  const [from, to] = [y - name, y - ABOVE / view.zoom];
  const isBeside = (top: number, bottom: number): boolean => top < to && bottom > from;
  let next = Number.POSITIVE_INFINITY;
  for (let k = 0; k < sheets.all.length; k++) {
    const sheet = sheets.all[k] as Lies;
    const [left, top] = sheet.at;
    // A page that begins further to the right has its name there as well.
    const above = left > x && hasName?.[k] !== false ? name : 0;
    const isNearer = left < next && isBeside(top - above, top + sizeOf(sheet, "h"));
    if (isNearer && left + sizeOf(sheet, "w") > x) {
      next = Math.max(x, left);
    }
  }
  // A sentence can stand exactly at the upper end of the name.
  const nothing = 0.5 / view.zoom;
  for (const { rect } of sentences.from(view.zoom)) {
    if (rect.x < next && isBeside(rect.y, end(rect, 1) - nothing) && end(rect, 0) > x) {
      next = Math.max(x, rect.x);
    }
  }
  return (next - x) * view.zoom - BETWEEN;
}
/** So much of a name as there is room for. */
function cut(name: string, room: number, wideOf: (words: string) => number): string {
  const whole = wideOf(name);
  if (whole <= room) {
    return name;
  }
  const upTo = (letters: number): string => `${name.slice(0, letters).trimEnd()}…`;
  // Mostly it's about so many of them. Some letters are wider than others.
  let letters = Math.min(name.length - 1, Math.ceil((name.length * room) / whole) + 1);
  while (letters > 1 && wideOf(upTo(letters)) > room) {
    letters -= 1;
  }
  return upTo(letters);
}
/** The name at this point of the window. That of a page is also a handle, so it's at least so wide. */
export function titleAt(titles: readonly Title[], [x, y]: Point, reach: number): Title | undefined {
  const found = titles.filter(
    ({ rect }, k) =>
      x >= rect.x - reach &&
      x <= Math.max(end(rect, 0), rect.x + (k === 0 ? 40 : 0)) + reach &&
      y >= rect.y - reach &&
      y <= end(rect, 1) + Math.min(reach, ABOVE),
  );
  // Of two that are as near, the tab. There is more room to take the page by its own name.
  return found.at(-1);
}
