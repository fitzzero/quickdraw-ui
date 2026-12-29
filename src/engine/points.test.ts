import { expect, it } from "vitest";
import { runsOf, stepsOf, thinned } from "#engine/points";
import type { Point } from "#engine/shape";

/** The same numbers each time. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}
const spot = (x: number): Point => [x, 0];

it("finds what is between two gaps, and where that begins", () => {
  const [a, b, c, d] = [spot(1), spot(2), spot(3), spot(4)] as const;
  expect(runsOf([a, b, c])).toEqual([[0, [a, b, c]]]);
  expect(runsOf([undefined, a, undefined, undefined, b, c, d, undefined])).toEqual([
    [1, [a]],
    [4, [b, c, d]],
  ]);
  expect(runsOf([])).toEqual([]);
  expect(runsOf([undefined, undefined])).toEqual([]);
});

it("leaves out a point that stands where the one before it does", () => {
  expect(stepsOf([])).toEqual([]);
  expect(stepsOf([spot(1), spot(1), spot(1.0005), spot(2), spot(1), spot(1)])).toEqual([0, 3, 4]);
  // Many small steps are a way all the same.
  const slow = Array.from({ length: 100 }, (_, k) => spot(k * 0.0004));
  const steps = stepsOf(slow);
  expect(steps.length).toBeGreaterThan(30);
  expect(steps.length).toBeLessThan(40);
});

/** How far a point is from the nearest of these pieces. */
const besides = ([x, y]: Point, line: readonly Point[]): number =>
  Math.min(
    ...line.slice(1).map(([bx, by], k) => {
      const [ax, ay] = line[k] as Point;
      const long = (bx - ax) ** 2 + (by - ay) ** 2;
      const part = long > 0 ? ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long : 0;
      const near = Math.max(0, Math.min(1, part));
      return Math.hypot(x - ax - (bx - ax) * near, y - ay - (by - ay) * near);
    }),
  );

it("needs only a few points for a line, and no point is ever far beside that", () => {
  const random = dice(5);
  const lines = {
    straight: Array.from({ length: 600 }, (_, k): Point => [k, 40 + k / 3]),
    curve: Array.from({ length: 600 }, (_, k): Point => [k / 2, 60 * Math.sin(k / 70)]),
    noise: Array.from({ length: 600 }, (_, k): Point => [k, random() * 80]),
    circle: Array.from(
      { length: 300 },
      (_, k): Point => [90 * Math.cos((k / 299) * 2 * Math.PI), 90 * Math.sin((k / 299) * 6.2832)],
    ),
    ...{ two: [spot(1), spot(9)], one: [spot(3)], same: [spot(3), spot(3), spot(3)] },
  };
  const counts = Object.entries(lines).map(([name, line]) => {
    const stay = thinned(line, 0.2);
    const few = stay.map((k) => line[k] as Point);
    // It begins and ends where the line does, and goes the same way.
    expect([stay[0], stay.at(-1)]).toEqual([0, line.length - 1]);
    expect(stay).toEqual([...stay].sort((one, other) => one - other));
    if (few.length > 1) {
      expect(Math.max(...line.map((point) => besides(point, few)))).toBeLessThanOrEqual(0.2001);
    }
    return [name, stay.length] as const;
  });
  const { straight, curve, noise, ...rest } = Object.fromEntries(counts);
  // Now and then a point stays, or a long line would take longer and longer to look through.
  expect(straight).toBeLessThan(8);
  expect(curve).toBeLessThan(60);
  expect(noise).toBeGreaterThan(500);
  expect(rest).toMatchObject({ two: 2, one: 1, same: 2 });
});
