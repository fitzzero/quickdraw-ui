// Arrows that would lie on each other stand beside each other, in the order in which they cross least. Each piece
// stays in the room that it has: between the boxes there, and at the side of its own box.
import { isIn } from "#board/lanes";
import { end, meet, other, type Point, type Rect, start, type Way } from "#board/rect";
import { cornersOf, type Ends, type Loose, type Path, piecesOf, route } from "#board/route";

/** An arrow among others, with the names of the pages where it begins and ends. */
export interface Among extends Ends {
  readonly pages: readonly unknown[];
  /** One always sees it, whatever page one looks at. */
  readonly isAlways?: boolean;
}
/** One piece of an arrow that still finds its place beside others. */
interface Piece {
  readonly path: readonly Loose[];
  readonly own: Among;
  /** Which piece of it. */
  readonly k: number;
  readonly ends: readonly [Loose, Loose];
  /** Where it runs before all this. */
  readonly was: Rect;
  readonly at: number;
}
/** From where to where a piece can move, so that it's still the same way. */
interface Room {
  readonly least: number;
  readonly most: number;
}
/** So far apart they are where there is room, and at least so far. */
const [APART, NEAREST] = [14, 2.5];
/** One that ends so far before another one begins doesn't look like one line with it. */
const ALONE = 10;
/** So much room there is between the edge of a box and what is in it. */
const INSIDE = 12;
/** So long the beginning of an arrow stays at least, and its end, or nobody would see the head. */
const [BEGIN, HEAD] = [4, 10];

/** The ways of all arrows of a board. */
export const routes = (all: readonly Among[]): readonly Path[] => sideBySide(all.map(route), all);
/** The same where somebody knows already which way each of them takes when it's alone. */
export function sideBySide(ways: readonly Path[], all: readonly Among[]): readonly Path[] {
  const paths = ways.map((way) => way.map(([x, y]): Loose => [x, y]));
  // First the heights at which they leave and arrive. Those say which of them share a gap.
  for (const across of [1, 0] as const) {
    for (const group of groupsOf(paths, all, across)) {
      spread(inOrder(group, across), across);
    }
  }
  return paths.map(cornersOf);
}
/** The pieces that run in the other direction, those together that would lie on each other. One alone isn't there. */
function groupsOf(
  paths: readonly (readonly Loose[])[],
  all: readonly Among[],
  across: Way,
): readonly (readonly Piece[])[] {
  const pieces = paths
    .flatMap((path, k) => looseIn(path, all[k] as Among, across))
    .sort((one, two) => one.at - two.at);
  const groups: Piece[][] = [];
  /** Those that end so near before the next one that this can still belong to them. */
  let open: Piece[][] = [];
  for (const piece of pieces) {
    open = open.filter((group) => group.some(({ at }) => piece.at - at < APART));
    const near = open.filter((group) => group.some((one) => isBeside(one, piece, across)));
    const [first = [], ...rest] = near;
    if (near.length === 0) {
      groups.push(first);
      open.push(first);
    }
    first.push(...rest.flatMap((group) => group.splice(0)), piece);
  }
  return groups.filter(({ length }) => length > 1);
}
const looseIn = (path: readonly Loose[], own: Among, across: Way): readonly Piece[] =>
  piecesOf(path).flatMap((was, k) => {
    const ends = [path[k], path[k + 1]] as [Loose, Loose];
    const at = ends[0][across];
    return at === ends[1][across] ? [{ path, own, k, ends, was, at }] : [];
  });
/**
 * Whether two of them run beside each other for a while, and nearer than they should. On a board with many pages
 * nobody sees two arrows together that have no page in common, so those needn't make room for each other.
 */
const isBeside = (one: Piece, two: Piece, across: Way): boolean =>
  Math.abs(one.at - two.at) < APART &&
  meet(one.was, two.was, other(across)) > 0 &&
  (one.own.isAlways === true ||
    two.own.isAlways === true ||
    one.own.pages.some((page) => two.own.pages.includes(page)));

