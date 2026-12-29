// Cuts a floor into pieces, one for each of the things on it. That's for a floor of which nearly nothing is free: there, no two of
// them could be moved so that a third one has room between them. But pieces fit onto it whatever their sizes are.
import type { Point } from "#engine/shape";

/** A piece of a floor, in whatever somebody counts. */
export interface Piece {
  readonly u: number;
  readonly v: number;
  readonly wide: number;
  readonly deep: number;
}
/**
 * One for each of these sizes, and all of them together are the whole floor. It's cut in two again and again, always across, and so
 * that both halves are for about as much. The first ones get what is furthest away, and that's the way `ahead`.
 */
export function tilesOf(sizes: readonly number[], floor: Piece, ahead: Point): readonly Piece[] {
  if (sizes.length < 2) {
    return sizes.length === 0 ? [] : [floor];
  }
  const all = sumOf(sizes);
  let [count, first, off] = [1, sizes[0] ?? 0, Number.POSITIVE_INFINITY];
  for (let k = 1; k < sizes.length; k++) {
    const sum = sumOf(sizes.slice(0, k));
    if (Math.abs(sum - all / 2) < off) {
      [count, first, off] = [k, sum, Math.abs(sum - all / 2)];
    }
  }
  const { u, v, wide, deep } = floor;
  const part = all > 0 ? first / all : count / sizes.length;
  const isAcross = wide >= deep;
  const isFurther = ahead[isAcross ? 0 : 1] >= 0;
  /** The piece from one part of the way through it to another. */
  const between = (from: number, to: number): Piece =>
    isAcross
      ? { u: u + wide * from, v, wide: wide * (to - from), deep }
      : { u, v: v + deep * from, wide, deep: deep * (to - from) };
  const [far, near] = isFurther
    ? [between(1 - part, 1), between(0, 1 - part)]
    : [between(0, part), between(part, 1)];
  return [
    ...tilesOf(sizes.slice(0, count), far, ahead),
    ...tilesOf(sizes.slice(count), near, ahead),
  ];
}
const sumOf = (sizes: readonly number[]): number => sizes.reduce((sum, size) => sum + size, 0);
/** How much longer the longest of them is than it's wide. */
export const longestOf = (all: readonly Piece[]): number =>
  Math.max(1, ...all.map(({ wide, deep }) => Math.max(wide / deep, deep / wide)));
