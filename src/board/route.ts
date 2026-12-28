// Where an arrow runs on a board: straight pieces, across and down, with at most four corners. That follows
// from where the boxes are and from nothing else, so it's the same every time.
import {
  alongLane,
  type Around,
  aroundCorner,
  CORNER,
  isAcross,
  isIn,
  isNameInWay,
  landing,
  NAME,
  sides,
} from "#board/lanes";
import {
  between,
  center,
  end,
  holds,
  meet,
  other,
  type Point,
  type Rect,
  size,
  spanOf,
  start,
  type Way,
} from "#board/rect";

export type Path = readonly Point[];
/** A way that is still being made. Whoever has it may move its points. */
export type Loose = [x: number, y: number];
/** What an arrow connects, and what it had better not go through. */
export interface Ends {
  readonly from: Rect;
  readonly to: Rect;
  /** All pages, or all boxes of the page that both are on. */
  readonly others: readonly Rect[];
  /** Between two pages: the boxes on both of them that hold nothing. A line through one would cross out its name. */
  readonly inside?: readonly Rect[];
}
/** So far from another page it turns, if there is that much room. And so high is the name above one. */
const [TURN, TITLE] = [45, 28];
/** So far around its two pages it looks for a way first. */
const NEAR = 300;
/** With less room between two boxes than this, nobody sees a line there, only its head. So long can a bow be instead. */
const [SHORT, BOW] = [20, 300];
/** Between two boxes that are nearer than this there is only room for a few lines. */
const NARROW = 40;
/** What costs more than any length: to go through something, and to go around. And what costs a bit. */
const [THROUGH, AROUND, UNUSUAL] = [1e7, 1e5, 40];

/** The straight pieces of a way, as boxes that are only long. */
export const piecesOf = (path: Path): readonly Rect[] =>
  path.slice(1).map((two, k) => between(path[k] as Point, two));

/** The way from one box to another. It goes through something only when it can't get around it with four corners. */
export function route(ends: Ends): Loose[] {
  const { from, to, others } = ends;
  /** The page that only this one is on, or else the box itself. */
  const pageOf = (box: Rect, but: Rect): Rect =>
    others.find((one) => isIn(box, one) && !isIn(one, box) && !isIn(but, one)) ?? box;
  const [home, goal] = [pageOf(from, to), pageOf(to, from)];
  if (home === from && goal !== to) {
    // Out of a page it's the same way as into that page.
    return route({ ...ends, from: to, to: from }).reverse();
  }
  const isWithin = others.some((one) => isIn(from, one) && isIn(to, one));
  const whole = isWithin ? undefined : spanOf(others.length > 0 ? others : [home, goal]);
  const isLarge = whole !== undefined && (whole.wide > 1500 || whole.high > 700);
  const zoom =
    whole && isLarge
      ? Math.max(0.25, Math.min(1, 1000 / Math.max(1, whole.wide), 600 / Math.max(1, whole.high)))
      : 1;
  const titleHigh = isWithin ? TITLE : Math.round(TITLE / zoom);
  // Mostly only the pages around these two are in the way. Only when it would go through one further away, it asks all.
  const { x, y, wide, high } = spanOf([home, goal]);
  const area = { x: x - NEAR, y: y - NEAR, wide: wide + NEAR * 2, high: high + NEAR * 2 };
  const [near, far]: [Rect[], Rect[]] = [[], []];
  for (const one of others) {
    (isAcross(one, area, 0) ? near : far).push(one);
  }
  const path = wayAmong(aroundOf({ ...ends, others: near }, home, goal, zoom));
  const pieces = piecesOf(path);
  const span = spanOf(pieces);
  const isInWay = (one: Rect): boolean => {
    const tall = isWithin ? one : { ...one, y: one.y - titleHigh, high: one.high + titleHigh };
    return isAcross(tall, span, 0) && pieces.some((piece) => isAcross(piece, tall, 1));
  };
  return far.some(isInWay) ? wayAmong(aroundOf(ends, home, goal, zoom)) : path;
}
/** The best way among these. */
function wayAmong(around: Around): Loose[] {
  let [best, least]: [Loose[], number] = [[], Number.POSITIVE_INFINITY];
  for (const [extra, find] of pathsOf(around)) {
    if (least < extra) {
      break;
    }
    const path = find();
    const cost = path ? extra + costOf(path, around, least - extra) : least;
    // Of two that are as long it's always the first one, however a computer rounds.
    if (path && cost < least - 1) {
      [best, least] = [path, cost];
    }
  }
  return cornersOf(best);
}
/** All that an arrow has to do with, when its ends are on these pages. */
function aroundOf(
  { from, to, others, inside = [] }: Ends,
  home: Rect,
  goal: Rect,
  zoom = 1,
): Around {
  const [blocks, frames]: [Rect[], Rect[]] = [[from, to], []];
  for (const one of others) {
    const [isHome, isGoal] = [isIn(from, one), isIn(to, one)];
    if (isHome && isGoal) {
      frames.unshift(one);
    } else if (!isHome && !isGoal) {
      blocks.push(one);
    }
  }
  const isOther = (one: Rect): boolean =>
    ![from, to].some((box) => isIn(one, box) || isIn(box, one));
  const titleHigh = Math.round(TITLE / zoom);
  const above = Math.round(45 / zoom);
  const extraWide = Math.round(120 * (1 / zoom - 1));
  // The name of every page stands above it, and takes more room on the board from afar.
  const pages =
    frames.length === 0
      ? [...new Set([home, goal, ...blocks])].filter((page) => page !== from && page !== to)
      : [];
  const titles = pages.map((page) => ({
    x: page.x,
    y: page.y - titleHigh,
    wide:
      page === home || page === goal
        ? page.wide / 2
        : Math.min(page.wide, page.wide / 2 + extraWide),
    high: titleHigh + 2,
  }));
  const names = [...(frames.length === 0 ? inside.filter(isOther) : []), ...titles];
  return { from, to, home, goal, blocks, frames, names, titles, above };
}
/** Without the points at which it goes straight on, or where it is already. */
export function cornersOf(path: readonly Loose[]): Loose[] {
  const found: Loose[] = [];
  for (const point of path) {
    const goesOn = (way: Way): boolean =>
      found.at(-1)?.[way] === point[way] && found.at(-2)?.[way] === point[way];
    if (goesOn(0) || goesOn(1)) {
      found.pop();
    }
    if (found.at(-1)?.[0] !== point[0] || found.at(-1)?.[1] !== point[1]) {
      found.push(point);
    }
  }
  return found;
}
/** What a way costs. Once that's more than another one does, nobody has to know how much. */
function costOf(path: Path, { blocks, frames, names }: Around, most: number): number {
  const long = longOf(path);
  let cost = long + (long < SHORT ? AROUND + BOW : 0);
  for (const piece of piecesOf(path)) {
    for (const box of blocks) {
      cost += isAcross(piece, box, 1) ? THROUGH : 0;
      if (cost > most) {
        return cost;
      }
    }
    for (const name of names) {
      cost += isAcross(piece, name, 1) ? NAME : 0;
    }
    cost += frames.length > 0 ? tight(piece, blocks) : 0;
  }
  return cost;
}
/** What a line costs in a narrow gap, because others need that one. A long one costs more. */
function tight(piece: Rect, blocks: readonly Rect[]): number {
  const way = piece.wide > piece.high ? 0 : 1;
  const across = other(way);
  const at = start(piece, across);
  let [low, high] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
  for (const box of blocks) {
    if (meet(box, piece, way) > 0) {
      low = end(box, across) <= at ? Math.max(low, end(box, across)) : low;
      high = start(box, across) >= at ? Math.min(high, start(box, across)) : high;
    }
  }
  return high - low < NARROW ? 100 + size(piece, way) * 0.25 : 0;
}

