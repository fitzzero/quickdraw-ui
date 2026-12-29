// Where the elements of things are. A browser has a lot to do for each element that goes somewhere, more than all of the
// picture takes. And nobody sees it: only the focus on it or marked words would show where it is. So it goes along in a few
// steps, and with the last of them it's there.
import type { Pose, Raised } from "#engine/flesh";
import { rectOf } from "#engine/given";
import type { Rect } from "#engine/shape";
import { backFrom } from "#solid/lean";
import type { Posed } from "#solid/raise";

/** So many pixels an element can be away from its thing: on the way, and when nothing moves any more. */
const [ON_ITS_WAY, THERE] = [2, 0.25];
const FLAT: Pose = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** The elements stay where they were in the picture before, unless that is too far away by now. */
export const inSteps = (
  raised: readonly Posed[],
  before: readonly Raised[],
  isMoving: boolean,
): readonly Raised[] =>
  raised.map(({ part, at, come, pose }) => {
    const now = { there: pose, back: backFrom(pose) };
    const last = before.find((one) => one.part === part && one.at === at)?.step;
    const far = between(last?.there ?? FLAT, pose, rectOf(part, at));
    return { part, at, come, now, step: far < (isMoving ? ON_ITS_WAY : THERE) ? last : now };
  });

/** How far apart the corners of a thing are in these two, at most. */
function between(one: Pose, other: Pose, { wide, high }: Rect): number {
  const corners = [-wide / 2, wide / 2].flatMap((x) =>
    [-high / 2, high / 2].map((y) => {
      const [[left, top], [right, bottom]] = [seenAt(one, x, y), seenAt(other, x, y)];
      return Math.max(Math.abs(right - left), Math.abs(bottom - top));
    }),
  );
  return Math.max(...corners);
}
/** Where one sees a point of it, counted from its middle at rest. */
function seenAt(pose: Pose, x: number, y: number): readonly [x: number, y: number] {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 1] = pose;
  const by = g * x + h * y + i;
  return [(a * x + b * y + c) / by, (d * x + e * y + f) / by];
}
