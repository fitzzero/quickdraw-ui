// What an address can say about a chart, and what it can't.
import { expect, it } from "vitest";
import { chart as chartOf } from "#chart/chart";
import { diceWith, givenOf, lanesWith } from "#chart/fixture";
import { type ChartOptions, levelsOf, soundView, ticksIn, timesOf } from "#chart/given";
import { inside } from "#sketch/fixture";

const chart = inside(chartOf);

const [HOUR, DAY] = [3600, 86_400];
const readAt = (given: ChartOptions, at: number | undefined) =>
  chart({ ...given, view: { at } }).reads;

it("takes from an address only what can be a view", () => {
  const view = { at: 60, chosen: "boats", isFront: true, window: [0, 300] };
  expect(soundView(JSON.parse(JSON.stringify(view)))).toEqual(view);
  expect(soundView({ at: 5, chosen: 3 })).toEqual({ at: 5, chosen: 3 });
  for (const wrong of [undefined, null, "at=60", 7, []]) {
    expect(soundView(wrong)).toEqual({});
  }
  expect(
    soundView({ at: "noon", chosen: {}, isFront: "yes", window: [300, 0], other: true }),
  ).toEqual({});
  expect(soundView({ at: Number.NaN, window: [0, Number.POSITIVE_INFINITY] })).toEqual({});
  expect(soundView({ window: [0] })).toEqual({});
});

it("says of a week and of a month at which time of a day that was, when there are several values a day", () => {
  const hours = (count: number): readonly number[] => Array.from({ length: count }, (_, k) => k);
  const week = givenOf([{ id: "a", name: "This week", of: hours(24 * 7) }], {
    ...{ from: 0, step: HOUR, depth: "weeks" },
  });
  const says = [0, 6, 13].map((hour) => readAt(week, 2 * DAY + hour * HOUR).says);
  expect(says).toEqual(["Day 3, 00:00", "Day 3, 06:00", "Day 3, 13:00"]);
  const month = { ...week, depth: "months" } as const;
  expect(readAt(month, 13 * HOUR).says).toBe("Day 1, 13:00");
  // Below it, a day only has its name. And from close up, the hours in it are there.
  expect(timesOf(week, {}).map((one) => one.says)).toEqual(
    [1, 2, 3, 4, 5, 6, 7].map((day) => `Day ${day}`),
  );
  expect(timesOf(month, {}).map((one) => one.says)).toEqual([
    "1.",
    "2.",
    "3.",
    "4.",
    "5.",
    "6.",
    "7.",
  ]);
  const near = { window: [DAY - 6 * HOUR, DAY + 6 * HOUR] } as const;
  expect(timesOf(week, near).map((one) => one.says)).toContain("22:00");
  expect(timesOf(week, near).map((one) => one.says)).toContain("Day 2");
  // With one value for each day, there's no time to say. And an app says it all in its own way.
  expect(readAt({ ...week, step: DAY }, 2 * DAY).says).toBe("Day 3");
  expect(readAt({ ...week, timeOf: (time) => `at ${time}` }, 60 * 60).says).toBe("at 3600");
});

it("has no more times below it than there are values", () => {
  expect(ticksIn([0, 600], 8)).toHaveLength(6);
  expect(ticksIn([0, 600], 8, 300)).toEqual([0, 300, 600]);
  const few = givenOf([{ id: "a", name: "A", of: [1, 2, 3] }]);
  expect(timesOf(few, {}).map(({ says }) => says)).toEqual(["00:00", "00:05", "00:10"]);
});

it("reads the newest value when the chosen moment is older than all that is still there", () => {
  const given = givenOf(lanesWith(2, diceWith(8)), { from: 10 * HOUR });
  const newest = readAt(given, undefined);
  expect(readAt(given, 9 * HOUR)).toEqual(newest);
  // Nobody has chosen any, so no word stands at a plane.
  const ids = (at: number) => chart({ ...given, view: { at } }).marks.items?.map(({ id }) => id);
  expect(ids(9 * HOUR)).not.toContain("moment");
  expect(ids(10 * HOUR)).toContain("moment");
  expect(readAt(given, 10 * HOUR).at).toBe(10 * HOUR);
});

it("takes whatever isn't a number for a gap, and shows all others", () => {
  const wrong = [Number.NaN, Number.POSITIVE_INFINITY, "12", undefined] as readonly unknown[];
  const of = [1, ...wrong, 3] as readonly number[];
  const given = givenOf([{ id: "a", name: "A", of }]);
  const all = of.map((_, k) => readAt(given, k * 300).lanes[0]);
  expect(all.map((lane) => lane?.value)).toEqual([1, null, null, null, null, 3]);
  expect(all.map((lane) => lane?.says)).toEqual(["1.0 kW", "–", "–", "–", "–", "3.0 kW"]);
  expect(chart(given).table?.()).toContain("3.0 kW, 00:25");
  const none = Number.NaN;
  const own = chart({ ...given, most: none, from: none, step: none });
  expect([own.reads.at, own.reads.says]).toEqual([5, "00:00:05"]);
  expect(JSON.stringify(own.marks.items)).not.toContain("NaN");
  expect(levelsOf(given)).toHaveLength(4);
});

it("reads the last value, and has no plane, when nobody knows the moment", () => {
  const given = givenOf(lanesWith(2, diceWith(8)));
  const usual = chart(given);
  for (const wrong of [Number.NaN, Number.POSITIVE_INFINITY, null, "12"] as unknown as number[]) {
    for (const view of [{ at: wrong }, { at: wrong, last: wrong, window: [wrong, 600] as const }]) {
      const { reads, marks } = chart({ ...given, view });
      expect([reads, marks.items], String(wrong)).toEqual([usual.reads, usual.marks.items]);
    }
  }
});