type Find = () => Loose[] | undefined;
type Option = readonly [extra: number, find: Find];
/**
 * All that it could be, the usual ones first, and what each costs beside its length. Mostly the first one is free,
 * and then nobody looks for the others.
 */
function* pathsOf(around: Around): Generator<Option> {
  const { from, to, home, goal, frames } = around;
  const isLoop = isIn(from, to);
  // A page is left and reached at its side, because above and below a box there are mostly others. On one page both
  // ways are good. The corners say which one is the usual one: they stay where they are when a box grows.
  const isKnown = !isLoop && (frames.length > 0 || (home === from && goal === to));
  const isDown = Math.abs(goal.y - home.y) > Math.abs(goal.x - home.x);
  const both: readonly Way[] = isDown ? [1, 0] : [0, 1];
  const ways = isKnown ? both : ([0] as const);
  for (const [k, way] of ways.entries()) {
    const turns = turnsOf(around, way);
    for (const [n, along] of turns.entries()) {
      yield [(k / 2) * AROUND + (k + n) * UNUSUAL, () => twoCorners(around, way, along)];
    }
    const isTop = !isLoop && (isKnown || goal === to);
    const finds: readonly Find[] = [
      ...sides(around, spanOf([home, goal]), way).map(
        (along): Find =>
          () =>
            twoCorners(around, way, along),
      ),
      ...(isTop ? threeCorners(around, way) : []),
    ];
    for (const [n, find] of finds.entries()) {
      yield [AROUND + (k + turns.length + n) * UNUSUAL, find];
    }
  }
  yield* isLoop ? [] : isKnown ? aroundOnOne(around, ways) : aroundOnTwo(around);
}
/** On one page, or from page to page: around everything in between. */
const aroundOnOne = (around: Around, ways: readonly Way[]): readonly Option[] =>
  ways.map((way, k) => [(2 + k / 2) * AROUND, () => fourCorners(around, way)]);
/**
 * The same when a box on a page is an end. It leaves and arrives at the sides, unless names are in the way there. Then
 * it can also be from above or from below: the shortest one, and rather one with fewer corners.
 */
