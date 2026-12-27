// Where there is room for a line on a board: right beside a box, and along a lane that goes around everything in
// between.
import { center, end, meet, other, type Rect, start, type Way } from "#board/rect";

/** What is around an arrow. */
export interface Around {
  readonly from: Rect;
  readonly to: Rect;
  /** The pages that these are on, or else the boxes themselves. On one page, it's the largest box that only one is in. */
  readonly home: Rect;
  readonly goal: Rect;
  /** What the arrow had better not go through. */
  readonly blocks: readonly Rect[];
  /** What both of them are in, the smallest one first. Between two pages there is nothing. */
  readonly frames: readonly Rect[];
  /** All of it: every page, or every box of the page that both are on. */
  readonly others: readonly Rect[];
}
/** So far beside a box an arrow passes it. Every page has that much room, and above it there is its name. */
const [BESIDE, ABOVE] = [20, 45];
/** So near beside an edge, a line looks as if it belonged to that. */
const NEAR = 8;

/** Whether the first box is in the second one, or is that one. */
export const isIn = (one: Rect, two: Rect): boolean =>
  one.x >= two.x &&
  one.y >= two.y &&
  one.x + one.wide <= two.x + two.wide &&
  one.y + one.high <= two.y + two.high;
/** Whether a piece goes through a box, and at least so deep into it. */
export const isAcross = (piece: Rect, box: Rect, deep: number): boolean =>
  piece.x + piece.wide > box.x + deep &&
  piece.y + piece.high > box.y + deep &&
  piece.x < box.x + box.wide - deep &&
  piece.y < box.y + box.high - deep;

/** Its edge behind it or before it, counted outwards. So a larger number is always further away. */
const outer = (box: Rect, way: Way, isBehind: boolean): number =>
  isBehind ? end(box, way) : -start(box, way);
/** The edge that somebody meets who comes from there. */
const inner = (box: Rect, way: Way, isBehind: boolean): number =>
  isBehind ? start(box, way) : -end(box, way);

/**
 * Where a line passes a box, behind it or before it. Between two that are near each other, that's the middle. And it
 * goes beyond the edge of what both ends are in, when that is right there. With `isLong`, it also passes whatever
 * stands further up or down.
 */
function beside(around: Around, box: Rect, way: Way, isBehind: boolean, isLong = false): number {
  const { blocks, home, goal, frames } = around;
  let from = outer(box, way, isBehind);
  let next = Number.POSITIVE_INFINITY;
  const look = (one: Rect): void => {
    const at = inner(one, way, isBehind);
    const isNearer = at >= from && at < next;
    next = isNearer && (isLong || meet(one, box, other(way)) > 0) ? at : next;
  };
  blocks.forEach(look);
  look(home);
  look(goal);
  const page = frames.at(-1);
  const isAbove = way === 1 && !isBehind;
  const place = (isPage: boolean): number =>
    from + Math.min(isAbove && isPage ? ABOVE : BESIDE, (next - from) / 2);
  let at = place(!page);
  for (const frame of frames) {
    const edge = outer(frame, way, isBehind);
    if (edge < Math.min(next, at + NEAR)) {
      from = edge;
      at = place(frame === page);
    }
  }
  return isBehind ? at : -at;
}
/** The places behind a box and before it. */
export const sides = (around: Around, box: Rect, way: Way, isLong = false): readonly number[] => [
  beside(around, box, way, true, isLong),
  beside(around, box, way, false, isLong),
];

