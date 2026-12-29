// What stands out is there in the line, however many values there are and however narrow the chart is: every high and every low
// one. And noise still goes.
import { describe, expect, it } from "vitest";
import { diceWith } from "#chart/fixture";
import { linesOf } from "#chart/lines";
import { peaksOf } from "#chart/peaks";
import type { Series } from "#chart/series";

/** A place in a day that somebody has to see. */
interface Event {
  readonly at: number;
  readonly value: number;
  /** What was there before and after. */
  readonly around: number;
}
/** About as much all day, a bit more or less by the hour, and noise on top. A few times it's much higher, or much lower. */
function dayWith(seed: number, count: number, events: number): readonly [Series, readonly Event[]] {
  const dice = diceWith(seed);
  const [noise, wave, start] = [dice() * 0.12, dice() * 0.4, dice() * 9];
  const usual = (k: number): number => 10 * (1 + wave * Math.sin((k / count) * 9 + start));
  const of = Array.from({ length: count }, (_, k) => usual(k) * (1 + (dice() * 2 - 1) * noise));
  const all: Event[] = [];
  for (let n = 0; n < events; n++) {
    const [at, long] = [Math.floor(dice() * count), 1 + Math.floor(dice() * 3)];
    const value = usual(at) * (n % 2 === 0 ? 1.5 + dice() * 2.5 : dice() * 0.5);
    // Two of them right beside each other are one.
    if (at + long < count && all.every((one) => Math.abs(one.at - at) > 6)) {
      of.fill(value, at, at + long);
      all.push({ at: at + (long >> 1), value, around: usual(at) });
    }
  }
  return [of, all];
}
/** So many points a line has in a large chart, on a phone and in a tile. */
const WIDTHS = { large: 420, phone: 170, tile: 109 } as const;
/** How much of a place one sees in a line: 1 is all of it. */
function seenOf(row: Series, moments: readonly number[], { at, value, around }: Event): number {
  const near = row.flatMap((one, k) =>
    one !== null && Math.abs((moments[k] ?? 0) - at) <= 1 ? (one - around) / (value - around) : [],
  );
  return Math.max(0, ...near);
}

describe.each(Object.entries(WIDTHS))("in the width of a %s chart", (_, points) => {
  it.each([288, 1440, 8640])("one sees each high and each low one of %i values", (count) => {
    let events = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const lanes = [dayWith(seed * 7919, count, 7), dayWith(seed * 104_729, count, 4)];
      const { rows, moments } = linesOf(
        lanes.map(([of]) => of),
        [0, count - 1],
        { points, most: 45 },
      );
      for (const [n, [, all]] of lanes.entries()) {
        for (const event of all) {
          const seen = seenOf(rows[n] ?? [], moments, event);
          expect(seen, `day ${seed}, lane ${n}, ${JSON.stringify(event)}`).toBeGreaterThan(0.9);
          events++;
        }
      }
      expect(moments.length).toBeLessThanOrEqual(points * 2 + 2);
    }
    expect(events).toBeGreaterThan(300);
  });
});

/** How far a line goes up and down altogether. */
const wayOf = (all: Series): number =>
  all.reduce<number>((sum, one, k) => sum + Math.abs((one ?? 0) - (all[k - 1] ?? one ?? 0)), 0);
it("and noise goes: without anything that stands out, a line is calm, and one spike changes that only beside it", () => {
  const dice = diceWith(5);
  const of = Array.from({ length: 1440 }, (_, k) => 10 + 3 * Math.sin(k / 200) + dice() - 0.5);
  const size = { points: 420, most: 45 };
  const calm = linesOf([of], [0, 1439], size);
  expect(wayOf(calm.rows[0] ?? [])).toBeLessThan(wayOf(of) * 0.1);
  const spiky = of.map((value, k) => (k === 879 ? 30 : value));
  const { rows, moments } = linesOf([spiky], [0, 1439], size);
  expect(rows[0]?.[moments.indexOf(879)]).toBeGreaterThan(28);
  const others = moments.filter((at) => Math.abs(at - 879) > 60);
  expect(others.length).toBeGreaterThan(300);
  for (const at of others) {
    const [now, before] = [
      rows[0]?.[moments.indexOf(at)],
      calm.rows[0]?.[calm.moments.indexOf(at)],
    ];
    expect(now).toBeCloseTo(before ?? 0, 9);
  }
});

