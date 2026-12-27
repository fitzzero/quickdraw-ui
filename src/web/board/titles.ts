// The name of a page stands above it, always as large, and beside it like small tabs the names of what lies on
// top of the page. One reads them, and a hand takes the page by them, or presses one. So whoever draws them
// and the hand ask the same function.
import { end, type Point, type Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import { nameIn } from "#bones/address";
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
const ABOVE = 6;
/** With less room than this, one couldn't read anything. */
const LEAST = 26;
/** The edge of a tab stands so far away from its words, and the tabs from each other. */
export const TAB = 6;
const BETWEEN = 8;

type Named = Pick<Sheet, "name" | "glide" | "tops">;
/** Nothing comes back for a page that is too small, or out of sight. */
export function titlesOf(
  sheet: Named & Pick<Sheet, "at">,
  view: View,
  pane: Pane,
  wideOf: (words: string) => number,
): readonly Title[] {
  const [x, y] = onPane(view, pane, sheet.at);
  const room = roomFor(sheet.glide) * view.zoom;
  const isOut = x > pane.wide || x + room < 0 || y < 0 || y - 30 > pane.high;
  return (isOut ? [] : titlesAbove(sheet, view.zoom, wideOf)).map((title) => {
    const { rect } = title;
    return { ...title, rect: { ...rect, x: rect.x + x, y: rect.y + y } };
  });
}
/** The same by the upper left corner of the page, wherever that is. */
export function titlesAbove(
  { name, glide, tops }: Named,
  zoom: number,
  wideOf: (words: string) => number,
): readonly Title[] {
  const room = roomFor(glide) * zoom;
  if (room < LEAST) {
    return [];
  }
  const titles: Title[] = [];
  let left = 0;
  for (const path of [name, ...tops]) {
    const isPage = titles.length === 0;
    // With something on top, the name of the page leaves half of the room to that.
    const own = isPage && tops.length > 0 ? room / 2 : room - left;
    if (own >= LEAST) {
      const words = cut(isPage ? name : nameIn(path), own, wideOf);
      const wide = Math.min(wideOf(words), own);
      const rect = { x: left, y: -ABOVE - LETTERS.line, wide, high: LETTERS.line };
      titles.push({ path, words, rect });
      left += wide + BETWEEN + TAB * (isPage ? 1 : 2);
    }
  }
  return titles;
}
/** They may go on beside their page, up to where the next one could begin. While it opens, they are there already. */
function roomFor({ part, goal }: Sheet["glide"]): number {
  const [now, then] = [part.w[0] ?? 0, goal.part.w[0] ?? 0];
  return part.isThere[0] ? Math.max(now, then) + 24 : 0;
}
/** So much of a name as there is room for. */
function cut(name: string, room: number, wideOf: (words: string) => number): string {
  const whole = wideOf(name);
  if (whole <= room) {
    return name;
  }
  const letters = Math.max(1, Math.floor((name.length * room) / whole) - 1);
  return `${name.slice(0, letters).trimEnd()}…`;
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