type Lines = readonly [across: readonly number[], down: readonly number[]];
/** For all arrows between two pages they are the same, so they're worked out once. */
const known = new WeakMap<readonly Rect[], Lines>();
/** Where a line can pass anything that is there, in both directions. */
function linesOf(around: Around): Lines {
  const { from, to, home, goal, blocks, frames, others } = around;
  const before = frames.length === 0 ? known.get(others) : undefined;
  if (before) {
    return before;
  }
  // Beside a box in a page there is only the rest of that page.
  const passed = [home, goal, ...blocks.filter((box) => box !== from && box !== to)];
  const linesIn = (way: Way): readonly number[] => [
    ...new Set(
      passed.flatMap((box) => [...sides(around, box, way), ...sides(around, box, way, true)]),
    ),
  ];
  const lines = [linesIn(0), linesIn(1)] as const;
  if (frames.length === 0) {
    known.set(others, lines);
  }
  return lines;
}
/** Where a way can turn beside its box, and how far up and down it's free from there. */
interface Turn {
  readonly at: number;
  readonly least: number;
  readonly most: number;
  /** How far it has gone until there. */
  readonly far: number;
}
/** Whether a line there goes through a box: at this place, in this direction. */
const isOn = (box: Rect, way: Way, at: number): boolean =>
  at > start(box, way) && at < end(box, way);

/** The shortest free way with four corners: where it leaves its page, the lane, and where it turns to the other one. */
export function alongLane(
  around: Around,
  way: Way,
): readonly [out: number, lane: number, into: number] | undefined {
  const { from, to, home, goal, blocks } = around;
  const across = other(way);
  const walls = [...blocks, home, goal];
  const lines = linesOf(around);
  const [outs, ins] = [
    turnsBeside(from, home, way, lines[way], walls),
    turnsBeside(to, goal, way, lines[way], walls),
  ];
  const [out, into] = [center(from, across), center(to, across)];
  const detour = (lane: number): number => Math.abs(lane - out) + Math.abs(lane - into);
  let best: readonly [number, number, number] | undefined;
  let least = Number.POSITIVE_INFINITY;
  // The nearest lanes first. So once one is free, mostly nobody has to look at the others.
  for (const lane of [...lines[across]].sort((one, two) => detour(one) - detour(two))) {
    if (detour(lane) >= least) {
      break;
    }
    const there = walls.filter((box) => isOn(box, across, lane));
    const isFree = (turn: Turn): boolean => lane > turn.least && lane < turn.most;
    const [first, last] = [outs.filter(isFree), ins.filter(isFree)];
    for (const one of first) {
      for (const two of last) {
        const cost = detour(lane) + Math.abs(one.at - two.at) + one.far + two.far;
        const [low, high] = one.at < two.at ? [one.at, two.at] : [two.at, one.at];
        const isClear = (): boolean =>
          there.every((box) => end(box, way) <= low || start(box, way) >= high);
        if (cost < least - 1 && isClear()) {
          [best, least] = [[one.at, lane, two.at], cost];
        }
      }
    }
  }
  return best;
}
/** All places where it can turn, at both sides of its box. */
function turnsBeside(
  box: Rect,
  page: Rect,
  way: Way,
  lines: readonly number[],
  walls: readonly Rect[],
): readonly Turn[] {
  const across = other(way);
  const height = center(box, across);
  return [true, false].flatMap((isBehind) => {
    const [from, edge] = [outer(box, way, isBehind), outer(page, way, isBehind)];
    let next = Number.POSITIVE_INFINITY;
    for (const wall of walls) {
      const at = inner(wall, way, isBehind);
      next = at >= from && at < next && isOn(wall, across, height) ? at : next;
    }
    // Something stands right beside it on its own page. Then there's only the room between the two.
    const places =
      next < edge
        ? [(from + next) / 2]
        : lines.map((at) => (isBehind ? at : -at)).filter((at) => at > edge && at < next);
    return places.map((place): Turn => {
      const at = isBehind ? place : -place;
      let [least, most] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
      for (const wall of walls) {
        if (isOn(wall, way, at)) {
          least = end(wall, across) <= height ? Math.max(least, end(wall, across)) : least;
          most = start(wall, across) >= height ? Math.min(most, start(wall, across)) : most;
        }
      }
      return { at, least, most, far: place - from };
    });
  });
}
