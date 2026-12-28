// Where there is room for a line on a board: right beside a box, and along a lane that goes around everything in
// between.
import { center, end, meet, other, type Rect, size, start, type Way } from "#board/rect";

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
  /** Names on its own two pages. A line had better not cross one out, but sometimes it can't be helped. */
  readonly names: readonly Rect[];
  /** Those of them that stand above a page. Out there nothing runs through them, because there is always room. */
  readonly titles: readonly Rect[];
  /** How far above a page its free lane stands at whole-board distance. */
  readonly above: number;
}
/** So far beside a box an arrow passes it. Every page has that much room, and above it there is its name. */
const [BESIDE, ABOVE] = [20, 45];
/** So near beside an edge, a line looks as if it belonged to that. */
const NEAR = 8;
/** So far from the corner of a box an arrow arrives. */
export const CORNER = 28;
/** What it costs to go through a name. That's more than any way around. */
export const NAME = 1e6;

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
  const { blocks, home, goal, frames, titles } = around;
  let from = outer(box, way, isBehind);
  let next = Number.POSITIVE_INFINITY;
  // This runs very often for one picture. So it asks as little as it can about those that don't matter.
  for (const all of [blocks, [home, goal], titles]) {
    for (const one of all) {
      const low = way === 0 ? one.x : one.y;
      const at = isBehind ? low : -low - (way === 0 ? one.wide : one.high);
      if (at >= from && at < next && (isLong || meet(one, box, other(way)) > 0)) {
        next = at;
      }
    }
  }
  const page = frames.at(-1);
  const isAbove = way === 1 && !isBehind;
  const place = (isPage: boolean): number =>
    from + Math.min(isAbove && isPage ? around.above : BESIDE, (next - from) / 2);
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
/** Several ways ask for them, so they're worked out once for each arrow. */
const known = new WeakMap<Around, Lines>();
/** Where a line can pass anything that is there, in both directions. */
function linesOf(around: Around): Lines {
  const { from, to, home, goal, blocks } = around;
  const before = known.get(around);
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
  known.set(around, lines);
  return lines;
}
/**
 * From where to where at this side of its box an arrow can arrive. At a page that's all of it, as near as it can to
 * where it comes from, and at a box in another page only the middle. The name of a page stands above its left half.
 */
export function landing(
  { from, to, home, goal, frames }: Around,
  way: Way,
  isBehind: boolean,
): readonly [least: number, most: number] {
  const [across, isOnOne] = [other(way), frames.length > 0];
  const middle = center(to, across);
  if (!isOnOne && (home === from || goal !== to)) {
    return [middle, middle];
  }
  const corner = Math.min(CORNER, size(to, across) / 2);
  const isNamed = way === 1 && (!isOnOne || !isBehind);
  return [isNamed ? middle : start(to, across) + corner, end(to, across) - corner];
}
/** Where a way can turn beside its box, and from where to where it's free there. */
interface Turn {
  readonly at: number;
  readonly least: number;
  readonly most: number;
  /** The heights at which it leaves the box or arrives there. */
  readonly low: number;
  readonly high: number;
  /** How far it has gone until there. */
  readonly far: number;
}
/** Whether a line there goes through a box: at this place, in this direction, and at least so deep. */
const isOn = (box: Rect, way: Way, at: number, deep = 0): boolean =>
  at > start(box, way) + deep && at < end(box, way) - deep;
/** How far it is from this lane to the nearest of these heights. */
const awayFrom = (lane: number, low: number, high: number): number =>
  Math.max(0, low - lane, lane - high);

