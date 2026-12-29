// A panel that stands at an angle. It's as if one looked at it from right in front of its middle: one side is nearer, and so
// it's larger. Nothing here moves by itself, so words can lie on it, and one reads them as well as anywhere else.
import type { Css, Pose } from "#engine/flesh";
import type { Cells } from "#engine/page";
import { NARROW, STEEP, type Turned } from "#skin/skin";
import { matrixOf } from "#twin/matrix";

/** So far away is whoever looks at it, in pixels of the page. That's further than for a thing that leans, because it's larger. */
const EYE = 1500;

/** In degrees: how far its front looks to your right, and how far up. Below zero, that's to your left, and down. */
export type Turn = readonly [side: number, tilt: number];
export const turnOf = ({ left = 0, right = 0, up = 0, down = 0 }: Partial<Sides>): Turn => [
  right - left,
  up - down,
];
type Sides = Record<keyof Turned, number>;
/** Whether its words lie on it. With less than that, they stand upright on whole pixels, and one reads them better. */
export const carriesWords = (turn: Turn): boolean => Math.max(...turn.map(Math.abs)) >= STEEP;

/** Where each point of it is, counted from its middle. */
export function turnedPose(turn: Turn): Pose {
  const [side, tilt] = turn.map((degrees) => (degrees * Math.PI) / 180) as [number, number];
  const [cosSide, sinSide] = [Math.cos(side), Math.sin(side)];
  const [cosTilt, sinTilt] = [Math.cos(tilt), Math.sin(tilt)];
  // When it looks to the right, its left edge is nearer. When it looks up, its lower one is.
  return [
    ...[cosSide, 0, 0],
    ...[sinSide * sinTilt, cosTilt, 0],
    ...[(sinSide * cosTilt) / EYE, -sinTilt / EYE, 1],
  ];
}
/**
 * What stands turned does so before any code has come as well. A page that runs says with a class that it lies flat: in a
 * window with room for more, it can be as narrow as a phone, and whoever measures it wants it like that, too.
 */
export const turnedRule: NonNullable<Css["turned"]> = (me, { look: { turned } }) =>
  turned === undefined
    ? ""
    : `@media screen and (min-width:${NARROW}px) and (prefers-reduced-motion:no-preference){.qd:not(.flat) ${me}{transform:${matrixOf(turnedPose(turnOf(turned)))}}}`;

const known = new WeakMap<Cells, ReadonlyMap<number, Turned>>();
/** The boxes in a list that stand turned, by their numbers. */
export function turnedIn(list: Cells): ReadonlyMap<number, Turned> {
  const before = known.get(list);
  if (before) {
    return before;
  }
  const all = list.cells.flatMap(({ at, look: { turned } }) =>
    turned ? [[at, turned] as const] : [],
  );
  const found = new Map(all);
  known.set(list, found);
  return found;
}
const NONE: ReadonlyMap<number, Turn> = new Map();
/** The same on the way from what these boxes were in another look. */
export function turnedBetween(
  before: Cells | undefined,
  list: Cells,
  part: number,
): ReadonlyMap<number, Turn> {
  const [from, to] = [before && turnedIn(before), turnedIn(list)];
  if (!from?.size && to.size === 0) {
    return NONE;
  }
  const all = new Map<number, Turn>();
  for (const at of new Set([...(from?.keys() ?? []), ...to.keys()])) {
    const [start, end] = [turnOf(from?.get(at) ?? {}), turnOf(to.get(at) ?? {})];
    const between = (way: 0 | 1): number => start[way] + (end[way] - start[way]) * part;
    all.set(at, [between(0), between(1)]);
  }
  return all;
}
