// Where a bubble stands, with what somebody asks or says at a box: as near to that box as there is a place where
// it covers nothing. Once it has a place, it stays there while people draw.
import { type Laid, pictureOf, rectOf } from "#board/lay";
import { center, end, type Point, type Rect } from "#board/rect";

/** What a bubble has around it, in pixels of the window. */
export interface Around {
  /** What nobody may cover: words, pictures and other bubbles. */
  readonly taken: readonly Rect[];
  /** A page has free room, too. But somebody could want to draw there. */
  readonly pages: readonly Rect[];
  /** The part of the window that nothing else lies over. */
  readonly room: Rect;
}
/** It tries a place every so many pixels, and stays at least so far away from whatever it may not cover. */
const [STEP, GAP] = [8, 8];
/** And so far beside a page. */
const BESIDE = 12;
/** So much further away is still better than on a page. */
const ON_PAGE = 260;
/** So much nearer another place has to be before a bubble goes there, once somebody has moved the view. */
const NEARER = 90;
/** Further away than this, nobody sees any more that it belongs to its box. */
const FAR = 300;
type Size = Pick<Rect, "wide" | "high">;
/** Between two numbers. */
export const within = (least: number, at: number, most: number): number =>
  Math.max(least, Math.min(at, most));

/** The nearest point where something of this size lies in the room. */
export const putIn = ({ wide, high }: Size, room: Rect, [x, y]: Point): Point => [
  within(room.x, x, end(room, 0) - wide),
  within(room.y, y, end(room, 1) - high),
];

/**
 * The place for a bubble of this size, by its upper left corner. `before` is where it stands now, and `isStill`
 * says that the view is the same one since then. When nothing is free, it goes to the lower corner that is
 * farther from its box.
 */
export function spotFor(
  size: Size,
  box: Rect,
  { taken, pages, room }: Around,
  before?: Point,
  isStill = false,
): Point {
  const { wide, high } = size;
  const covers = (all: readonly Rect[], x: number, y: number, gap: number): boolean =>
    all.some(
      (one) =>
        x < one.x + one.wide + gap &&
        x + wide + gap > one.x &&
        y < one.y + one.high + gap &&
        y + high + gap > one.y,
    );
  const farAt = (x: number, y: number): number =>
    Math.hypot(
      Math.max(0, box.x - x - wide, x - end(box, 0)),
      Math.max(0, box.y - y - high, y - end(box, 1)),
    ) +
    // Of some that are as near, the one at the height of the box, and not further left than that begins.
    (Math.abs(y - box.y) + Math.max(0, box.x - x)) * 0.05;
  const costAt = (x: number, y: number, gap: number): number =>
    farAt(x, y) + (covers(pages, x, y, gap) ? ON_PAGE : 0);

  const isLeft = center(box, 0) < center(room, 0);
  const [right, bottom] = putIn(size, room, [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY]);
  let best: Point = [isLeft ? right : room.x, bottom];
  let least = Number.POSITIVE_INFINITY;
  if (before && isAt(before, putIn(size, room, before)) && !covers(taken, ...before, 0)) {
    [best, least] = [before, costAt(...before, 0) - NEARER];
    // Below zero, no other place is so much nearer.
    if (least < 0 || (isStill && farAt(...before) < FAR)) {
      return before;
    }
  }
  const across = placesIn(room.x, box.x, right);
  for (const y of placesIn(room.y, box.y, bottom)) {
    for (const x of across) {
      if (farAt(x, y) < least && !covers(taken, x, y, GAP)) {
        const cost = costAt(x, y, BESIDE);
        [best, least] = cost < least ? [[x, y], cost] : [best, least];
      }
    }
  }
  return best;
}
const isAt = ([ax, ay]: Point, [bx, by]: Point): boolean =>
  Math.abs(ax - bx) + Math.abs(ay - by) < 1;
/** A place every few pixels from here to there, and one right at the goal. */
function placesIn(least: number, goal: number, most: number): readonly number[] {
  const middle = within(least, goal, most);
  const [before, after] = [Math.ceil((middle - least) / STEP), Math.ceil((most - middle) / STEP)];
  return Array.from({ length: before + 1 + after }, (_, k) =>
    within(least, middle + (k - before) * STEP, most),
  );
}

/** A name on an edge is about so high, and each letter so wide. */
const [LINE, LETTER] = [12, 7];
const known = new WeakMap<Laid, readonly Rect[]>();
/**
 * What nobody may cover on a page, by its upper left corner: every box without others in it, and the names of all
 * others. What is left of those is free room.
 */
export function thingsOn(laid: Laid): readonly Rect[] {
  const before = known.get(laid);
  if (before) {
    return before;
  }
  const { page, part } = laid;
  const things = page.cells.flatMap(({ at, up, holds, named, box }) => {
    // A page without anything in it is free room as well, unless it says something itself.
    if (!part.isThere[at] || (up < 0 && !part.words[at])) {
      return [];
    }
    const { x, y, wide } = rectOf(part, at);
    const name = { x, y: y - LINE / 2, wide: Math.min(wide, (box.name.length + 2) * LETTER) };
    return holds ? (named ? [{ ...name, high: LINE }] : []) : [pictureOf(laid, at)];
  });
  known.set(laid, things);
  return things;
}
