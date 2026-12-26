// The name of a page stands above it, always as large. One reads it, and a hand takes the page by it. So
// whoever draws it and the hand ask the same function.
import { end, type Point, type Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import type { Letters } from "#skin/skin";
import type { Sheet } from "#web/board/sheets";

export interface Title {
  /** What of the name there is room for. */
  readonly words: string;
  /** Where it stands in the window. */
  readonly rect: Rect;
}
const LETTERS = { size: 13, weight: 600, line: 18 } as const;
export const titleLetters = (words: Letters): Letters => ({ ...words, ...LETTERS });
/** So far above its page. */
const ABOVE = 6;
/** With less room than this, one couldn't read anything. */
const LEAST = 26;

/** Nothing comes back for a page that is too small, or out of sight. */
export function titleOf(
  { name, at, glide }: Sheet,
  view: View,
  pane: Pane,
  wideOf: (words: string) => number,
): Title | undefined {
  const [x, y] = onPane(view, pane, at);
  // It may go on beside its page, up to where the next one could begin.
  const room = (glide.part.w[0] ?? 0) * view.zoom + 24 * view.zoom;
  if (room < LEAST || x > pane.wide || x + room < 0 || y < 0 || y - 30 > pane.high) {
    return undefined;
  }
  const whole = wideOf(name);
  let words = name;
  if (whole > room) {
    const letters = Math.max(1, Math.floor((name.length * room) / whole) - 1);
    words = `${name.slice(0, letters).trimEnd()}…`;
  }
  const top = y - ABOVE - LETTERS.line;
  return { words, rect: { x, y: top, wide: Math.min(whole, room), high: LETTERS.line } };
}
export const isOnTitle = ({ rect }: Title, [x, y]: Point, reach: number): boolean =>
  x >= rect.x - reach &&
  x <= Math.max(end(rect, 0), rect.x + 40) + reach &&
  y >= rect.y - reach &&
  y <= end(rect, 1) + Math.min(reach, ABOVE);