/** Whether a name is in the way at the side where an arrow leaves its page, or at the one where it arrives. */
export function isNameInWay({ from, to, home, goal, names }: Around): boolean {
  const isTaken = (box: Rect, page: Rect, isBehind: boolean): boolean => {
    const [height, at, edge] = [center(box, 1), outer(box, 0, isBehind), outer(page, 0, isBehind)];
    return names.some((one) => {
      const begins = inner(one, 0, isBehind);
      return begins >= at && begins < edge && isOn(one, 1, height, 1);
    });
  };
  // Below each other, both sides are as good.
  const isAnySide = meet(home, goal, 0) > 0;
  const isAfter = center(goal, 0) > center(home, 0);
  return [[from, home, isAfter] as const, [to, goal, !isAfter] as const].some(
    ([box, page, isBehind]) =>
      isTaken(box, page, isBehind) && (!isAnySide || isTaken(box, page, !isBehind)),
  );
}
/** One side of a box, and the page that this is on. */
interface Side {
  readonly box: Rect;
  readonly page: Rect;
  readonly way: Way;
  readonly isBehind: boolean;
}
/** Everywhere that a way can turn after it has left its box in this direction, and before it arrives in this one. */
function turnsFor(
  around: Around,
  out: Way,
  into: Way,
): readonly [readonly Turn[], readonly Turn[]] {
  const { from, to, home, goal } = around;
  const height = center(from, other(out));
  return [
    [false, true].flatMap((isBehind) =>
      turnsBeside(around, { box: from, page: home, way: out, isBehind }, height),
    ),
    [false, true].flatMap((isBehind) =>
      turnsInto(around, { box: to, page: goal, way: into, isBehind }),
    ),
  ];
}
/** The best free way with four corners: where it leaves its page, the lane, and where it turns to the other one. */
export function alongLane(
  around: Around,
  way: Way,
): readonly [out: number, lane: number, into: number] | undefined {
  const { from, home, goal, blocks, titles } = around;
  const across = other(way);
  const out = center(from, across);
  const [outs, ins] = turnsFor(around, way, way);
  const [low, high] = [
    Math.min(...ins.map((turn) => turn.low)),
    Math.max(...ins.map((turn) => turn.high)),
  ];
  const sure = [outs, ins].reduce((sum, all) => sum + Math.min(...all.map(({ far }) => far)), 0);
  const detour = (lane: number): number => Math.abs(lane - out) + awayFrom(lane, low, high);
  let best: readonly [number, number, number] | undefined;
  let least = Number.POSITIVE_INFINITY;
  // The nearest lanes first. So once one is free, mostly nobody has to look at the others.
  for (const lane of [...linesOf(around)[across]].sort((one, two) => detour(one) - detour(two))) {
    if (detour(lane) + sure >= least) {
      break;
    }
    const there = [...blocks, home, goal, ...titles].filter((box) => isOn(box, across, lane));
    const isFree = (turn: Turn): boolean => lane > turn.least && lane < turn.most;
    const [first, last] = [outs.filter(isFree), ins.filter(isFree)];
    for (const one of first) {
      for (const two of last) {
        const [left, right] = one.at < two.at ? [one.at, two.at] : [two.at, one.at];
        const room = around.above - ((titles[0]?.high ?? ABOVE) - 2) - 1;
        // Below a page there is no name, so passing below beats squeezing right above page titles.
        const overNames =
          way === 0
            ? titles.reduce(
                (sum, t) =>
                  sum +
                  (lane <= end(t, 1) && lane > t.y - room && end(t, 0) > left && t.x < right
                    ? around.above * 3
                    : 0),
                0,
              )
            : 0;
        const up = Math.abs(lane - out) + awayFrom(lane, two.low, two.high);
        const cost = up + Math.abs(one.at - two.at) + one.far + two.far + overNames;
        const isClear = (): boolean =>
          there.every((box) => end(box, way) <= left || start(box, way) >= right);
        if (cost < least - 1 && isClear()) {
          [best, least] = [[one.at, lane, two.at], cost];
        }
      }
    }
  }
  return best;
}
/** The best free way with three corners: it leaves its box in this direction and arrives in the other one. */
export function aroundCorner(
  around: Around,
  way: Way,
): readonly [out: number, lane: number] | undefined {
  const out = center(around.from, other(way));
  const [outs, ins] = turnsFor(around, way, other(way));
  let best: readonly [number, number] | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const one of outs) {
    for (const two of ins) {
      const isFree =
        two.at > one.least && two.at < one.most && one.at > two.least && one.at < two.most;
      const up = Math.abs(two.at - out) + awayFrom(one.at, two.low, two.high);
      const cost = up + one.far + two.far;
      [best, least] = isFree && cost < least - 1 ? [[one.at, two.at], cost] : [best, least];
    }
  }
  return best;
}
/** All places at one side of a box where it can turn, for a way that leaves it at this height. */
function turnsBeside(
  around: Around,
  { box, page, way, isBehind }: Side,
  height: number,
): readonly Turn[] {
  const { blocks, home, goal, names, titles } = around;
  const across = other(way);
  const [from, edge] = [outer(box, way, isBehind), outer(page, way, isBehind)];
  const walls = [...blocks, home, goal];
  let next = Number.POSITIVE_INFINITY;
  for (const wall of walls) {
    const at = inner(wall, way, isBehind);
    next = at >= from && at < next && isOn(wall, across, height) ? at : next;
  }
  /** Where names begin that it could go through on its way out of its page. */
  const crossed = names
    .filter((one) => isOn(one, across, height, 1))
    .map((one) => inner(one, way, isBehind))
    .filter((at) => at >= from);
  // Something stands right beside it on its own page. Then there's only the room between the two.
  const lines = next < edge ? [] : linesOf(around)[way].map((at) => (isBehind ? at : -at));
  const places = next < edge ? [(from + next) / 2] : lines.filter((at) => at > edge && at < next);
  return places.map((place): Turn => {
    const at = isBehind ? place : -place;
    let [least, most] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (const wall of [...walls, ...titles]) {
      if (isOn(wall, way, at)) {
        least = end(wall, across) <= height ? Math.max(least, end(wall, across)) : least;
        most = start(wall, across) >= height ? Math.min(most, start(wall, across)) : most;
      }
    }
    const far = place - from + crossed.filter((one) => one < place).length * NAME;
    return { at, least, most, low: height, high: height, far };
  });
}
/** The same for one that arrives there: from above as high as it can, from below as low as it can, or straight on. */
function turnsInto(around: Around, side: Side): readonly Turn[] {
  const { box, page, way, isBehind } = side;
  const [low, high] = landing(around, way, isBehind);
  if (high - low < 1) {
    return turnsBeside(around, side, low);
  }
  const at = isBehind ? end(box, way) : start(box, way);
  return [
    ...turnsBeside(around, side, low).map((turn) => ({
      ...{ ...turn, most: Math.min(turn.most, low + 0.5) },
    })),
    ...turnsBeside(around, side, high).map((turn) => ({
      ...{ ...turn, least: Math.max(turn.least, high - 0.5) },
    })),
    ...(box === page ? [{ at, least: low, most: high, low, high, far: 0 }] : []),
  ];
}