/** At its two ends it stays at the side of its box, or on this side of the next corner. */
function roomAtEnds({ path, own, k, at }: Piece, across: Way): Room {
  let [least, most] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
  const ends = [
    [path[k - 1], own.from, k === 1 ? BEGIN : 0],
    [path[k + 2], own.to, k === path.length - 3 ? HEAD : 0],
  ] as const;
  for (const [corner, box, room] of ends) {
    if (!corner) {
      // Between two boxes that touch each other, it runs right along its own one. There it can't go anywhere.
      const isAtEdge = at <= start(box, across) || at >= end(box, across);
      least = Math.max(least, isAtEdge ? at : start(box, across));
      most = Math.min(most, isAtEdge ? at : end(box, across));
    } else if (corner[across] < at) {
      least = Math.max(least, corner[across] + room);
    } else {
      most = Math.min(most, corner[across] - room);
    }
  }
  return { least, most };
}
function roomOf(piece: Piece, across: Way): Room {
  const { own, was, at } = piece;
  const { from, to, others } = own;
  let { least, most } = roomAtEnds(piece, across);
  // On one page, it crosses the edges of what its two boxes are in anyway.
  const isOnOne = others.some((box) => isIn(from, box) && isIn(to, box));
  const isOwn = (box: Rect): boolean => isOnOne && (isIn(from, box) || isIn(to, box));
  for (const [n, box] of others.entries()) {
    if (meet(box, was, other(across)) > 0 && !isOwn(box)) {
      // The boxes in this one stand a bit away from its edge.
      const next = others[n + 1];
      const spare = next && isIn(next, box) ? INSIDE : 0;
      const [low, high] = [start(box, across), end(box, across)];
      least = high <= at + 1 ? Math.max(least, high - spare) : least;
      most = low >= at - 1 ? Math.min(most, low + spare) : most;
    }
  }
  return { least: Math.min(least, at), most: Math.max(most, at) };
}

/** The order in which they cross least. Where that doesn't matter, it's the one that they have already. */
function inOrder(group: readonly Piece[], across: Way): readonly Piece[] {
  // How much rather each of them stands behind each other one.
  const wants = group.map(() => group.map(() => 0));
  for (const [k, one] of group.entries()) {
    for (const [n, two] of group.slice(0, k).entries()) {
      const more = meet(one.was, two.was, other(across)) > 0 ? behind(one, two, across) : 0;
      (wants[more > 0 ? k : n] as number[])[more > 0 ? n : k] = Math.abs(more);
    }
  }
  const [left, found]: [number[], Piece[]] = [[...group.keys()], []];
  while (left.length > 0) {
    const against = left.map((k) => left.reduce((sum, n) => sum + (wants[k]?.[n] ?? 0), 0));
    const [next = 0] = left.splice(against.indexOf(Math.min(...against)), 1);
    found.push(group[next] as Piece);
  }
  return found;
}
/** How much rather the first one stands behind the second one. Below zero, it's the other way round. */
function behind(one: Piece, two: Piece, across: Way): number {
  const along = other(across);
  const isAhead = ({ ends }: Piece): boolean => ends[1][along] > ends[0][along];
  const walk = (piece: Piece, isBack: boolean): Walk => ({
    ...{ path: piece.path, k: piece.k, by: isAhead(piece) === isBack ? -1 : 1 },
  });
  // Whoever walks down has what lies behind at the left.
  const [there, back]: [Point, Point] =
    across === 1
      ? [
          [1, 0],
          [-1, 0],
        ]
      : [
          [0, -1],
          [0, 1],
        ];
  return (
    sideOf(walk(one, across === 0), walk(two, across === 0), there) -
    sideOf(walk(one, across === 1), walk(two, across === 1), back)
  );
}
/** Somebody walks along an arrow, from this piece on, as it goes or back. */
interface Walk {
  readonly path: Path;
  readonly k: number;
  readonly by: 1 | -1;
}
/**
 * Somebody walks along two arrows that run beside each other, up to where they part. At which side of the second one
 * the first one had better be: 1 is right, and -1 is left. With 0 it doesn't matter.
 */
function sideOf(one: Walk, two: Walk, [x, y]: Point): number {
  const [far, turn] = aheadOf(one, [x, y]);
  const [farToo, turnToo] = aheadOf(two, [x, y]);
  if (Math.abs(far - farToo) >= APART) {
    return far < farToo ? turn : -turnToo;
  }
  if (turn !== turnToo || turn === 0) {
    return Math.sign(turn - turnToo);
  }
  const next = ({ path, k, by }: Walk): Walk => ({ path, k: k + by, by });
  return sideOf(next(one), next(two), turn > 0 ? [-y, x] : [y, -x]);
}
/** How far it goes straight on, and where it turns there: 1 is right, -1 is left, and 0 is its end. */
function aheadOf({ path, k, by }: Walk, [x, y]: Point): readonly [far: number, turn: number] {
  const at = by > 0 ? k + 1 : k;
  const [corner, next] = [path[at] as Point, path[at + by]];
  const turn = next ? x * (next[1] - corner[1]) - y * (next[0] - corner[0]) : 0;
  return [corner[0] * x + corner[1] * y, Math.sign(turn)];
}

