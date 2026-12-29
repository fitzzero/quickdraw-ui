// What somebody sees of a scene from where they are: all that stands there, from the back to the front.
import { type Camera, NEAREST } from "#engine/places";
import type { Rect } from "#engine/shape";
import { cameraOf, type Eye, standsAt } from "#scene/eye";
import type { Loose } from "#scene/loose";
import { type Block, inOrder } from "#scene/order";
import type { Standing } from "#scene/tower";
import type { Town } from "#scene/town";

/** Whatever can be there, and have a name. */
export type Known = Standing | Loose;
/** Something with the room that it takes up. */
export interface Placed extends Block {
  readonly one: Known;
}
/** From where one looks, and how much one sees. */
export interface Sight {
  readonly eye: Eye;
  /** How much of all of it. On the way to 0, it sinks into the floor. */
  readonly much: number;
  /** The part of the page that belongs to the scene. */
  readonly area: Rect;
}
export interface Seen extends Sight {
  readonly camera: Camera;
  readonly order: readonly Placed[];
  /** What lies on the floor, below all that stands there. */
  readonly flat: readonly Loose[];
}
/** Nothing that begins behind the eye can be drawn. */
function isAhead([a = 0, b = 0, c = 0, d = 1]: readonly number[], block: Block): boolean {
  const { left, right, near, far, low = 0, high } = block;
  const least = (by: number, one: number, other: number): number => Math.min(by * one, by * other);
  return least(a, left, right) + least(b, low, high) + least(c, near, far) + d > NEAREST;
}
export function seenFrom({ towers, loose }: Pick<Town, "towers" | "loose">, sight: Sight): Seen {
  const { eye, much } = sight;
  const camera = cameraOf(eye);
  const away = camera.slice(8);
  const isThere = (one: Known): boolean => isAhead(away, one.blockIn(much));
  const others = [...loose.values()].filter(isThere);
  const standing: readonly Known[] = [
    ...[...towers.values()].filter((one) => one.isThere && isThere(one)),
    ...others.filter(({ isFlat }) => !isFlat),
  ];
  const placed = standing.map((one): Placed => ({ ...one.blockIn(much), one }));
  const order = inOrder(placed, standsAt(eye));
  return { ...sight, camera, order, flat: others.filter(({ isFlat }) => isFlat) };
}
