// From where one looks at the board. From the side, the layers of a page stand above each other. All of them are
// parallel, and one only sees those that are below the eye. So whatever stands higher lies in front of what stands lower,
// wherever on the board both of them are. Only a box that stands turned is not parallel to the others. It has a camera of
// its own, and through that, it's as flat as the board.
import type { Point } from "#board/rect";
import type { Pane, View } from "#board/view";
import { STEP } from "#engine/heights";

/** In degrees: how far one looks from above, and how far from the left. Below zero, it's from below and from the right. */
export type Turn = readonly [above: number, left: number];
export const FRONT: Turn = [0, 0];
/**
 * One for each face of the die, and whatever somebody lets go of goes into the nearest one: the front, from the left and
 * a bit from above, the same from the right, and as if the board lay on a table, with its lower edge in front of one.
 */
export const TURNS: readonly Turn[] = [FRONT, [28, 36], [28, -36], [-52, 0]];
/** So far the board turns. Any further, and a corner of the window would look past the horizon. */
const MOST = 56;
/** From so many degrees on, the layers are as far apart as they get. */
const APART = 40;
/**
 * That far they get only from the left and from the right. When the board is like a table, whatever stands higher hides
 * what lies behind it. So there, one layer is only nine pixels above the last one, and nothing hides the box above it.
 */
const ON_TABLE = 9 / STEP;
/** From so many degrees to the side on, it's all of it. */
const ASIDE = 30;
/** The eye is so far away from the board, for each pixel that the window is wide or high. */
const EYE = 1.36;
/** Nothing is seen from nearer than this, as a share of how far away the eye is from the board. */
export const NEAREST = 0.05;
/** So long it takes to get to another turn, in milliseconds. */
export const LONG = 420;

export const isFront = ([above, left]: Turn): boolean => above === 0 && left === 0;
export const isSameTurn = (one: Turn, two: Turn): boolean => one[0] === two[0] && one[1] === two[1];
/** Whether it's one of the faces. Anywhere else, one only is as long as a hand pulls the die. */
export const isFace = (turn: Turn): boolean => TURNS.some((one) => isSameTurn(one, turn));
const between = (least: number, value: number, most: number): number =>
  Math.max(least, Math.min(value, most));
export function within([above, left]: Turn): Turn {
  const by = Math.min(1, MOST / Math.max(1, Math.hypot(above, left)));
  return [above * by, left * by];
}
const apart = ([a, b]: Turn, [c, d]: Turn): number => Math.hypot(a - c, b - d);
/** How far away from the front it is, from 0 to 1. Each face of the die is all the way. */
export const farFrom = (turn: Turn): number => Math.min(1, apart(turn, FRONT) / APART);
export const nearest = (turn: Turn): Turn =>
  TURNS.reduce((best, one) => (apart(one, turn) < apart(best, turn) ? one : best), FRONT);
/** How much of the way one has gone after so many milliseconds. It begins quickly and ends slowly. */
export const shareAfter = (passed: number): number => 1 - (1 - between(0, passed / LONG, 1)) ** 4;
/** Where one is when so much of the way is done. */
export function onTheWay(from: Turn, to: Turn, share: number): Turn {
  const at = (way: 0 | 1): number => from[way] + (to[way] - from[way]) * share;
  return share === 1 ? to : [at(0), at(1)];
}

