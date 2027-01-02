// The nearest point of a line, or of a box that somebody looks at from the side.
import type { Point } from "#board/rect";

/** The nearest one on a straight line from here to there. */
export function nearestOn([fromX, fromY]: Point, [toX, toY]: Point, [x, y]: Point): Point {
  const [across, down] = [toX - fromX, toY - fromY];
  const long = across * across + down * down || 1;
  const share = Math.max(0, Math.min(1, ((x - fromX) * across + (y - fromY) * down) / long));
  return [fromX + across * share, fromY + down * share];
}
/** The nearest one in a shape without dents. Its corners go around it like the hands of a clock. */
export function nearestIn(corners: readonly Point[], at: Point): Point {
  const sides = corners.map(
    (from, k) => [from, corners[(k + 1) % corners.length] ?? from] as const,
  );
  const isIn = sides.every(
    ([[x, y], [toX, toY]]) => (toX - x) * (at[1] - y) >= (toY - y) * (at[0] - x),
  );
  const farFrom = ([x, y]: Point): number => Math.hypot(x - at[0], y - at[1]);
  return isIn
    ? at
    : sides
        .map(([from, to]) => nearestOn(from, to, at))
        .reduce((best, one) => (farFrom(one) < farFrom(best) ? one : best));
}