function aroundOnTwo(around: Around): readonly Option[] {
  const options = (
    ways: readonly Way[],
    count: number,
    find: typeof fourCorners,
  ): readonly Option[] => ways.map((way) => [AROUND + count * UNUSUAL, () => find(around, way)]);
  return isNameInWay(around)
    ? [...options([0, 1], 3, aroundOne), ...options([0, 1], 4, fourCorners)]
    : options([0], 4, fourCorners);
}
/** Out of its box, and up to this place. */
function begin({ from }: Around, way: Way, along: number): readonly Loose[] {
  const out = center(from, other(way));
  return [spot(way, edge(from, way, along), out), spot(way, along, out)];
}
const twoCorners = (around: Around, way: Way, along: number): Loose[] => [
  ...begin(around, way, along),
  ...arrive(around, way, along, center(around.from, other(way))),
];
/** Out at one side, and then into the other box from above or below. */
function threeCorners(around: Around, way: Way): readonly Find[] {
  const across = other(way);
  const lanes = sides(around, around.goal, across);
  return sides(around, around.home, way).flatMap((along) =>
    lanes.map((lane) => () => [
      ...[...begin(around, way, along), spot(way, along, lane)],
      ...arrive(around, across, lane, along),
    ]),
  );
}
/** The same, wherever there is a free way like that. */
function aroundOne(around: Around, way: Way): Loose[] | undefined {
  const turns = aroundCorner(around, way);
  if (!turns) {
    return undefined;
  }
  const [out, lane] = turns;
  return [
    ...[...begin(around, way, out), spot(way, out, lane)],
    ...arrive(around, other(way), lane, out),
  ];
}
/** Around everything in between, if there is a way. */
function fourCorners(around: Around, way: Way): Loose[] | undefined {
  const turns = alongLane(around, way);
  if (!turns) {
    return undefined;
  }
  const [first, lane, last] = turns;
  return [
    ...[...begin(around, way, first), spot(way, first, lane), spot(way, last, lane)],
    ...arrive(around, way, last, lane),
  ];
}
const spot = (way: Way, along: number, across: number): Loose =>
  way === 0 ? [along, across] : [across, along];
/** The side of a box that something at this place faces. */
const edge = (box: Rect, way: Way, along: number): number =>
  along > center(box, way) ? end(box, way) : start(box, way);
/** Where it turns between two pages: in the middle, or near one of them. */
function turnsOf({ from, to, home, goal }: Around, way: Way): readonly number[] {
  const isAfter = start(goal, way) > start(home, way);
  const [near, far] = isAfter ? [home, goal] : [goal, home];
  const room = start(far, way) - end(near, way);
  if (room <= 0) {
    return [];
  }
  if (room < SHORT) {
    // Two columns stand near each other. It still needs some room at both ends, or nobody sees its head.
    const [first, last] = isAfter ? [from, to] : [to, from];
    const [one, two] = [end(first, way), start(last, way)];
    const spare = Math.min(SHORT / 2, (two - one) / 2);
    return [Math.max(one + spare, Math.min(end(near, way) + room / 2, two - spare))];
  }
  const by = Math.min(room / 2, TURN);
  return [start(far, way) - by, end(near, way) + by];
}
/** It has gone so far in this direction, and from there it goes to its box: as near as it can to where it comes from. */
function arrive(around: Around, way: Way, along: number, wanted: number): readonly Loose[] {
  const { from, to } = around;
  const [least, most] = landing(around, way, along > center(to, way));
  // Back to what it is in, it goes a bit further down, because its words can stand above it.
  const last = isIn(from, to)
    ? Math.min(end(to, other(way)) - 4, wanted + CORNER)
    : Math.max(least, Math.min(wanted, most));
  const height = Math.abs(last - wanted) < 2 ? wanted : last;
  return [spot(way, along, height), spot(way, edge(to, way, along), height)];
}

/** How long a way is. */
export const longOf = (path: Path): number =>
  piecesOf(path).reduce((sum, { wide, high }) => sum + wide + high, 0);
/** Only a part of it: from so far along it to so far. */
export function partOf(path: Path, from: number, to: number): Path {
  const found: Point[] = [];
  let far = 0;
  for (const [k, { wide, high }] of piecesOf(path).entries()) {
    const [[ax, ay], [bx, by]] = [path[k], path[k + 1]] as [Point, Point];
    const long = wide + high;
    const [first, last] = [Math.max(0, from - far), Math.min(long, to - far)];
    if (last > first) {
      const at = (along: number): Point => [
        ax + ((bx - ax) * along) / long,
        ay + ((by - ay) * along) / long,
      ];
      found.push(...(found.length === 0 ? [at(first)] : []), at(last));
    }
    far += long;
  }
  return found;
}
/** How far it goes from its beginning until it leaves this page. When it never does, that's nothing. */
export function longIn(path: Path, page: Rect): number {
  let far = 0;
  for (const [k, { wide, high }] of piecesOf(path).entries()) {
    const [one, two] = [path[k], path[k + 1]] as [Point, Point];
    if (!holds(page, two)) {
      const way = high === 0 ? 0 : 1;
      const side = two[way] > one[way] ? end(page, way) : start(page, way);
      return far + Math.abs(side - one[way]);
    }
    far += wide + high;
  }
  return 0;
}
