// A line as a row of points: where it has a gap, and how few of its points are enough.
import type { Point } from "#engine/shape";

/** What is between two gaps, with the number of its first point. */
export type Run = readonly [first: number, points: readonly Point[]];
export function runsOf(points: readonly (Point | undefined)[]): readonly Run[] {
  const runs: [number, Point[]][] = [];
  let run: Point[] | undefined;
  for (const [k, point] of points.entries()) {
    if (!point) {
      run = undefined;
    } else if (run) {
      run.push(point);
    } else {
      run = [point];
      runs.push([k, run]);
    }
  }
  return runs;
}

/** Two points that are so close to each other are one. */
const SAME = 0.001;
/** The points at which a line goes on, by their numbers. Those that stand where the one before them does are left out. */
export function stepsOf(points: readonly Point[]): readonly number[] {
  let [x, y] = [Number.NaN, 0];
  const steps: number[] = [];
  for (const [k, point] of points.entries()) {
    if (!(Math.hypot(point[0] - x, point[1] - y) < SAME)) {
      steps.push(k);
      [x, y] = point;
    }
  }
  return steps;
}

/** So many points at most lie between two that stay. A line that goes on and on would take longer and longer otherwise. */
const MOST = 128;
/** The points that are enough, by their numbers. Nowhere is the line then further than `far` beside where it was. */
export function thinned(points: readonly Point[], far: number): readonly number[] {
  const last = points.length - 1;
  const stay = [0];
  const look = (from: number, to: number): void => {
    const [ax, ay] = points[from] as Point;
    const [bx, by] = points[to] as Point;
    const [across, down] = [bx - ax, by - ay];
    const long = across * across + down * down;
    let [most, at] = [far * far, 0];
    for (let k = from + 1; k < to; k++) {
      const point = points[k] as Point;
      const [x, y] = [point[0] - ax, point[1] - ay];
      // How far on the way it is, and from there how far beside that. Squares are enough to compare.
      const part = long > 0 ? Math.max(0, Math.min(1, (x * across + y * down) / long)) : 0;
      const beside = (x - across * part) ** 2 + (y - down * part) ** 2;
      if (beside > most) {
        [most, at] = [beside, k];
      }
    }
    if (at > 0) {
      look(from, at);
      look(at, to);
    } else {
      stay.push(to);
    }
  };
  for (let from = 0; from < last; from += MOST) {
    look(from, Math.min(last, from + MOST));
  }
  return stay;
}
