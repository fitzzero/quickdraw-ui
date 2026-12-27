// How a thing leans toward the mouse. It's as if one looked at it from right above its middle: whatever comes nearer gets
// larger, and goes outward from there. So at rest, nothing on the page is anywhere else than without this.
/**
 * Three rows of four numbers. The first three of each say where a point goes: across, down, and how much farther away it
 * is by that, for all three to be divided by. The fourth ones are how much lighter the thing is, nothing, and where its
 * middle is, from above.
 */
export type Pose = readonly number[];

/** So far away from the page is whoever looks at it, in pixels of the page. */
const EYE = 900;
/** The light falls from the left and from above. What turns to it gets lighter by so much. */
const [LEFT, ABOVE] = [0.6, 1.05];

/** A thing in the window. All of its sizes are pixels of the screen. */
export interface Thing {
  /** Where its middle is. */
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
  readonly thick: number;
  /** How far it has come toward the hand, and by how many degrees it leans at most. */
  readonly rises: number;
  readonly leans: number;
  /** So many of those one pixel of the page has. */
  readonly scale: number;
}
/** From -1 to 1, on which side of the middle the mouse is, and how far. */
const sideOf = (mouse: number, middle: number, size: number): number =>
  size > 0 ? Math.min(1, Math.max(-1, ((mouse - middle) / size) * 2)) : 0;

/** Without a mouse, it only comes nearer. When it goes into the page, it does so most where the hand is. */
export function poseOf(thing: Thing, mouse?: readonly [x: number, y: number]): Pose {
  const { x, y, wide, high, thick, rises, leans, scale } = thing;
  const [across, down] = mouse ? [sideOf(mouse[0], x, wide), sideOf(mouse[1], y, high)] : [0, 0];
  const most = Math.tan((leans * Math.PI) / 180) / 2;
  // No corner of its face ever goes below the page. So a wide one leans less than a small one.
  const room = Math.max(0, thick + rises);
  const endDown = Math.min(most * high, room / 2);
  const endAcross = Math.min(most * wide, room - endDown);
  const way = rises < 0 ? -2 : 2;
  /** By so much, each pixel to the right is nearer than the one before it, and each one below. */
  const [a, b] = [(way * across * endAcross) / (wide || 1), (way * down * endDown) / (high || 1)];
  const eye = EYE * scale;
  const [right, below] = [-a / eye, -b / eye];
  const away = 1 - rises / eye - right * x - below * y;
  const [slimX, slimY] = [1 / Math.hypot(1, a), 1 / Math.hypot(1, b)];
  // One looks at the page a bit from below, because one sees the lower side of all things. So what comes nearer also goes up.
  const up = y - rises;
  return [
    ...[x * right + slimX, x * below, x * (away - slimX), LEFT * a + ABOVE * b],
    ...[up * right, up * below + slimY, up * away - y * slimY, 0],
    ...[right, below, away, y],
  ];
}

/** What is on a thing goes along with that, and can lean itself. */
export function onto(outer: Pose, own: Pose): Pose {
  const at = (all: Pose, row: number, column: number): number => all[row * 4 + column] ?? 0;
  return [0, 1, 2].flatMap((row) => [
    ...[0, 1, 2].map((column) =>
      [0, 1, 2].reduce((sum, k) => sum + at(outer, row, k) * at(own, k, column), 0),
    ),
    at(own, row, 3) + (row === 0 ? at(outer, row, 3) : 0),
  ]);
}