type Step = readonly [across: number, down: number, away: number];
/** What a turn does to each point. All of it in pixels of the window, and counted from the middle of it. */
export interface Camera {
  /**
   * Where a step of one pixel goes in the window: one to the right, one down, and one up from the board. The third number
   * is how much further away that is. Something twice as far away is half as large, and half as far from the middle.
   */
  readonly right: Step;
  readonly down: Step;
  readonly up: Step;
  /** Where the middle of the window goes itself. On the board, it stays there. */
  readonly from: Step;
  /** Above which point of the board the eye is, and how high. */
  readonly eye: readonly [x: number, y: number, height: number];
  /** So high one still sees something. When somebody comes nearer, a page that floats there goes past the eye. */
  readonly most: number;
  /** How far the layers have come apart, from 0 to 1. At the front, they lie on each other. */
  readonly rise: number;
  /** The same without what a table takes away from that. So far a box has turned that stands turned. */
  readonly open: number;
  /** How much one sees of the small names on edges, from 0 to 1. On a table, what is in a box would hide half of them. */
  readonly labels: number;
  /** It's for a box of which one sees the back. There is nothing on that. */
  readonly isBack?: true;
}
const NOWHERE: Step = [0, 0, 0];
export function cameraFor(turn: Turn, { wide, high }: Size): Camera {
  const [a, b] = turn.map((degrees) => (degrees * Math.PI) / 180) as [number, number];
  const [sinA, cosA, sinB, cosB] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
  const far = farFrom(turn);
  const aside = Math.min(1, Math.abs(turn[1]) / ASIDE);
  const eye = EYE * Math.max(wide, high);
  const above = cosB * cosA * eye;
  const open = far * (2 - far);
  return {
    right: [cosB, -sinA * sinB, (sinB * cosA) / eye],
    down: [0, cosA, sinA / eye],
    up: [sinB, sinA * cosB, (-cosB * cosA) / eye],
    from: NOWHERE,
    eye: [-sinB * cosA * eye, -sinA * eye, above],
    most: above * (1 - NEAREST),
    rise: open * (ON_TABLE + (1 - ON_TABLE) * aside),
    open,
    labels: between(0, (28 + turn[0]) / 16, 1),
  };
}
/** Where a point of the flat window goes, so high above the board. The point in the middle of the board stays there. */
export function turned(camera: Camera, pane: Size, at: Point, height = 0): Point {
  const [across, along, away] = stepTo(camera, pane, at, height);
  return [pane.wide / 2 + across / (1 + away), pane.high / 2 + along / (1 + away)];
}
/** The same before it's divided by how far away that is. Where the last number is below -1, it's behind the eye. */
export function stepTo(
  { right, down, up, from }: Camera,
  { wide, high }: Size,
  at: Point,
  height: number,
): Step {
  const [x, y] = [at[0] - wide / 2, at[1] - high / 2];
  const sum = (way: 0 | 1 | 2): number =>
    from[way] + right[way] * x + down[way] * y + up[way] * height;
  return [sum(0), sum(1), sum(2)];
}
/** The way back: what of a layer at this height is at this point of the window, as if one looked from the front. */
export function flatAt(camera: Camera, { wide, high }: Size, at: Point, height = 0): Point {
  const { right, down, up, from } = camera;
  const [x, y] = [at[0] - wide / 2, at[1] - high / 2];
  const middle = (way: 0 | 1 | 2): number => from[way] + up[way] * height;
  const away = 1 + middle(2);
  // Two lines cross: all that is as far across as this point, and all that is as far down.
  const [a, b, c] = [right[0] - x * right[2], down[0] - x * down[2], x * away - middle(0)];
  const [d, e, f] = [right[1] - y * right[2], down[1] - y * down[2], y * away - middle(1)];
  const size = a * e - b * d;
  return [wide / 2 + (c * e - b * f) / size, high / 2 + (a * f - c * d) / size];
}
type Size = Pick<Pane, "wide" | "high">;
/**
 * A flat window around the same middle, so large that all is in it that one sees from there, up to this height. With something
 * below the board, `low` is less than zero.
 */
export function paneFrom(camera: Camera, pane: Pane, high: number, low = 0): Pane {
  const corners = [0, pane.wide].flatMap((x) => [0, pane.high].map((y): Point => [x, y]));
  const heights = [low, Math.min(high, camera.most)];
  const seen = corners.flatMap((at) => heights.map((height) => flatAt(camera, pane, at, height)));
  const reach = (way: 0 | 1, size: number): number =>
    Math.ceil(Math.max(...seen.map((at) => Math.abs(at[way] - size / 2))) * 2);
  return { ...pane, wide: reach(0, pane.wide), high: reach(1, pane.high) };
}

// --- boxes that stand turned