/** Puts them beside each other in this order. Two that don't run beside each other can have the same place. */
function spread(group: readonly Piece[], across: Way): void {
  const along = other(across);
  const isMet = ({ was: one }: Piece, { was: two }: Piece): boolean =>
    start(one, along) < end(two, along) + ALONE && start(two, along) < end(one, along) + ALONE;
  /** For each of them, those to its left that it runs beside, and those to its right. */
  const before = group.map((one, k) =>
    [...group.keys()].filter((n) => n < k && isMet(one, group[n] as Piece)),
  );
  const after = group.map((one, k) =>
    [...group.keys()].filter((n) => n > k && isMet(one, group[n] as Piece)),
  );
  const rooms = group.map((piece) => roomOf(piece, across));
  const middle = group.reduce((sum, { at }) => sum + at, 0) / group.length;
  let [step, found] = [APART, placesFor(rooms, before, after, middle, APART)];
  while (!found.fits && step > NEAREST) {
    step *= 0.85;
    found = placesFor(rooms, before, after, middle, step);
  }
  const places = step < APART ? even(rooms, before, after, found.places) : found.places;
  for (const [k, { ends }] of group.entries()) {
    // Where there are too many of them, they rather lie on each other than on a box.
    const { least, most } = rooms[k] as Room;
    ends[0][across] = ends[1][across] = Math.max(least, Math.min(places[k] ?? 0, most));
  }
}
type Neighbors = readonly (readonly number[])[];
/** Around this middle, so far apart. And whether each of them has the room for that. */
function placesFor(
  rooms: readonly Room[],
  before: Neighbors,
  after: Neighbors,
  middle: number,
  step: number,
): { readonly places: readonly number[]; readonly fits: boolean } {
  /** How many stand to the left of each one, in the longest row, and how far left it can be. Then the same to the right. */
  const [ranks, low]: [number[], number[]] = [[], []];
  for (const [k, { least }] of rooms.entries()) {
    const those = before[k] ?? [];
    ranks[k] = Math.max(0, ...those.map((n) => (ranks[n] ?? 0) + 1));
    low[k] = Math.max(least + step / 2, ...those.map((n) => (low[n] ?? 0) + step));
  }
  const [rests, high]: [number[], number[]] = [[], []];
  for (const [k, { most }] of [...rooms.entries()].reverse()) {
    const those = after[k] ?? [];
    rests[k] = Math.max(0, ...those.map((n) => (rests[n] ?? 0) + 1));
    high[k] = Math.min(most - step / 2, ...those.map((n) => (high[n] ?? 0) - step));
  }
  const places: number[] = [];
  for (const k of rooms.keys()) {
    const wanted = middle + (((ranks[k] ?? 0) - (rests[k] ?? 0)) / 2) * step;
    const own = Math.max(low[k] ?? 0, Math.min(wanted, high[k] ?? 0));
    places[k] = Math.max(own, ...(before[k] ?? []).map((n) => (places[n] ?? 0) + step));
  }
  return { places, fits: low.every((at, k) => at <= (high[k] ?? 0) + 0.01) };
}
/** Where they stand too near, each goes to the middle of the room that its neighbors leave. */
function even(
  rooms: readonly Room[],
  before: Neighbors,
  after: Neighbors,
  from: readonly number[],
): readonly number[] {
  const found = [...from];
  for (let round = 0; round < 8; round++) {
    for (const [k, { least, most }] of rooms.entries()) {
      const left = Math.max(...(before[k] ?? []).map((n) => found[n] ?? 0));
      const right = Math.min(...(after[k] ?? []).map((n) => found[n] ?? 0));
      // The edge of a box may be half as far away as another line.
      const roomAt = (at: number): number =>
        Math.min(at - left, right - at, (at - least) * 2, (most - at) * 2, APART);
      const places = [
        (left + right) / 2,
        (left + most * 2) / 3,
        (least * 2 + right) / 3,
        (least + most) / 2,
      ];
      for (const place of places) {
        found[k] = roomAt(place) > roomAt(found[k] ?? 0) + 0.1 ? place : (found[k] ?? 0);
      }
    }
  }
  return found;
}
