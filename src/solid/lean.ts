// How a thing comes toward the hand, and leans toward the mouse. It's as if one looked at it from right above its middle:
// whatever comes nearer gets larger, and goes outward from there. So at rest, nothing on the page is anywhere else than
// without this.
import type { Pose } from "#engine/flesh";

/** So far away from the page is whoever looks at it, in pixels of the page. */
const EYE = 900;
/** The light falls from the left and from above. What turns to it gets lighter by so much. */
const [LEFT, ABOVE] = [0.6, 1.05];

/** All of its sizes are pixels of the page. */
export interface Thing {
  readonly wide: number;
  readonly high: number;
  readonly thick: number;
  /** How far it has come toward the hand, and by how many degrees it leans at most. */
  readonly rises: number;
  readonly leans: number;
}
type Point = readonly [x: number, y: number];
/** From -1 to 1, on which side of the middle the mouse is, and how far. */
const sideOf = (mouse: number, size: number): number =>
  size > 0 ? Math.min(1, Math.max(-1, (mouse / size) * 2)) : 0;

/**
 * Where each point of a thing is, and how much lighter the thing is by that. Everything counts from its middle, also where
 * the mouse is. Without a mouse, it only comes nearer. When it goes into the page, it does so most where the hand is.
 */
export function stanceOf(
  { wide, high, thick, rises, leans }: Thing,
  mouse?: Point,
): { readonly pose: Pose; readonly light: number } {
  const [across, down] = mouse ? [sideOf(mouse[0], wide), sideOf(mouse[1], high)] : [0, 0];
  const most = Math.tan((leans * Math.PI) / 180) / 2;
  // No corner of its face ever goes below the page. So a wide one leans less than a small one.
  const room = Math.max(0, thick + rises);
  const endDown = Math.min(most * high, room / 2);
  const endAcross = Math.min(most * wide, room - endDown);
  const way = rises < 0 ? -2 : 2;
  /** By so much, each pixel to the right is nearer than the one before it, and each one below. */
  const [a, b] = [(way * across * endAcross) / (wide || 1), (way * down * endDown) / (high || 1)];
  const [right, below, away] = [-a / EYE, -b / EYE, 1 - rises / EYE];
  const [slimX, slimY] = [1 / Math.hypot(1, a), 1 / Math.hypot(1, b)];
  // One looks at the page a bit from below, because one sees the lower side of all things. So what comes nearer also goes up.
  const pose = [
    ...[slimX, 0, 0],
    ...[-rises * right, slimY - rises * below, -rises * away],
    ...[right, below, away],
  ];
  return { pose, light: LEFT * a + ABOVE * b };
}

/** First the one, and then the other: what is on a thing goes along with that, and can lean itself. */
export const onto = (outer: Pose, own: Pose): Pose =>
  [0, 3, 6].flatMap((row) =>
    [0, 1, 2].map((column) =>
      [0, 1, 2].reduce((sum, k) => sum + (outer[row + k] ?? 0) * (own[k * 3 + column] ?? 0), 0),
    ),
  );
/** From where it is back to where it is at rest. Both together change nothing. */
export function backFrom([
  a = 1,
  b = 0,
  c = 0,
  d = 0,
  e = 1,
  f = 0,
  g = 0,
  h = 0,
  i = 1,
]: Pose): Pose {
  const all = [
    ...[e * i - f * h, c * h - b * i, b * f - c * e],
    ...[f * g - d * i, a * i - c * g, c * d - a * f],
    ...[d * h - e * g, b * g - a * h, a * e - b * d],
  ];
  const { 8: whole = 1 } = all;
  return all.map((one) => one / whole);
}
/** The same, counted from the corner of the window, for a thing with its middle here. A pixel of the page is so large there. */
export const placed = (pose: Pose, [x, y]: Point, scale: number): Pose =>
  onto(onto([scale, 0, x, 0, scale, y, 0, 0, 1], pose), [
    ...[1 / scale, 0, -x / scale],
    ...[0, 1 / scale, -y / scale],
    ...[0, 0, 1],
  ]);
