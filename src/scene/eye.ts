// From where one looks at something in space: around its middle, from above, and from how far away. The engine gets that as
// twelve numbers, and brings every point to its place on the page by itself. So while only the eye moves, no shape is another
// one. Whoever wants to know where a point is seen, or which one lies below the mouse, asks here.
import { type Camera, NEAREST } from "#engine/places";
import type { Point, Spot } from "#engine/shape";
import type { Stance } from "#engine/sketch";

export type { Passing, Stance } from "#engine/sketch";

/** x goes to the right, y goes up, and z away from whoever looks. */
export interface Eye {
  /** By so many degrees it has gone around to the right side of what it looks at. */
  readonly turn: number;
  /** And by so many it looks down on it. */
  readonly above: number;
  /** How far away it is from there. */
  readonly far: number;
  /** What it looks at. */
  readonly at: Spot;
  /** Where one sees that on the page, from the corner of the box. */
  readonly middle: Point;
  /** So far away, one pixel in space is as large as one of the page. */
  readonly lens?: number;
}
export const LENS = 1100;

const mix = (from: number, to: number, part: number): number => from + (to - from) * part;
/** On the way from one eye to another. */
export const eyeBetween = (from: Eye, to: Eye, part: number): Eye => ({
  turn: mix(from.turn, to.turn, part),
  above: mix(from.above, to.above, part),
  far: mix(from.far, to.far, part),
  at: from.at.map((one, k) => mix(one, to.at[k] ?? 0, part)) as unknown as Spot,
  middle: from.middle.map((one, k) => mix(one, to.middle[k] ?? 0, part)) as unknown as Point,
  lens: mix(from.lens ?? LENS, to.lens ?? LENS, part),
});

/** What others have to know about it who look at something else. */
export const stanceOf = ({ turn, above, middle, far, lens = LENS }: Eye): Stance => ({
  ...{ turn, above, middle },
  scale: lens / far,
});
/** The same eye, when it looks from there. */
export const eyeFrom = (eye: Eye, { turn, above, middle, scale }: Stance): Eye => ({
  ...{ ...eye, turn, above, middle },
  lens: scale * eye.far,
});

/** The way of each direction in space, as this eye sees it: to the right, up, and away. */
type Ways = readonly [right: Spot, up: Spot, away: Spot];
function waysOf({ turn, above }: Pick<Eye, "turn" | "above">): Ways {
  const [t, a] = [(turn * Math.PI) / 180, (above * Math.PI) / 180];
  const [cosT, sinT, cosA, sinA] = [Math.cos(t), Math.sin(t), Math.cos(a), Math.sin(a)];
  return [
    [cosT, 0, sinT],
    [-sinT * sinA, cosA, cosT * sinA],
    [-sinT * cosA, -sinA, cosT * cosA],
  ];
}
/** Which way in space is straight up on the page. */
export const upOf = (eye: Pick<Eye, "turn" | "above">): Spot => waysOf(eye)[1];
const along = ([x, y, z]: Spot, [u, v, w]: Spot): number => x * u + y * v + z * w;

/** The twelve numbers of the engine. What lies as far away as the eye looks is as large as `lens / far` says. */
export function cameraOf(eye: Eye): Camera {
  const { far, at, middle, lens = LENS } = eye;
  const [right, up, away] = waysOf(eye);
  const [x, y] = middle;
  // How far away a point is counts in lenses, so it's 1 where one sees everything in its own size.
  const deep = away.map((one) => one / lens) as unknown as Spot;
  const start = (far - along(away, at)) / lens;
  const row = (way: Spot, sign: number, from: number): readonly number[] => [
    ...way.map((one, k) => sign * one + from * (deep[k] ?? 0)),
    -sign * along(way, at) + from * start,
  ];
  return [...row(right, 1, x), ...row(up, -1, y), ...deep, start];
}
/** Where one sees a point of space. It counts from the corner of the box. */
export function seenAt(camera: Camera, [x, y, z]: Spot): Point {
  const at = (row: number): number =>
    (camera[row] ?? 0) * x +
    (camera[row + 1] ?? 0) * y +
    (camera[row + 2] ?? 0) * z +
    (camera[row + 3] ?? 0);
  const away = Math.max(NEAREST, at(8));
  return [at(0) / away, at(4) / away];
}
/** How large a pixel of space is at a point. */
export function sizeAt(camera: Camera, [x, y, z]: Spot): number {
  const [a = 0, b = 0, c = 0, d = 1] = camera.slice(8);
  return 1 / Math.max(NEAREST, a * x + b * y + c * z + d);
}
/** Above which point of the floor the eye is, and how high above it. What is nearer to that covers what is further away. */
export function standsAt(eye: Eye): Spot {
  const [, , away] = waysOf(eye);
  return eye.at.map((one, k) => one - (away[k] ?? 0) * eye.far) as unknown as Spot;
}
/**
 * Which point of a plane one sees at a point of the page. The plane has the same x, y or z everywhere, and `along` says which of
 * them. Nothing comes back when it lies behind the eye there, or nowhere.
 */
export function crossAt(
  eye: Eye,
  [x, y]: Point,
  [axis, value]: readonly [along: 0 | 1 | 2, value: number],
): Spot | undefined {
  const { middle, lens = LENS } = eye;
  const [right, up, away] = waysOf(eye);
  const [across, down] = [(x - middle[0]) / lens, (y - middle[1]) / lens];
  const way = right.map((one, k) => one * across - (up[k] ?? 0) * down + (away[k] ?? 0));
  const from = standsAt(eye);
  const far = (value - from[axis]) / (way[axis] ?? 0);
  return far > 0 && Number.isFinite(far)
    ? (from.map((one, k) => (k === axis ? value : one + (way[k] ?? 0) * far)) as unknown as Spot)
    : undefined;
}
/** Which point of the floor one sees at a point of the page. Nothing comes back for one above the horizon. */
export const floorAt = (eye: Eye, point: Point, height = 0): Spot | undefined =>
  crossAt(eye, point, [1, height]);
