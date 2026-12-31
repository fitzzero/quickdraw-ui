// What was in sight stays in sight when somebody looks at the board from another side. There, everything is elsewhere in
// the window, and some of it is larger. So the view moves a bit, and it goes further away only as far as it has to.
import { end, type Point, type Rect, start } from "#board/rect";
import { type Camera, cameraOn, type High, NEAREST, stepTo, type Tilt } from "#board/turn";
import type { Pane, View } from "#board/view";

type Size = Pick<Pane, "wide" | "high">;
/** Points of the board that stand equally high above it, or on a box that stands turned. */
export interface Level {
  readonly height: number;
  readonly on?: Tilt | undefined;
  /** So many pixels of the window further up they are, from however far away one looks. That's for names. */
  readonly up: number;
  readonly points: readonly Point[];
}
/** The two that say how high something is. */
export const levelOf = (high: High): Pick<Level, "height" | "on"> =>
  typeof high === "number" ? { height: high } : high;
/** A part of the window, and what has to stay in it. */
export interface Held {
  readonly room: Rect;
  readonly levels: readonly Level[];
}

/** What of a rectangle lies in this shape, which has no dents. Its corners go around it like the hands of a clock. */
export const clipped = (rect: Rect, shape: readonly Point[]): readonly Point[] =>
  shape.reduce<readonly Point[]>(
    (points, from, k) => cut(points, from, shape[(k + 1) % shape.length] ?? from),
    cornersOf(rect),
  );
export const cornersOf = (rect: Rect): readonly Point[] => [
  [rect.x, rect.y],
  [end(rect, 0), rect.y],
  [end(rect, 0), end(rect, 1)],
  [rect.x, end(rect, 1)],
];
/**
 * What of a shape without dents one sees in this part of the window, when it's so high for this camera. All points are those of
 * the flat window. Whatever is behind the eye is on the outer side of two of these lines at least.
 */
export function partIn(
  points: readonly Point[],
  camera: Camera,
  pane: Size,
  height: number,
  room: Rect,
): readonly Point[] {
  const [x, y] = [pane.wide / 2, pane.high / 2];
  // Each of these is a line on the shape, wherever that stands. What is on its inner side has a number above zero.
  const sides: readonly ((step: readonly [number, number, number]) => number)[] = [
    ([across, , away]) => across - (room.x - x) * (1 + away),
    ([across, , away]) => (end(room, 0) - x) * (1 + away) - across,
    ([, along, away]) => along - (room.y - y) * (1 + away),
    ([, along, away]) => (end(room, 1) - y) * (1 + away) - along,
  ];
  return sides.reduce(
    (all, side) => cutBy(all, (point) => side(stepTo(camera, pane, point, height))),
    points,
  );
}
/** The part of a shape on the inner side of this line. */
const cut = (points: readonly Point[], from: Point, to: Point): readonly Point[] =>
  cutBy(points, (point) => leftOf(from, to, point));
function cutBy(points: readonly Point[], deepOf: (point: Point) => number): readonly Point[] {
  const deep = points.map(deepOf);
  if (deep.every((one) => one >= 0)) {
    return points;
  }
  return points.flatMap((point, at) => {
    const next = (at + 1) % points.length;
    const [[x, y], [toX, toY]] = [point, points[next] ?? point];
    const [here, there] = [deep[at] ?? 0, deep[next] ?? 0];
    const share = here / (here - there);
    const crossing: Point = [x + (toX - x) * share, y + (toY - y) * share];
    const isSame = here < 0 === there < 0;
    return [...(here < 0 ? [] : [point]), ...(isSame ? [] : [crossing])];
  });
}
/** Below zero, a point is on the outer side of an edge of such a shape. */
const leftOf = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number =>
  (bx - ax) * (y - ay) - (by - ay) * (x - ax);
/** Those that all others lie between. From wherever one looks, only they can be the outermost. */
export function outerOf(points: readonly Point[]): readonly Point[] {
  const all = [...points].sort((one, two) => one[0] - two[0] || one[1] - two[1]);
  return all.length < 4 ? all : [...halfAround(all), ...halfAround(all.reverse())];
}
/** Those of one half, but for the last one, which is the first of the other half. */
function halfAround(line: readonly Point[]): readonly Point[] {
  const found: Point[] = [];
  for (const point of line) {
    for (;;) {
      const [before, last] = [found.at(-2), found.at(-1)];
      if (!before || !last || leftOf(before, last, point) > 0) {
        break;
      }
      found.pop();
    }
    found.push(point);
  }
  return found.slice(0, -1);
}

