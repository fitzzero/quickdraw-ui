// The small chart for a tile: one line from the front, with nothing around it. What was is pale, and now is bright.
import { acrossAt, type Scene } from "#chart/draw";
import { SHINE } from "#chart/inks";
import type { Spot } from "#engine/shape";
import { faded } from "#skin/mix";

export function drawSmall({
  pen,
  side,
  stage,
  laid,
  sum,
  ground,
  isNight,
  much,
  hasEnds,
}: Scene): void {
  // With several lanes, it's all of them together. A line alone is the same.
  const top = side.isSum ? laid.sum : (laid.lanes[0]?.top ?? []);
  const xs = side.lines.moments.map(acrossAt(side, stage));
  const upper = top.map((y, k): Spot | undefined =>
    y === undefined ? undefined : [xs[k] ?? 0, y, 0],
  );
  const lower = upper.map((_, k): Spot => [xs[k] ?? 0, 0, 0]);
  const seen = (part: number): number => faded(sum, part * much);
  pen.sheet(upper, lower, { ink: seen(0.15), until: seen(0.02), covers: isNight ? 0 : 1 });
  pen.line(upper, {
    ...{ ink: seen(0.4), until: seen(1), thick: 1.8 },
    ...{ glow: isNight ? 7 : 0, shine: SHINE },
  });
  const end = upper.at(-1);
  if (end && hasEnds) {
    pen.beam(end, end, { ink: faded(ground | 255, much), thick: 9 });
    pen.beam(end, end, { ink: seen(1), thick: 5.5, glow: isNight ? 8 : 0, shine: SHINE });
  }
}
