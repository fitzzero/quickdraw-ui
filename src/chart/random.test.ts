// Whatever numbers an app has, a chart draws them: no lane, one value, only gaps, all the same, far more than there are pixels.
// Nothing may throw, and nothing may stand nowhere.
import { expect, it } from "vitest";
import { chart as chartOf } from "#chart/chart";
import { diceWith, givenOf } from "#chart/fixture";
import type { ChartOptions } from "#chart/given";
import type { Series } from "#chart/series";
import { Lights } from "#engine/lights";
import { SHAPE } from "#engine/shape";
import type { Heard, SketchRoom } from "#engine/sketch";
import { bones } from "#skin/bones";
import { inside } from "#sketch/fixture";

const chart = inside(chartOf);

const night = { ...bones.paper, ground: 0x11111aff, ink: 0xffffffff };
const SORTS: Readonly<Record<string, (dice: () => number) => Series>> = {
  "nothing at all": () => [],
  "one value": (dice) => [dice() * 10],
  "only gaps": () => Array.from({ length: 50 }, () => null),
  "all the same": () => Array.from({ length: 50 }, () => 4),
  "all of them nothing": () => Array.from({ length: 50 }, () => 0),
  "gaps here and there": (dice) =>
    Array.from({ length: 80 }, () => (dice() < 0.3 ? null : dice() * 9)),
  "a gap at both ends": () =>
    Array.from({ length: 50 }, (_, k) => (k < 9 || k > 40 ? null : k / 9)),
  "more than the most": (dice) => Array.from({ length: 50 }, () => dice() * 900),
  "more than there are pixels": (dice) => Array.from({ length: 9000 }, () => dice() * 9),
  "less than nothing": (dice) => Array.from({ length: 50 }, () => dice() * 9 - 5),
};
const HANDS: readonly Heard[] = [
  { does: "point", at: [300, 200] },
  { does: "down", at: [300, 200], id: 1, isMouse: true },
  { does: "move", at: [340, 210], id: 1, isMouse: true },
  { does: "up", at: [340, 210], id: 1, isMouse: true },
  ...["ArrowLeft", "ArrowUp", "+", "+", "ArrowRight", "f", "-", "Enter", "Escape"].map(
    (key): Heard => ({ does: "key", key, isShift: false, isAlt: false }),
  ),
  { does: "wheel", at: [100, 100], by: -300 },
  { does: "point", at: undefined },
];
/** Draws it at rest, on its way and after everything that a hand can do. Says how many shapes that were. */
function drawn(given: ChartOptions, dice: () => number): number {
  const live = chart(given).open(() => undefined);
  const shapes = new Lights();
  let [time, count] = [0, 0];
  const room = (): SketchRoom => ({
    ...{ wide: 300 + dice() * 600, high: 160 + dice() * 300, time, isCalm: dice() < 0.2 },
    ...{ isFlat: false, rectOf: () => undefined },
    paper: dice() < 0.5 ? night : bones.paper,
    place: (name, at, { much = 1 } = {}) => {
      if (![...at, much].every(Number.isFinite)) {
        throw new Error(`${name} stands at ${at.join()}`);
      }
    },
    sizeOf: () => (dice() < 0.5 ? undefined : { wide: 20 + dice() * 60, high: 20 }),
  });
  const draw = (): void => {
    time += 40;
    live.draw(shapes, room());
    let lost = 0;
    for (let at = 0; at < shapes.count * SHAPE; at++) {
      // The first four numbers of a shape are its two points.
      lost += at % SHAPE < 4 && !Number.isFinite(shapes.floats[at]) ? 1 : 0;
    }
    expect(lost).toBe(0);
    count += shapes.count;
  };
  draw();
  for (const heard of HANDS) {
    live.hear?.(heard);
    draw();
  }
  expect(live.html(room())).not.toMatch(/NaN|Infinity|undefined/);
  live.take(chart({ ...given, path: ["other"], lanes: given.lanes.slice(0, 1) }));
  for (let k = 0; k < 6; k++) {
    draw();
  }
  expect(chart(given).table?.()).not.toMatch(/NaN|Infinity|undefined/);
  return count;
}

it.each(Object.keys(SORTS))("draws %s", (sort) => {
  const dice = diceWith(sort.length * 31);
  const series = SORTS[sort] ?? (() => []);
  for (const count of [0, 1, 3, 12]) {
    for (const depth of ["each", "days"] as const) {
      const lanes = Array.from({ length: count }, (_, id) => ({
        id,
        name: `Lane ${id}`,
        of: series(dice),
      }));
      expect(
        drawn(givenOf(lanes, { depth, usual: lanes.map(({ of }) => of) }), dice),
      ).toBeGreaterThan(0);
      drawn(givenOf(lanes, { depth, isSmall: true }), dice);
    }
  }
});

it("draws lanes that go on for different times, and a scale without anything on it", () => {
  const dice = diceWith(99);
  const all = Object.values(SORTS).map((series, id) => ({
    id,
    name: `${id}`,
    of: series(dice).slice(0, 300),
  }));
  expect(drawn(givenOf(all), dice)).toBeGreaterThan(0);
  expect(drawn(givenOf(all, { most: 0 }), dice)).toBeGreaterThan(0);
  expect(
    drawn(givenOf(all, { view: { at: -5, window: [900, 100], chosen: "nobody" } }), dice),
  ).toBeGreaterThan(0);
});
