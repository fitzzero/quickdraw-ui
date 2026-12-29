// What a chart is in space, and from where one looks at it. All of its sizes go with how wide it is. So a small one looks like a
// large one, and from the front, a pixel of it is a pixel of the page.
import type { Id } from "#engine/list";
import type { Point, Rect, Spot } from "#engine/shape";
import { cameraOf, type Eye, eyeBetween, seenAt } from "#scene/eye";

export type Size = Pick<Rect, "wide" | "high">;
/** So much room the words around a chart take, in pixels of the page. */
export interface Edges {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** The scale stands beside the wall in its depth, and takes so much there. */
  readonly wall: number;
  /** Half of the first and of the last time stands beside the chart. */
  readonly half: number;
}
/** The room for the words of a chart, and which of them have some. */
export interface Around extends Edges {
  /** The lanes whose names stand beside them. */
  readonly named: ReadonlySet<Id>;
  readonly hasScale: boolean;
}
export interface Stage {
  /** From the first moment that one sees to the last one. */
  readonly wide: number;
  /** So high is the most that there can be, from the front and in its depth. */
  readonly high: number;
  readonly tall: number;
  /** From one lane to the next one behind it. */
  readonly gap: number;
  /** So far the floor goes on before the first lane. */
  readonly edge: number;
  readonly front: Eye;
  readonly deep: Eye;
}

/** One looks at it from the right, where now is, and from above. Both are in degrees. */
const [TURN, ABOVE] = [21, 17];
/** From so many widths away. Nearer than that, now would be much larger than what was. */
const FAR = 1.3;
/** How high it is in its depth: a part of the room that there is, and between these parts of its width. */
const [HIGH, LEAST, MOST] = [0.58, 0.3, 0.55];
/** From one lane to the next one: what adds up can be further apart. All of them together are at most so deep. */
const GAPS = { sum: [0.153, 0.7], other: [0.109, 0.77] } as const;
const EDGE = 0.04;
/** The plane is a bit higher than the most that there can be. From the front, that's only so many pixels. */
const [TOP, OVER] = [1.058, 4];

export function stageFor(
  { wide, high }: Size,
  edges: Edges,
  { count, isSum }: { readonly count: number; readonly isSum: boolean },
): Stage {
  const { left, right, top, bottom } = edges;
  const [across, up] = [Math.max(40, wide - left - right), Math.max(20, high - top - bottom)];
  const [gap, whole] = GAPS[isSum ? "sum" : "other"];
  const sizes = {
    wide: across,
    high: up,
    tall: Math.min(across * MOST, Math.max(across * LEAST, up * HIGH)),
    gap: Math.min(gap, whole / Math.max(1, count)) * across,
    edge: EDGE * across,
  };
  const front: Eye = {
    ...{ turn: 0, above: 0, far: FAR * across, lens: FAR * across },
    ...{ at: [0, up / 2, 0], middle: [left + across / 2, top + up / 2] },
  };
  const back = count * sizes.gap;
  const start: Eye = {
    ...{ turn: TURN, above: ABOVE, far: FAR * across, lens: FAR * across },
    ...{ at: [0, sizes.tall / 2, back / 2], middle: [wide / 2, high / 2] },
  };
  const corners = cornersOf(sizes, back, edges);
  return { ...sizes, front, deep: fitted(start, corners, { wide, high }) };
}

/** A corner of a chart, with the room that the words beside it need. */
type Corner = readonly [at: Spot, edges: Partial<Edges>];
function cornersOf(
  { wide, tall, edge }: Pick<Stage, "wide" | "tall" | "edge">,
  back: number,
  { right, top, bottom, wall, half }: Edges,
): readonly Corner[] {
  const [start, end, above] = [-wide / 2, wide / 2, tall * TOP];
  return [
    // The times stand below the floor, and the moment above the plane, which can be anywhere.
    [[start, 0, -edge], { bottom, left: half }],
    [[end, 0, -edge], { bottom, right: half }],
    [[start, above, -edge], { top, left: half }],
    [[end, above, -edge], { top }],
    // Each lane has its name at its end, and the scale stands at the end of the wall.
    [[end, 0, 0], { right }],
    [[end, tall, back], { right: wall, top: top / 2 }],
    [[start, tall, back], { top: top / 2 }],
    [[start, 0, back], {}],
  ];
}
/** What all of them take on the page, with the words beside them or without those. */
function boundsOf(
  eye: Eye,
  corners: readonly Corner[],
  hasWords: boolean,
): Pick<Edges, "left" | "right" | "top" | "bottom"> {
  const camera = cameraOf(eye);
  const all = corners.map(([spot, edges]) => {
    const [x, y] = seenAt(camera, spot);
    const { left = 0, right = 0, top = 0, bottom = 0 } = hasWords ? edges : {};
    return { left: x - left, right: x + right, top: y - top, bottom: y + bottom };
  });
  return {
    left: Math.min(...all.map(({ left }) => left)),
    right: Math.max(...all.map(({ right }) => right)),
    top: Math.min(...all.map(({ top }) => top)),
    bottom: Math.max(...all.map(({ bottom }) => bottom)),
  };
}
/** After so many rounds, it fits to a tenth of a pixel. */
const ROUNDS = 7;
/** Looks at it so closely that all of it just fits, and brings it to the middle. */
function fitted(start: Eye, corners: readonly Corner[], { wide, high }: Size): Eye {
  let eye = start;
  for (let round = 0; round < ROUNDS; round++) {
    const [bare, all] = [boundsOf(eye, corners, false), boundsOf(eye, corners, true)];
    const [across, down] = [bare.right - bare.left, bare.bottom - bare.top];
    const [words, more] = [all.right - all.left - across, all.bottom - all.top - down];
    const grows = Math.max(0.05, Math.min((wide - words) / across, (high - more) / down));
    const nearer = { ...eye, lens: (eye.lens ?? 0) * grows };
    const { left, right, top, bottom } = boundsOf(nearer, corners, true);
    const [x, y] = eye.middle;
    const middle: Point = [x + (wide - left - right) / 2, y + (high - top - bottom) / 2];
    eye = { ...nearer, middle };
  }
  return eye;
}

/** So far one sees around it with the mouse, in degrees. */
const LEANS = [6, 4] as const;
/** From where one looks right now. `front` says how far it has turned to that, and `lean` where the mouse is, from -1 to 1. */
export function eyeOf({ front, deep }: Stage, part: number, [x, y]: Point = [0, 0]): Eye {
  const eye = eyeBetween(deep, front, part);
  const much = 1 - part;
  return {
    ...eye,
    turn: eye.turn + x * LEANS[0] * much,
    above: eye.above - y * LEANS[1] * much,
  };
}
/** So high is the plane, when the most is as high as that. */
export const topOf = (high: number, front: number): number =>
  high * (TOP - (TOP - 1) * front) + OVER * front;
/** So high is the most right now. */
export const highOf = ({ high, tall }: Stage, front: number): number =>
  tall + (high - tall) * front;
