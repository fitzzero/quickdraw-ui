// Where a bubble stands, with what somebody asks or says at a box: as near to that box as there is a place where
// it covers nothing. Once it has a place, it stays there while people draw.
import { type Laid, pictureOf, rectOf } from "#board/lay";
import { center, end, meet, type Point, type Rect, start } from "#board/rect";

type Size = Pick<Rect, "wide" | "high">;
/** What a bubble has around it, in pixels of the window. */
export interface Around {
  /** What nobody may cover: words, pictures and other bubbles. */
  readonly taken: readonly Rect[];
  /** A page has free room, too. But somebody could want to draw there. */
  readonly pages: readonly Rect[];
  /** The part of the window that nothing else lies over. */
  readonly room: Rect;
}
/** It moves in steps of so many pixels, and stays at least so far away from whatever it may not cover. */
const [STEP, GAP] = [8, 4];
/** And so far beside a page. */
const BESIDE = 12;
/** So much further away is still better than on a page. */
const ON_PAGE = 260;
/** So much nearer another place has to be before a bubble goes there, once somebody has moved the view. */
const NEARER = 90;
/** Further away than this, nobody sees any more that it belongs to its box. */
const FAR = 300;
/** Nobody sees less than this. And so much a number can be off after a few sums. */
const [NOTHING, TINY] = [0.5, 1e-6];

/**
 * The place for a bubble of this size, by its upper left corner. `before` is where it stands now, and `isStill`
 * says that the view is the same one since then. When nothing is free, it goes to the lower corner that is
 * farther from its box.
 */
export function spotFor(
  size: Size,
  box: Rect,
  around: Around,
  before?: Point,
  isStill = false,
): Point {
  const { taken, pages, room } = around;
  const own = before && { ...size, x: before[0], y: before[1] };
  if (before && own && isInside(own, room) && !lies(own, taken)) {
    const far = farFrom(box, own);
    const least = far + (lies(own, pages) ? ON_PAGE : 0) - NEARER;
    return (isStill && far < FAR ? undefined : nearest(size, box, around, least)) ?? before;
  }
  const [right, bottom] = lastIn(size, room);
  const corner: Point = [center(box, 0) < center(room, 0) ? right : room.x, bottom];
  return nearest(size, box, around, Number.POSITIVE_INFINITY) ?? corner;
}
/** The nearest free place. Nothing comes back when there is none, or none that costs less than `most`. */
function nearest(size: Size, box: Rect, around: Around, most: number): Point | undefined {
  const { room } = around;
  const [right, bottom] = lastIn(size, room);
  const [across, down] = [stepsIn(room.x, box.x, right), stepsIn(room.y, box.y, bottom)];
  const covered = coveredBy(size, around, [across.from, down.from]);
  let [best, least]: [Point | undefined, number] = [undefined, most];
  for (const y of down.all) {
    for (const x of across.all) {
      const far = farFrom(box, { ...size, x, y });
      const things = far < least ? covered(x, y) : THING;
      const cost = far + (things >= PAGE ? ON_PAGE : 0);
      if (things % PAGE === 0 && cost < least) {
        [best, least] = [[x, y], cost];
      }
    }
  }
  return best;
}
/** The place that is furthest to the right and down. */
const lastIn = ({ wide, high }: Size, room: Rect): Point => [
  Math.max(room.x, end(room, 0) - wide),
  Math.max(room.y, end(room, 1) - high),
];
/** Of some that are as near, the one at the height of the box counts less, and one that doesn't begin left of it. */
const farFrom = (box: Rect, own: Rect): number =>
  Math.hypot(
    Math.max(0, box.x - end(own, 0), own.x - end(box, 0)),
    Math.max(0, box.y - end(own, 1), own.y - end(box, 1)),
  ) +
  (Math.abs(own.y - box.y) + Math.max(0, box.x - own.x)) * 0.05;
/** All that it tries in one direction. The place that it would like most is one of them, and so are both ends. */
function stepsIn(
  least: number,
  wanted: number,
  most: number,
): { readonly from: number; readonly all: readonly number[] } {
  const goal = Math.max(least, Math.min(wanted, most));
  const from = goal - Math.ceil((goal - least) / STEP) * STEP;
  const all = Array.from({ length: Math.ceil((most - from) / STEP) + 1 }, (_, k) =>
    Math.max(least, Math.min(from + k * STEP, most)),
  );
  return { from, all };
}
const isInside = (one: Rect, room: Rect): boolean =>
  ([0, 1] as const).every(
    (way) =>
      start(one, way) > start(room, way) - NOTHING && end(one, way) < end(room, way) + NOTHING,
  );
/** Whether it lies on one of these. */
const lies = (one: Rect, all: readonly Rect[]): boolean =>
  all.some((other) => ([0, 1] as const).every((way) => meet(one, other, way) > NOTHING));

/** What a square holds. In no window there are as many squares as a page counts for. */
const [THING, PAGE] = [1, 2 ** 20];
/**
 * Says what a bubble covers at each place. The window is small squares here, and each of them knows how much is in
 * all those above it and to its left. So a look costs the same, however much somebody has drawn.
 */
function coveredBy(
  { wide, high }: Size,
  { taken, pages, room }: Around,
  [left, top]: Point,
): (x: number, y: number) => number {
  const across = Math.ceil((end(room, 0) - left) / STEP) + 1;
  const down = Math.ceil((end(room, 1) - top) / STEP) + 1;
  const sums = new Float64Array(across * down);
  // The first square that something touches, and the one behind the last.
  const first = (at: number, most: number): number =>
    Math.max(0, Math.min(Math.floor(at / STEP + TINY), most - 1));
  const last = (at: number, most: number): number =>
    Math.max(0, Math.min(Math.ceil(at / STEP - TINY), most - 1));
  const mark = (all: readonly Rect[], by: number, what: number): void => {
    for (const one of all) {
      const [from, to] = [first(one.x - by - left, across), last(end(one, 0) + by - left, across)];
      const below = last(end(one, 1) + by - top, down);
      for (let row = first(one.y - by - top, down) + 1; row <= below; row++) {
        for (let at = row * across + from + 1; at <= row * across + to; at++) {
          const held = sums[at] ?? 0;
          sums[at] = held < what ? held + what : held;
        }
      }
    }
  };
  mark(taken, GAP, THING);
  mark(pages, BESIDE, PAGE);
  for (let row = 1; row < down; row++) {
    let line = 0;
    for (let at = row * across + 1; at < (row + 1) * across; at++) {
      line += sums[at] ?? 0;
      sums[at] = line + (sums[at - across] ?? 0);
    }
  }
  return (x, y) => {
    const [from, to] = [first(x - left, across), last(x + wide - left, across)];
    const [above, below] = [first(y - top, down) * across, last(y + high - top, down) * across];
    const upTo = (at: number): number => sums[at] ?? 0;
    return upTo(below + to) - upTo(above + to) - upTo(below + from) + upTo(above + from);
  };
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