/** Where the outermost of all these points are in the window. */
interface Extent {
  readonly from: Point;
  readonly to: Point;
  /** How far away from the eye the points at these edges are. Twice as far is half as large. */
  readonly away: { readonly from: Point; readonly to: Point };
}
/** Whatever is too near to the eye, or behind it, counts as if it was as near as something can be. */
function extentOf(
  levels: readonly Level[],
  { x, y, zoom }: View,
  { wide, high }: Size,
  camera: Camera,
): Extent {
  const [from, to] = [
    [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY] as [number, number],
    [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY] as [number, number],
  ];
  const away = { from: [1, 1] as [number, number], to: [1, 1] as [number, number] };
  for (const { height, on, up: above, points } of levels) {
    const own = on ? cameraOn(camera, { x, zoom }, on) : camera;
    const { right, down, up, from: first, rise } = own;
    const lifted = height * zoom * rise;
    for (const point of points) {
      const across = (point[0] - x) * zoom;
      const along = (point[1] - y) * zoom - above;
      const far = Math.max(
        NEAREST,
        1 + first[2] + right[2] * across + down[2] * along + up[2] * lifted,
      );
      for (const way of BOTH) {
        const middle = way === 0 ? wide / 2 : high / 2;
        const at =
          middle + (first[way] + right[way] * across + down[way] * along + up[way] * lifted) / far;
        if (at < from[way]) {
          [from[way], away.from[way]] = [at, far];
        }
        if (at > to[way]) {
          [to[way], away.to[way]] = [at, far];
        }
      }
    }
  }
  return { from, to, away };
}
const BOTH = [0, 1] as const;

/** How things stand in one direction, for whatever is nearest to leaving its room on either side. */
interface Tight {
  /** So far all of it has to go at least, and at most, or something is outside. */
  readonly least: number;
  readonly most: number;
  /** It could be so many times as large and still have room, if it was in the right place. */
  readonly by: number;
}
function tightIn(held: readonly Held[], view: View, pane: Size, camera: Camera): readonly Tight[] {
  const all = held.map(({ room, levels }) => ({ room, ...extentOf(levels, view, pane, camera) }));
  return BOTH.map((way) => {
    const starts = all.map(({ room, from, away }) => {
      const at = start(room, way);
      return { at, seen: from[way], away: away.from[way] };
    });
    const ends = all.map(({ room, to, away }) => {
      const at = end(room, way);
      return { at, seen: to[way], away: away.to[way] };
    });
    const first = starts.reduce((one, two) => (two.at - two.seen > one.at - one.seen ? two : one));
    const last = ends.reduce((one, two) => (two.at - two.seen < one.at - one.seen ? two : one));
    return {
      // In the window, whatever is nearer to the eye goes further with the same step.
      least: (first.at - first.seen) * first.away,
      most: (last.at - last.seen) * last.away,
      by: (last.at - first.at) / (last.seen - first.seen),
    };
  });
}

/** Each round gets several times nearer to where it ends, and nobody sees less than this. */
const [ROUNDS, NOTHING] = [40, 0.01];
/**
 * The view that is nearest to this one and has all of it where it has to be. It isn't nearer to the board than this one.
 * Where there is room to spare, whatever is in the middle of the window stays there.
 */
export function keepIn(all: readonly Held[], view: View, pane: Size, camera: Camera): View {
  const held = all.filter(({ levels }) => levels.length > 0);
  const { right, down } = camera;
  const size = right[0] * down[1] - down[0] * right[1];
  let { zoom } = view;
  /** So far everything has moved in the window from where it would be without this. */
  const moved: [number, number] = [0, 0];
  const now = (): View => ({
    // The way back to the flat board, as it is in the middle of the window.
    x: view.x - (moved[0] * down[1] - moved[1] * down[0]) / size / zoom,
    y: view.y - (moved[1] * right[0] - moved[0] * right[1]) / size / zoom,
    zoom,
  });
  // Whatever stands far above the board grows faster than the zoom says. So a whole step can go too far, and the next one back
  // again. Then it takes smaller ones.
  let [share, last] = [1, 0];
  for (let round = 0; held.length > 0 && round < ROUNDS; round++) {
    const by = Math.min(...tightIn(held, now(), pane, camera).map((one) => one.by));
    const whole = Math.min(view.zoom, zoom * by) / zoom;
    share = (whole - 1) * last < 0 ? share / 2 : Math.min(1, share * 1.5);
    last = whole - 1;
    zoom *= whole ** share;
    let far = Math.abs(last) * pane.wide;
    for (const [way, { least, most }] of tightIn(held, now(), pane, camera).entries()) {
      const step = stepIn(least, most, -(moved[way] ?? 0));
      moved[way] = (moved[way] ?? 0) + step;
      far = Math.max(far, Math.abs(step));
    }
    if (far < NOTHING) {
      break;
    }
  }
  return now();
}
/** The nearest step to the one that somebody wants. Where there isn't enough room, both ends get the same share. */
const stepIn = (least: number, most: number, wanted: number): number =>
  least > most ? (least + most) / 2 : Math.max(least, Math.min(wanted, most));
