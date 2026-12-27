// Where an arrow runs on a board: straight pieces, across and down, with at most four corners. That follows
// from where the boxes are and from nothing else, so it's the same every time.
import { alongLane, type Around, isAcross, isIn, sides } from "#board/lanes";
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
}
/** So far from another page it turns, if there is that much room, and so far from the corner of one it arrives. */
const [TURN, CORNER] = [45, 28];
/** With less room between two boxes than this, nobody sees a line there, only its head. */
const SHORT = 20;
/** Between two boxes that are nearer than this there is only room for a few lines. */
const NARROW = 40;
/** What costs more than any length: to go through something, and to go around. And what costs a bit. */
const [THROUGH, AROUND, UNUSUAL] = [1e7, 1e5, 40];

/** The straight pieces of a way, as boxes that are only long. */
export const piecesOf = (path: Path): readonly Rect[] =>
  path.slice(1).map((two, k) => between(path[k] as Point, two));

/** The way from one box to another. It goes through something only when it can't get around it with four corners. */
export function route({ from, to, others }: Ends): Loose[] {
  /** The page that only this one is on, or else the box itself. */
  const pageOf = (box: Rect, but: Rect): Rect =>
    others.find((one) => isIn(box, one) && !isIn(one, box) && !isIn(but, one)) ?? box;
  const [home, goal] = [pageOf(from, to), pageOf(to, from)];
  if (home === from && goal !== to) {
    // Out of a page it's the same way as into that page.
    return route({ from: to, to: from, others }).reverse();
  }
  const [blocks, frames]: [Rect[], Rect[]] = [[from, to], []];
  for (const one of others) {
    const [isHome, isGoal] = [isIn(from, one), isIn(to, one)];
    if (isHome && isGoal) {
      frames.unshift(one);
    } else if (!isHome && !isGoal) {
      blocks.push(one);
    }
  }
  const around: Around = { from, to, home, goal, blocks, frames, others };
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
  const isCorner = (point: Point, k: number): boolean =>
    !([0, 1] as const).some(
      (way) => best[k - 1]?.[way] === point[way] && best[k + 1]?.[way] === point[way],
    );
  return best.filter(isCorner);
}
/** What a way costs. Once that's more than another one does, nobody has to know how much. */
function costOf(path: Path, { blocks, frames }: Around, most: number): number {
  const long = longOf(path);
  let cost = long + (long < SHORT ? AROUND * 1.5 : 0);
  for (const piece of piecesOf(path)) {
    for (const box of blocks) {
      cost += isAcross(piece, box, 1) ? THROUGH : 0;
      if (cost > most) {
        return cost;
      }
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
/**
 * All that it could be, the usual ones first, and what each costs beside its length. Mostly the first one is free,
 * and then nobody looks for the others.
 */
function* pathsOf(around: Around): Generator<readonly [extra: number, find: Find]> {
  const { from, to, home, goal, frames } = around;
  const isLoop = isIn(from, to);
  // A page is left and reached at its side, because above and below a box there are others. On one page one knows
  // those. The corners say which way is the usual one: they stay where they are when a box grows.
  const isKnown = !isLoop && (frames.length > 0 || (home === from && goal === to));
  const isDown = Math.abs(goal.y - home.y) > Math.abs(goal.x - home.x);
  const both: readonly Way[] = isDown ? [1, 0] : [0, 1];
  const ways = isKnown ? both : ([0] as const);
  for (const [k, way] of ways.entries()) {
    const turns = turnsOf(around, way);
    for (const [n, along] of turns.entries()) {
      yield [(k / 2) * AROUND + (k + n) * UNUSUAL, () => twoCorners(around, way, along)];
    }
    const beside = sides(around, spanOf([home, goal]), way);
    for (const [n, along] of beside.entries()) {
      const extra = AROUND + (k + turns.length + n) * UNUSUAL;
      yield [extra, () => twoCorners(around, way, along)];
    }
    const isTop = !isLoop && (isKnown || goal === to);
    const three = isTop ? threeCorners(around, way) : [];
    for (const [n, find] of three.entries()) {
      yield [AROUND + (k + turns.length + beside.length + n) * UNUSUAL, find];
    }
  }
  for (const [k, way] of isLoop ? [] : ways.entries()) {
    yield [(2 + k / 2) * AROUND, () => fourCorners(around, way)];
  }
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
/**
 * It has gone so far in this direction and arrives there: in the middle of the side, but at a page as near as it
 * can to where it comes from. The name of a page stands above its left half. To the box that it comes out of, it
 * goes back a bit further down, because its words can stand above it.
 */
function arrive(
  { from, to, home, goal, frames }: Around,
  way: Way,
  along: number,
  wanted: number,
): readonly Loose[] {
  const across = other(way);
  const [middle, corner] = [center(to, across), Math.min(CORNER, size(to, across) / 2)];
  const isLoop = isIn(from, to);
  const isOnOne = frames.length > 0 && !isLoop;
  const isNamed = way === 1 && (!isOnOne || along < center(to, 1));
  const least = isNamed ? middle : start(to, across) + corner;
  const nearest = Math.max(least, Math.min(wanted, end(to, across) - corner));
  const usual = isOnOne || (home !== from && goal === to) ? nearest : middle;
  const last = isLoop ? Math.min(end(to, across) - 4, wanted + CORNER) : usual;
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