/** A box that stands turned around the line through its middle, from top to bottom. All of it in pixels of the board. */
export interface Tilt {
  /** How far to the right this line is, and how high the lower side of the box is there. */
  readonly middle: number;
  readonly foot: number;
  readonly thick: number;
  /** From -180 to 180. Above zero, its right edge comes up, so its front looks to one's left. */
  readonly degrees: number;
  /** It stands on another one, and both turns count, that one's first. So it's on that one as if that was the board. */
  readonly on?: Tilt | undefined;
}
/**
 * How high something is, in pixels of the board: above that, or above the lower side of a box that stands turned. Then its
 * place counts as well as if that box lay flat.
 */
export type High = number | { readonly on: Tilt; readonly height: number };
/** Through which camera one sees something that is so high, and how high it is there in pixels of the window. */
export function through<From extends Camera | undefined>(
  camera: From,
  view: Pick<View, "x" | "zoom">,
  high: High,
): { readonly camera: Camera | From; readonly height: number } {
  const isTurned = typeof high !== "number";
  return {
    camera: camera && isTurned ? cameraOn(camera, view, high.on) : camera,
    height: (isTurned ? high.height : high) * view.zoom,
  };
}
/**
 * Where a point of such a box really is, so high above its lower side: how far to the right, and how high above whatever it
 * stands on. `open` says how far the board has turned, from 0 to 1.
 */
export function standing(
  { middle, foot, degrees }: Tilt,
  open: number,
  x: number,
  height: number,
): readonly [x: number, height: number] {
  const angle = (degrees * open * Math.PI) / 180;
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
  const [beside, over] = [x - middle, height * open];
  return [middle + beside * cosine - over * sine, foot * open + beside * sine + over * cosine];
}
/** The same for a point that is so high, however many boxes it stands on: how far to the right it is, and how high above the board. */
export function standsAt(
  x: number,
  high: High,
  open: number,
): readonly [x: number, height: number] {
  if (typeof high === "number" || open === 0) {
    return [x, typeof high === "number" ? high : high.height];
  }
  const { on, height } = high;
  const [toX, up] = standing(on, open, x, height);
  return standsAt(toX, on.on ? { on: on.on, height: up / open } : up / open, open);
}
/**
 * From where one looks at such a box. Through this camera, it lies flat where it would lie from the front, and heights count
 * from its lower side. When one sees its back, they count from its upper side down. So the back is where the front was.
 */
export function cameraOn(camera: Camera, view: Pick<View, "x" | "zoom">, tilt: Tilt): Camera {
  const own = turnedWith(camera, view, tilt);
  const { up, from, eye, open } = own;
  const thick = tilt.thick * view.zoom * open;
  if (eye[2] >= thick / 2) {
    return own;
  }
  const height = thick - eye[2];
  return {
    ...own,
    ...{ up: times(up, -1), from: sumOf(from, times(up, thick)) },
    ...{ eye: [eye[0], eye[1], height], most: height * (1 - NEAREST), isBack: true },
  };
}
/** The same without a look at the side that one sees. Whatever stands on another box goes on from this. */
function turnedWith(camera: Camera, view: Pick<View, "x" | "zoom">, tilt: Tilt): Camera {
  const { right, from, eye, open, ...around } = tilt.on
    ? turnedWith(camera, view, tilt.on)
    : camera;
  // On a table, everything stands only half as high, and so do both edges of the box.
  const by = open > 0 ? around.rise / open : 1;
  const up = times(around.up, by);
  const angle = (tilt.degrees * open * Math.PI) / 180;
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
  const middle = (tilt.middle - view.x) * view.zoom;
  const foot = tilt.foot * view.zoom * open;
  const [beside, over] = [eye[0] - middle, eye[2] / by - foot];
  const height = over * cosine - beside * sine;
  return {
    ...{ down: around.down, labels: around.labels, rise: open, open },
    right: sumOf(times(right, cosine), times(up, sine)),
    up: sumOf(times(up, cosine), times(right, -sine)),
    from: sumOf(from, times(right, middle * (1 - cosine)), times(up, foot - middle * sine)),
    eye: [middle + beside * cosine + over * sine, eye[1], height],
    most: height * (1 - NEAREST),
  };
}
const times = ([across, along, away]: Step, by: number): Step => [
  across * by,
  along * by,
  away * by,
];
const sumOf = (...all: readonly Step[]): Step =>
  all.reduce(([a, b, c], [d, e, f]) => [a + d, b + e, c + f], NOWHERE);
