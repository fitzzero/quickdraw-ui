// Lines that are smooth and still true, whatever somebody has measured.
import { expect, it } from "vitest";
import { flowAt, linesOf, momentsIn, sumAt, usualOf } from "#chart/lines";
import { exactAt, lastOf, type Series } from "#chart/series";

/** The same row of numbers each time, from 0 to 1. */
function numbers(seed: number): () => number {
  let last = seed;
  return () => (last = (last * 48_271) % 2_147_483_647) / 2_147_483_647;
}
/** A day with a few busy hours, and noise on top. */
function noisyDay(seed: number, count = 288): Series {
  const next = numbers(seed);
  const busy = Array.from(
    { length: 4 },
    () => [next() * count, 0.2 + next() * 0.6, 4 + next() * 14] as const,
  );
  return Array.from({ length: count }, (_, k) => {
    const all = busy.reduce(
      (sum, [at, much, wide]) => sum + much * Math.exp(-(((k - at) / wide) ** 2)),
      0.08,
    );
    return Math.max(0, all + (next() - 0.5) * 0.12);
  });
}
const highest = (all: Series): number => Math.max(...all.map((one) => one ?? 0));

it("keeps nine tenths of every peak on ten noisy days, and takes most of the noise away", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const day = noisyDay(seed * 101);
    const { rows, moments, soft } = linesOf([day], [0, 287], { points: 300, most: 2 });
    const line = rows[0] ?? [];
    expect(highest(line), `day ${seed}`).toBeGreaterThanOrEqual(highest(day) * 0.9);
    // And no peak is higher than what somebody has measured.
    expect(highest(line)).toBeLessThanOrEqual(highest(day) * 1.02);
    const way = (all: Series): number =>
      all.reduce<number>((sum, one, k) => sum + Math.abs((one ?? 0) - (all[k - 1] ?? one ?? 0)), 0);
    expect(soft).toBeGreaterThan(0.6);
    expect(way(line)).toBeLessThan(way(day) * 0.7);
    expect(line).toHaveLength(moments.length);
  }
});

it("goes through every value from close up, and never beyond the two beside it", () => {
  const day = noisyDay(7);
  const window = [100, 124] as const;
  const { rows, moments } = linesOf([day], window, { points: 300, most: 2 });
  for (const [n, at] of moments.entries()) {
    const now = rows[0]?.[n] ?? 0;
    const [before, after] = [day[Math.floor(at)] ?? 0, day[Math.ceil(at)] ?? 0];
    expect(now).toBeGreaterThanOrEqual(Math.min(before, after) - 1e-9);
    expect(now).toBeLessThanOrEqual(Math.max(before, after) + 1e-9);
    if (Number.isInteger(at)) {
      expect(now).toBeCloseTo(day[at] ?? 0, 9);
    }
  }
  expect(exactAt(day, 110.4)).toBe(day[110]);
});

it("has a gap where nobody has measured, in a line and in what they add up to", () => {
  const [one, other]: Series[] = [
    [1, 2, null, null, 3, 4, 5],
    [1, 1, 1, 1, 1, null, 1],
  ];
  const { rows, moments } = linesOf([one ?? [], other ?? []], [0, 6], { points: 6, most: 5 });
  expect(moments).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(rows[0]?.map((value) => value === null)).toEqual([
    false,
    false,
    true,
    true,
    false,
    false,
    false,
  ]);
  const sums = moments.map((_, k) => sumAt(rows, k));
  expect(sums.map((sum) => sum === null)).toEqual([false, false, true, true, false, true, false]);
  expect(sumAt(rows, 0)).toBeCloseTo(2, 6);
  // The first of them stands on nothing.
  expect(sumAt(rows, 2, 0)).toBe(0);
});

const SIZE = { points: 300, most: 10 };
it("takes whatever comes: one value, none, all the same, and more than there are pixels", () => {
  expect(linesOf([[7]], [0, 0], SIZE).rows).toEqual([[7]]);
  expect(linesOf([[]], [0, 0], SIZE).rows).toEqual([[null]]);
  expect(linesOf([], [0, 10], SIZE).rows).toEqual([]);
  const { rows } = linesOf([Array.from({ length: 50 }, () => 3)], [0, 49], SIZE);
  expect(new Set(rows[0]?.map((value) => Math.round((value ?? 0) * 1e6)))).toEqual(new Set([3e6]));
  const long = linesOf([noisyDay(3, 100_000)], [0, 99_999], SIZE);
  expect(long.moments.length).toBeLessThan(303);
  expect(long.rows[0]?.every((value) => value !== null)).toBe(true);
  expect(lastOf([[1, 2], [1, 2, 3], []])).toBe(2);
  expect(lastOf([])).toBe(0);
});

it("never goes below the floor, however quick a value falls", () => {
  const steep = Array.from({ length: 200 }, (_, k) => (k % 40 < 20 ? 1 : 0));
  const { rows } = linesOf([steep], [0, 199], SIZE);
  expect(Math.min(...(rows[0] ?? []).map((value) => value ?? 0))).toBeGreaterThanOrEqual(0);
});

it("has its points at the same moments while somebody pulls the time along", () => {
  const [first, second] = [momentsIn([10.3, 90.3], 160), momentsIn([11.7, 91.7], 160)];
  const shared = first.slice(1, -1).filter((at) => at > 11.7);
  expect(second).toEqual(expect.arrayContaining(shared));
  expect(first.length).toBeLessThanOrEqual(162);
  expect(first.length).toBeGreaterThan(80);
  expect([first[0], first.at(-1)]).toEqual([10.3, 90.3]);
});

it("adds up to the same line, whether the parts are smoothed or their sum", () => {
  const parts = [noisyDay(11), noisyDay(12), noisyDay(13)];
  const whole = parts[0]?.map((_, k) => parts.reduce((sum, part) => sum + (part[k] ?? 0), 0)) ?? [];
  const soft = 3;
  for (const at of [0, 31.5, 100, 200.25, 287]) {
    const sum = parts.reduce((all, part) => all + (flowAt(part, at, soft) ?? 0), 0);
    expect(sum).toBeCloseTo(flowAt(whole, at, soft) ?? 0, 2);
  }
});

it("says from where to where the same hours of other days went", () => {
  const days = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [3, 3, 3, 3, null, 3, 3, 3, 3, 3],
  ];
  const { moments, band } = usualOf(days, { window: [0, 9], soft: 0.6 }, { points: 9 });
  // It's only a rough idea. So a few moments are enough, and the last one is always among them.
  expect(moments).toEqual([0, 4, 8, 9]);
  expect(band.map((one) => one?.map((value) => Math.round(value * 100) / 100))).toEqual([
    [1, 3],
    [1, 1],
    [1, 3],
    [1, 3],
  ]);
  expect(usualOf([], { window: [0, 0], soft: 1 }, { points: 9 }).band).toEqual([undefined]);
});
