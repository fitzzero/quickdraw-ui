// The words around a chart: at which moments, and how each of them is written.
import { expect, it } from "vitest";
import { clockOf, type Given, ticksIn, wordsOf } from "#chart/given";

const HOUR = 3600;
const given: Given = { says: "Power", most: 32, unit: "kW", from: 0, step: 300, lanes: [] };

it("says the time at round moments only, and never more often than there is room", () => {
  const day = ticksIn([19 * HOUR, 43 * HOUR], 8);
  expect(day.map((time) => clockOf(time))).toEqual([
    ...["21:00", "00:00", "03:00", "06:00", "09:00", "12:00", "15:00", "18:00"],
  ]);
  // Both ends are round here, so there's one more.
  expect(ticksIn([0, 24 * HOUR], 8)).toHaveLength(9);
  expect(ticksIn([100, 160], 8).map((time) => clockOf(time, true))).toEqual([
    ...["00:01:40", "00:01:50", "00:02:00", "00:02:10", "00:02:20", "00:02:30", "00:02:40"],
  ]);
  expect(ticksIn([5, 5], 8)).toEqual([5]);
  // Whoever has measured for ten years gets some as well.
  const long = ticksIn([0, 10 * 365 * 24 * HOUR], 8);
  expect(long.length).toBeGreaterThan(3);
  expect(long.length).toBeLessThan(10);
});

it("counts the seconds from midnight, also before that and after a day", () => {
  expect([0, -HOUR, 25 * HOUR, 86_399].map((time) => clockOf(time))).toEqual([
    ...["00:00", "23:00", "01:00", "23:59"],
  ]);
});

it("writes numbers with as many digits as one can see, and lets an app write them otherwise", () => {
  const { amountOf, levelOf, timeOf } = wordsOf(given);
  expect([amountOf(14.72), levelOf(8), timeOf(HOUR * 13.5)]).toEqual([
    "14.7 kW",
    "8.0 kW",
    "13:30",
  ]);
  expect(wordsOf({ ...given, most: 400 }).amountOf(14.72)).toBe("15 kW");
  expect(wordsOf({ ...given, most: 1, unit: "" }).amountOf(0.256)).toBe("0.26");
  const own = wordsOf({ ...given, levelOf: (value) => `${(value / 32) * 100} %` });
  expect([own.levelOf(8), own.amountOf(8)]).toEqual(["25 %", "8.0 kW"]);
  expect(wordsOf({ ...given, depth: "weeks" }).timeOf(HOUR * 24 * 2.5)).toBe("Day 3");
  expect(wordsOf({ ...given, depth: "months" }).timeOf(HOUR * 24 * 11)).toBe("12.");
  expect(wordsOf({ ...given, step: 5 }).timeOf(65)).toBe("00:01:05");
});
