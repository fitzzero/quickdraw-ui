// From where one looks at the board. From the side, the layers of a page stand above each other. All of them are
// parallel, and one only sees those that are below the eye. So whatever stands higher lies in front of what stands lower,
// wherever on the board both of them are.
import type { Point } from "#board/rect";
import type { Pane } from "#board/view";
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
  /** Above which point of the board the eye is, and how high. */
  readonly eye: readonly [x: number, y: number, height: number];
  /** So high one still sees something. When somebody comes nearer, a page that floats there goes past the eye. */
  readonly most: number;
  /** How far the layers have come apart, from 0 to 1. At the front, they lie on each other. */
  readonly rise: number;
  /** How much one sees of the small names on edges, from 0 to 1. On a table, what is in a box would hide half of them. */
  readonly labels: number;
}
export function cameraFor(turn: Turn, { wide, high }: Size): Camera {
  const [a, b] = turn.map((degrees) => (degrees * Math.PI) / 180) as [number, number];
  const [sinA, cosA, sinB, cosB] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
  const far = farFrom(turn);
  const aside = Math.min(1, Math.abs(turn[1]) / ASIDE);
  const eye = EYE * Math.max(wide, high);
  const above = cosB * cosA * eye;
  return {
    right: [cosB, -sinA * sinB, (sinB * cosA) / eye],
    down: [0, cosA, sinA / eye],
    up: [sinB, sinA * cosB, (-cosB * cosA) / eye],
    eye: [-sinB * cosA * eye, -sinA * eye, above],
    most: above * (1 - NEAREST),
    rise: far * (2 - far) * (ON_TABLE + (1 - ON_TABLE) * aside),
    labels: between(0, (28 + turn[0]) / 16, 1),
  };
}
/** Where a point of the flat window goes, so high above the board. The point in the middle of the board stays there. */
export function turned(camera: Camera, { wide, high }: Size, at: Point, height = 0): Point {
  const { right, down, up } = camera;
  const [x, y] = [at[0] - wide / 2, at[1] - high / 2];
  const sum = (way: 0 | 1 | 2): number => right[way] * x + down[way] * y + up[way] * height;
  const away = 1 + sum(2);
  return [wide / 2 + sum(0) / away, high / 2 + sum(1) / away];
}
/** The way back: what of a layer at this height is at this point of the window, as if one looked from the front. */
export function flatAt(camera: Camera, { wide, high }: Size, at: Point, height = 0): Point {
  const { right, down, up } = camera;
  const [x, y] = [at[0] - wide / 2, at[1] - high / 2];
  const away = 1 + up[2] * height;
  // Two lines cross: all that is as far across as this point, and all that is as far down.
  const [a, b, c] = [right[0] - x * right[2], down[0] - x * down[2], x * away - up[0] * height];
  const [d, e, f] = [right[1] - y * right[2], down[1] - y * down[2], y * away - up[1] * height];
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