it("shows an outage of a few minutes as one, and the newest value even when it's the highest", () => {
  const day = Array.from({ length: 1440 }, (_, k) => (k >= 700 && k < 705 ? 0 : 20));
  const { rows, moments } = linesOf([day], [0, 1439], { points: 420, most: 32 });
  expect(Math.min(...(rows[0] ?? []).map((one) => one ?? 0))).toBeLessThan(1);
  expect(moments).toContain(702);
  const now = [...day.slice(0, -1), 31];
  expect(linesOf([now], [0, 1439], { points: 420, most: 32 }).rows[0]?.at(-1)).toBeCloseTo(31, 0);
});

it("follows what goes on and off all day, each time and both ways", () => {
  const pump = Array.from({ length: 288 }, (_, k) => (k % 9 < 3 ? 6 : 0));
  const { rows, moments } = linesOf([pump], [0, 287], { points: 420, most: 32 });
  for (let k = 0; k + 9 < 288; k += 9) {
    expect(rows[0]?.[moments.indexOf(k + 1)], `on at ${k}`).toBeGreaterThan(5.4);
    expect(rows[0]?.[moments.indexOf(k + 6)], `off after ${k}`).toBeLessThan(0.6);
  }
});

it("measures each place against what is around it, and not against the highest of all", () => {
  // At night there's hardly anything, by day much, and once a spike that is higher than all.
  const day: number[] = Array.from({ length: 1440 }, (_, k) => (k < 400 ? 2 : 15));
  [day[200], day[500], day[900]] = [6, 31, 9];
  const { rows, moments } = linesOf([day], [0, 1439], { points: 420, most: 32 });
  const at = (k: number): number => rows[0]?.[moments.indexOf(k)] ?? 0;
  expect([at(200), at(500), at(900)].map(Math.round)).toEqual([6, 31, 9]);
  expect(peaksOf(day)).toContainEqual(
    expect.objectContaining({ at: 500, value: 31, isValley: false, falls: 29, isMost: true }),
  );
});

it("stays the same while somebody pulls the time along, also beside a place that is just gone", () => {
  const [day, events] = dayWith(77, 1440, 6);
  const size = { points: 420, most: 45 };
  const [first, second] = [linesOf([day], [200, 1200], size), linesOf([day], [207, 1207], size)];
  const shared = first.moments.filter((at) => at > 220 && at < 1190);
  expect(shared.length).toBeGreaterThan(200);
  for (const at of shared) {
    const [one, other] = [first, second].map(
      ({ rows, moments }) => rows[0]?.[moments.indexOf(at)] ?? Number.NaN,
    ) as [number, number];
    expect(other, `at ${at}`).toBeCloseTo(one, 9);
  }
  const [event] = events.filter(({ at }) => at > 300 && at < 1100);
  const from = (event?.at ?? 0) + 1;
  const beside = linesOf([day], [from, from + 1000], size).rows[0]?.[1] ?? 0;
  expect(Math.abs(beside - (event?.around ?? 0))).toBeLessThan(2.5);
});

it("takes gaps, rows without anything in them, and what isn't a number at all", () => {
  expect(peaksOf([])).toEqual([]);
  expect(peaksOf([null, null])).toEqual([]);
  expect(peaksOf([4, 4, 4])).toEqual([]);
  const [none, word] = [Number.NaN, "7" as unknown as number];
  const found = peaksOf([1, 1, 1, none, 1, 9, 1, word, 1, 1]);
  expect(found.map(({ at, falls }) => [at, falls])).toEqual([
    [4, 8],
    [5, 8],
    [6, 8],
  ]);
});
