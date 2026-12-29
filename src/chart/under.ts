// What is below a hand: which moment, and which lane. Both go by the picture that somebody sees right now.
import { type Composed, momentOf, type Now } from "#chart/compose";
import { acrossAt } from "#chart/draw";
import type { Window } from "#chart/series";
import type { Point } from "#engine/shape";
import { seenAt } from "#scene/eye";

/** Which moment is at a point of the page, in seconds. */
export function momentAt({ eye, scene }: Composed, hand: Point): number | undefined {
  const { stage, pose, side } = scene;
  const { given, lines } = side;
  const window = lines.window.map((at) => given.from + at * given.step) as unknown as Window;
  return momentOf({ hand, front: pose.front, view: {} } as Now, given, { eye, stage, window });
}

/** So far beside a line somebody still means it. And with less than that below it, nobody can hit the area. */
const [BESIDE, THIN] = [16, 8];
/** Which lane is at a point of the page: the frontmost one whose area is there, or else the line that is nearest. */
export function laneAt({ scene, camera }: Composed, [px, py]: Point): number | undefined {
  const { side, stage, pose, laid } = scene;
  const xs = side.lines.moments.map(acrossAt(side, stage));
  const isGlass = side.isSum || pose.apart > 0.5;
  let [best, least]: [number | undefined, number] = [undefined, BESIDE];
  for (const [n, { top, foot }] of laid.lanes.entries()) {
    const z = n * stage.gap * pose.apart;
    const seen = (k: number, y = 0): Point => seenAt(camera, [xs[k] ?? 0, y, z]);
    const k = xs.findIndex((_, next) => next > 0 && px < seen(next, top[next] ?? 0)[0]);
    const [from, to] = [top[k - 1], top[k]];
    if (k < 1 || from === undefined || to === undefined) {
      continue;
    }
    const [[ax, ay], [bx, by]] = [seen(k - 1, from), seen(k, to)];
    if (px < ax) {
      continue;
    }
    const line = ay + ((by - ay) * (px - ax)) / (bx - ax || 1);
    const [, floor] = seen(k, foot[k]);
    // The area below a line belongs to it. Where that is thin, a bit above and below it does as well.
    const isIn = floor - line > THIN ? py >= line - 3 && py <= floor : Math.abs(py - line) < 5;
    if (isGlass && isIn) {
      return n;
    }
    if (Math.abs(py - line) < least) {
      [best, least] = [n, Math.abs(py - line)];
    }
  }
  return best;
}
