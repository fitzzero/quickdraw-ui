// What somebody means at a point of the page: whatever a ray from the eye through that point hits first. It's what one sees
// there, because that's drawn on top.
import type { Point, Spot } from "#engine/shape";
import { crossAt, type Eye, standsAt } from "#scene/eye";
import type { Block } from "#scene/order";

/** So far on its way a ray gets into a block. Nothing comes back when it goes by. */
function hits(from: Spot, way: Spot, block: Block): number | undefined {
  const { left, right, near, far, low: foot = 0, high } = block;
  let [start, end] = [0, Number.POSITIVE_INFINITY];
  for (const [k, [low, top]] of (
    [
      [left, right],
      [foot, high],
      [near, far],
    ] as const
  ).entries()) {
    const [at, by] = [from[k] ?? 0, way[k] ?? 0];
    if (by === 0) {
      if (at < low || at > top) {
        return undefined;
      }
      continue;
    }
    const [one, other] = [(low - at) / by, (top - at) / by];
    start = Math.max(start, Math.min(one, other));
    end = Math.min(end, Math.max(one, other));
  }
  return start < end ? start : undefined;
}
/** Which of them that is, by its place in the list. */
export function aimAt(eye: Eye, point: Point, all: readonly Block[]): number | undefined {
  const from = standsAt(eye);
  // Any point that one sees there says the way. One on a floor far below is always in front of the eye, unless that looks up.
  const seen = crossAt(eye, point, [1, from[1] - 1]) ?? crossAt(eye, point, [1, from[1] + 1]);
  if (!seen) {
    return undefined;
  }
  const way = seen.map((one, k) => one - (from[k] ?? 0)) as unknown as Spot;
  let [best, least]: [number | undefined, number] = [undefined, Number.POSITIVE_INFINITY];
  for (const [n, block] of all.entries()) {
    const far = hits(from, way, block);
    if (far !== undefined && far < least) {
      [best, least] = [n, far];
    }
  }
  return best;
}
