// What the view shows of the things that a step is about: all of them, with a bit of what is around. It asks how large the
// window is, so a phone and a desk each get a view of their own.
import { center, common, end, type Rect, size, spanOf, start, type Way } from "#board/rect";
import { avoidDie, clearIn, type Pane, rectOnPane, type View } from "#board/view";

/** Something that a step is about: where it is on the board, and the page that it's on. A page itself has none. */
export interface Thing {
  readonly rect: Rect;
  readonly page?: Rect | undefined;
}
/** A page gets at most so large, and a box on it: a small one would fill the window otherwise, and nobody knew where it is. */
const MOST = { page: 1.15, box: 1.4 } as const;
/** So much room stays free around it, in pixels of the window at least, and as a part of its shorter side. */
const [LEAST_ROOM, ROOM] = [14, 0.06];
/** When a page fits into the view as well, and that gets no smaller than this for it, all of the page belongs in there. */
const NEARLY = 0.7;
/** Two views whose zoom differs by less than this look as large to whoever sees one after the other. */
const ALIKE = 1.22;
/** So large letters have to be on the screen, or nobody can read what has just come, and so large most are on a page. */
const [READABLE, LETTER] = [8.5, 15];
const DIE_GAP = 12;
const BOTH = [0, 1] as const;

/** All of this in sight, and clear of the die. Nothing comes back when there is nothing. */
export function frame(pane: Pane, things: readonly Thing[], die?: Rect): View | undefined {
  const isClear = (view: View): boolean => !isBelow(die, pane, view, things);
  return avoidDie(pane, die, DIE_GAP, (part) => frameIn(part, things), isClear);
}
function frameIn(pane: Pane, things: readonly Thing[]): View | undefined {
  if (things.length === 0) {
    return undefined;
  }
  const clear = clearIn(pane);
  const room = Math.max(LEAST_ROOM, Math.min(clear.wide, clear.high) * ROOM);
  const fits = ({ wide, high }: Rect): number =>
    Math.min((clear.wide - room * 2) / wide, (clear.high - room * 2) / high);
  const own = spanOf(things.map(({ rect }) => rect));
  // Two pages never lie at the same place.
  const pages = [...new Map(things.map(({ page }) => [`${page?.x} ${page?.y}`, page])).values()];
  const around = pages.flatMap((page) => page ?? []);
  // Closer than it really is only while one still sees the page from side to side. That's never so on a phone.
  const isOnPages = around.length === pages.length;
  const widest = Math.max(1, ...around.map(({ wide }) => wide));
  const most = isOnPages ? Math.max(1, Math.min(MOST.box, clear.wide / widest)) : MOST.page;
  const best = Math.min(fits(own), most);
  const all = around.reduce((rect, page) => {
    const both = spanOf([rect, page]);
    return fits(both) >= best * NEARLY ? both : rect;
  }, own);
  const zoom = Math.min(fits(all), best);
  const [only, ...others] = pages;
  const [x, y] = BOTH.map((way) => {
    const half = (size(clear, way) / 2 - room) / zoom;
    // With several pages, nobody can say which of them should fill the rest of the window.
    const middle = middleOf(all, others.length === 0 ? only : undefined, half, way);
    return middle + (size({ x: 0, y: 0, ...pane }, way) / 2 - center(clear, way)) / zoom;
  }) as [number, number];
  return { x, y, zoom };
}
/** Where the middle of the free part of the window is on the board. `half` is how far that goes from there. */
function middleOf(all: Rect, page: Rect | undefined, half: number, way: Way): number {
  const own = center(all, way);
  if (!page) {
    return own;
  }
  const [first, last] = [start(page, way) + half, end(page, way) - half];
  // A page that fits stands in the middle. Of a larger one, no empty board shows beside it.
  const best = first >= last ? (first + last) / 2 : Math.max(first, Math.min(own, last));
  // Something can stick out of its page, and all of it has to be in sight.
  const spare = Math.max(0, half - size(all, way) / 2);
  return Math.max(own - spare, Math.min(best, own + spare));
}

// --- whether the view can stay where it is

/** Whether the die lies over any of these with this view. */
const isBelow = (
  die: Rect | undefined,
  pane: Pane,
  view: View,
  things: readonly Thing[],
): boolean =>
  die !== undefined && things.some(({ rect }) => common(rectOnPane(view, pane, rect), die) > 0);
/** Whether all of these are in the window with this view, and nothing covers them. */
export function isInSight(pane: Pane, view: View, things: readonly Thing[], die?: Rect): boolean {
  const clear = clearIn(pane);
  const isIn = things.every(({ rect }) => {
    const seen = rectOnPane(view, pane, rect);
    return BOTH.every(
      (way) => start(seen, way) >= start(clear, way) && end(seen, way) <= end(clear, way),
    );
  });
  return isIn && !isBelow(die, pane, view, things);
}
export const isReadable = ({ zoom }: View): boolean => zoom * LETTER >= READABLE;
/**
 * Whether one sees all of these already, and about as large as in their own view. Then the view stays: a small step from
 * here to there would only be restless.
 */
export function isEnough(
  pane: Pane,
  now: View,
  own: View,
  things: readonly Thing[],
  die?: Rect,
): boolean {
  const isAlike = Math.max(own.zoom, now.zoom) / Math.min(own.zoom, now.zoom) < ALIKE;
  // Where the die is in the way of their own view as well, there is nothing better to go to.
  return isAlike && isInSight(pane, now, things, isBelow(die, pane, own, things) ? undefined : die);
}
