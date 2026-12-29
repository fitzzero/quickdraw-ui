// A line as a row of points: where it has a gap, and how few of its points are enough.
import type { Point, Spot } from "#engine/shape";

/** On the page, or in space. */
export type Place = Point | Spot;
export const deepOf = (place: Place): number => place[2] ?? 0;

/** What is between two gaps, with the number of its first point. */
export type Run<P extends Place = Point> = readonly [first: number, points: readonly P[]];
export function runsOf<P extends Place>(points: readonly (P | undefined)[]): readonly Run<P>[] {
  const runs: [number, P[]][] = [];
  let run: P[] | undefined;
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
export function stepsOf(points: readonly Place[]): readonly number[] {
  let [x, y, z] = [Number.NaN, 0, 0];
  const steps: number[] = [];
  for (const [k, point] of points.entries()) {
    if (!(Math.hypot(point[0] - x, point[1] - y, deepOf(point) - z) < SAME)) {
      steps.push(k);
      [x, y, z] = [point[0], point[1], deepOf(point)];
    }
  }
  return steps;
}

/** So many points at most lie between two that stay. A line that goes on and on would take longer and longer otherwise. */
const MOST = 128;
/** The points that are enough, by their numbers. Nowhere is the line then further than `far` beside where it was. */
export function thinned(points: readonly Place[], far: number): readonly number[] {
  const last = points.length - 1;
  const stay = [0];
  // Long lines go through here for every picture in which they move. So nothing in there makes a list.
  const look = (from: number, to: number): void => {
    const [start, end] = [points[from] as Place, points[to] as Place];
    const [ax, ay, az] = [start[0], start[1], deepOf(start)];
    const [across, down, away] = [end[0] - ax, end[1] - ay, deepOf(end) - az];
    const long = across * across + down * down + away * away;
    let [most, at] = [far * far, 0];
    for (let k = from + 1; k < to; k++) {
      const point = points[k] as Place;
      const x = point[0] - ax;
      const y = point[1] - ay;
      const z = deepOf(point) - az;
      // How far on the way it is, and from there how far beside that. Squares are enough to compare.
      const on = x * across + y * down + z * away;
      const part = long > 0 ? Math.max(0, Math.min(1, on / long)) : 0;
      const u = x - across * part;
      const v = y - down * part;
      const w = z - away * part;
      const beside = u * u + v * v + w * w;
      if (beside > most) {
        most = beside;
        at = k;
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
