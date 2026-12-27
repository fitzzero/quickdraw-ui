// Where an arrow runs on a board: straight pieces, across and down, with at most three corners. That follows
// from where the boxes are and from nothing else, so it's the same every time.
import {
  between,
  center,
  end,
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
type Loose = [x: number, y: number];
/** What an arrow connects, and what it had better not go through. */
export interface Ends {
  readonly from: Rect;
  readonly to: Rect;
  /** All pages, or all boxes of the page that both are on. */
  readonly others: readonly Rect[];
}
/** So far beside a box an arrow passes it. Every page has that much room, and above it there is its name. */
const [BESIDE, ABOVE] = [20, 45];
/** So far away from the corner of a page it arrives there, and so far apart are arrows that would lie on each other. */
const [CORNER, APART] = [28, 14];
/** What costs more than any length: to go through something, and to go around. And what costs a bit. */
const [THROUGH, AROUND, UNUSUAL] = [1e7, 1e5, 40];

/** Whether the first box is in the second one, or is that one. */
const isIn = (one: Rect, two: Rect): boolean =>
  one.x >= two.x &&
  one.y >= two.y &&
  one.x + one.wide <= two.x + two.wide &&
  one.y + one.high <= two.y + two.high;
/** The straight pieces of a way, as boxes that are only long. */
export const piecesOf = (path: Path): readonly Rect[] =>
  path.slice(1).map((two, k) => between(path[k] as Point, two));
/** Whether a piece goes through a box, and at least so deep into it. */
const isAcross = (piece: Rect, box: Rect, deep: number): boolean =>
  piece.x + piece.wide > box.x + deep &&
  piece.y + piece.high > box.y + deep &&
  piece.x < box.x + box.wide - deep &&
  piece.y < box.y + box.high - deep;

/** The way from one box to another. It goes through something only when it can't get around it with three corners. */
export function route({ from, to, others }: Ends): Loose[] {
  /** The page that only this one is on, or else the box itself. */
  const pageOf = (box: Rect, but: Rect): Rect =>
    others.find((one) => isIn(box, one) && !isIn(one, box) && !isIn(but, one)) ?? box;
  const [home, goal] = [pageOf(from, to), pageOf(to, from)];
  if (home === from && goal !== to) {
    // Out of a page it's the same way as into that page.
    return route({ from: to, to: from, others }).reverse();
  }
  const inTheWay = [from, to, ...others.filter((one) => !isIn(from, one) && !isIn(to, one))];
  let [best, least]: [Loose[], number] = [[], Number.POSITIVE_INFINITY];
  for (const [extra, path] of pathsOf(from, to, home, goal)) {
    if (least < extra) {
      break;
    }
    let cost = extra;
    for (const piece of piecesOf(path)) {
      cost += piece.wide + piece.high;
      for (const box of inTheWay) {
        cost += isAcross(piece, box, 1) ? THROUGH : 0;
      }
    }
    // Of two that are as long it's always the first one, however a computer rounds.
    if (cost < least - 1) {
      [best, least] = [path, cost];
    }
  }
  const isCorner = (point: Point, k: number): boolean =>
    !([0, 1] as const).some(
      (way) => best[k - 1]?.[way] === point[way] && best[k + 1]?.[way] === point[way],
    );
  return best.filter(isCorner);
}
/** All that it could be, the usual ones first, and what each costs beside its length. */
function* pathsOf(
  from: Rect,
  to: Rect,
  home: Rect,
  goal: Rect,
): Generator<readonly [extra: number, path: Loose[]]> {
  const isLoop = isIn(from, to);
  const spot = (way: Way, along: number, across: number): Loose =>
    way === 0 ? [along, across] : [across, along];
  const edge = (box: Rect, way: Way, along: number): number =>
    along > center(box, way) ? end(box, way) : start(box, way);
  /**
   * It has gone so far in this direction and arrives there: in the middle of the side, but at a page as near as
   * it can to where it comes from. The name of a page stands above its left half. To the box that it comes out
   * of, it goes back a bit further down, because its words can stand above it.
   */
  const arrive = (way: Way, along: number, wanted: number): readonly Loose[] => {
    const across = other(way);
    const [middle, corner] = [center(to, across), Math.min(CORNER, size(to, across) / 2)];
    const least = way === 0 ? start(to, 1) + corner : middle;
    const nearest = Math.max(least, Math.min(wanted, end(to, across) - corner));
    const usual = home !== from && goal === to ? nearest : middle;
    const last = isLoop ? Math.min(end(to, across) - 4, wanted + CORNER) : usual;
    const height = Math.abs(last - wanted) < 2 ? wanted : last;
    return [spot(way, along, height), spot(way, edge(to, way, along), height)];
  };
  const sides = (box: Rect, way: Way): readonly number[] => [
    end(box, way) + BESIDE,
    start(box, way) - (way === 0 ? BESIDE : ABOVE),
  ];
  // A page is left and reached at its side, because above and below a box there are others. The corners say which
  // way is the usual one: those stay where they are when a box grows.
  const isDown = Math.abs(goal.y - home.y) > Math.abs(goal.x - home.x);
  const ways: readonly Way[] = home !== from || goal !== to ? [0] : isDown ? [1, 0] : [0, 1];
  for (const [k, way] of ways.entries()) {
    const [out, across] = [center(from, other(way)), other(way)];
    const [near, far] = start(goal, way) > start(home, way) ? [home, goal] : [goal, home];
    const room = start(far, way) - end(near, way);
    // Between two pages it turns in the middle, or near one of them.
    const by = Math.min(room / 2, ABOVE);
    const turns: (readonly [along: number, beside?: number])[] =
      room < BESIDE ? [] : [[start(far, way) - by], [end(near, way) + by]];
    const usual = turns.length;
    turns.push(...sides(spanOf([home, goal]), way).map((along) => [along] as const));
    for (const along of goal === to && !isLoop ? sides(home, way) : []) {
      turns.push(...sides(goal, across).map((beside) => [along, beside] as const));
    }
    for (const [n, [along, beside]] of turns.entries()) {
      const extra = (n < usual ? k / 2 : 1) * AROUND + (k + n) * UNUSUAL;
      const first = [spot(way, edge(from, way, along), out), spot(way, along, out)];
      const rest =
        beside === undefined
          ? arrive(way, along, out)
          : [spot(way, along, beside), ...arrive(across, beside, along)];
      yield [extra, [...first, ...rest]];
    }
  }
}

/** One piece of an arrow that still finds its place beside others. */
interface Piece {
  readonly path: readonly Loose[];
  readonly pages: readonly unknown[];
  readonly ends: readonly [Loose, Loose];
  /** Where it runs before all this. */
  readonly was: Rect;
  readonly at: number;
  /** So much room it has, to both sides together: at the side of a box, or between two of them. */
  readonly room: number;
}
/** An arrow among others, with the names of the pages where it begins and ends. */
interface Among extends Ends {
  readonly pages: readonly unknown[];
}
/** The same for all arrows of a board. Those that would lie on each other stand beside each other. */
export function routes(all: readonly Among[]): readonly Path[] {
  const paths = all.map(route);
  for (const across of [0, 1] as const) {
    let groups: (readonly Piece[])[] = [];
    for (const piece of paths.flatMap((path, k) => looseIn(path, all[k] as Among, across))) {
      const near = groups.filter((group) => group.some((one) => isBeside(one, piece, across)));
      groups = [...groups.filter((group) => !near.includes(group)), [...near.flat(), piece]];
    }
    for (const group of groups.filter(({ length }) => length > 1)) {
      const step = Math.min(APART, ...group.map(({ room }) => room / group.length));
      const middle = group.reduce((sum, { at }) => sum + at, 0) / group.length;
      // The order in which they cross least.
      const inOrder = [...group].sort(
        (one, two) =>
          Math.round(one.at - two.at) || crossings(one, two, across) - crossings(two, one, across),
      );
      for (const [k, { ends }] of inOrder.entries()) {
        ends[0][across] = ends[1][across] = middle + (k - (group.length - 1) / 2) * step;
      }
    }
  }
  return paths;
}
/** The pieces that run in the other direction. */
const looseIn = (
  path: readonly Loose[],
  { from, to, pages }: Among,
  across: Way,
): readonly Piece[] =>
  piecesOf(path).flatMap((was, k) => {
    const ends = [path[k], path[k + 1]] as [Loose, Loose];
    const [at, before, after] = [ends[0][across], path[k - 1], path[k + 2]];
    const room = Math.min(
      before ? Math.abs(before[across] - at) * 2 : size(from, across),
      after ? Math.abs(after[across] - at) * 2 : size(to, across),
    );
    return at === ends[1][across] ? [{ path, pages, ends, was, at, room }] : [];
  });
/**
 * Whether two of them run beside each other for a while, and nearer than they should. On a board with many pages
 * nobody sees two arrows together that have no page in common, so those needn't make room for each other.
 */
const isBeside = (one: Piece, two: Piece, across: Way): boolean =>
  Math.abs(one.at - two.at) < APART &&
  meet(one.was, two.was, other(across)) > 0 &&
  one.pages.some((page) => two.pages.includes(page));
/** How often two arrows cross when the second one goes to the right of the first one, or below it. */
function crossings({ path, at }: Piece, second: Piece, across: Way): number {
  const [one, two] = second.ends;
  one[across] = two[across] = at + 3;
  const pieces = piecesOf(path);
  const count = piecesOf(second.path).flatMap((piece) =>
    pieces.filter((it) => isAcross(piece, it, -1)),
  ).length;
  one[across] = two[across] = second.at;
  return count;
}

/** Its beginning, as while somebody draws it: 0 is nothing of it, and 1 is all. */
export function partOf(path: Path, share: number): Path {
  const lengths = piecesOf(path).map(({ wide, high }) => wide + high);
  let left = share * lengths.reduce((sum, length) => sum + length, 0);
  const points = lengths.flatMap((length, k): Path => {
    const [[ax, ay], [bx, by]] = [path[k], path[k + 1]] as [Point, Point];
    const part = Math.max(0, Math.min(1, left / length));
    left -= length;
    return part > 0 ? [[ax + (bx - ax) * part, ay + (by - ay) * part]] : [];
  });
  return [...path.slice(0, 1), ...points];
}
