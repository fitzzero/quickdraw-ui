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

/** Where a page is right now, and how large. */
interface Lies extends Pick<Sheet, "at"> {
  readonly glide: { readonly part: Pick<Part, "w" | "h"> };
}
/** The board around a page, as one sees it right now. */
export interface Around {
  readonly view: View;
  readonly pane: Pane;
  readonly sheets: { readonly all: readonly Lies[] };
  readonly sentences: { readonly from: (zoom: number) => readonly Pick<Heading, "rect">[] };
}
/**
 * The name of the page comes first, and may go on over the free room beside the page. Then come the tabs, as long
 * as there is room above the page. Nothing comes back for a page that is out of sight, or has no room above it.
 */
export function titlesOf(
  sheet: Lies & Pick<Sheet, "name" | "tops">,
  around: Around,
  wideOf: (words: string) => number,
): readonly Title[] {
  const { view, pane } = around;
  const [x, y] = onPane(view, pane, sheet.at);
  if (x > pane.wide || y < 0 || y - NAME > pane.high) {
    return [];
  }
  const free = freeBeside(sheet.at, around) * view.zoom - BETWEEN;
  const over = Math.min(free, ((sheet.glide.part.w[0] ?? 0) + BEYOND) * view.zoom);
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
/**
 * How far it is from here to whatever comes next, right above a page that begins here. For each picture, every name
 * asks about every page. So this takes no array apart, which is slow until a browser knows the loop well.
 */
function freeBeside(here: Point, { view, sheets, sentences }: Around): number {
  const [x, y] = here;
  const name = NAME / view.zoom;
  const [from, to] = [y - name, y - ABOVE / view.zoom];
  let next = Number.POSITIVE_INFINITY;
  for (const { at, glide } of sheets.all) {
    const left = at[0];
    // Another page that begins further to the right has its name there as well.
    const isBeside = left < next && at[1] - (left > x ? name : 0) < to;
    if (isBeside && at[1] + (glide.part.h[0] ?? 0) > from && left + (glide.part.w[0] ?? 0) > x) {
      next = Math.max(x, left);
    }
  }
  // A sentence can stand exactly at the upper end of the name.
  const nothing = 0.5 / view.zoom;
  for (const { rect } of sentences.from(view.zoom)) {
    if (rect.y < to && end(rect, 1) - nothing > from && end(rect, 0) > x && rect.x < next) {
      next = Math.max(x, rect.x);
    }
  }
  return next - x;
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
