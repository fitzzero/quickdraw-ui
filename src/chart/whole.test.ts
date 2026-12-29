// The small forms beside a chart: a ring, a meter, and the sign before a name.
import { expect, it } from "vitest";
import { chart } from "#chart/chart";
import { givenOf } from "#chart/fixture";
import { meter as meterOf, sign as signOf } from "#chart/meter";
import { ring as ringOf } from "#chart/ring";
import { inksOf } from "#chart/inks";
import type { ChartWhole } from "#chart/whole";
import { Lights } from "#engine/lights";
import type { Live, SketchRoom, OwnSketch } from "#engine/sketch";
import { css } from "#twin/color";
import { bones } from "#skin/bones";
import type { Paper } from "#skin/skin";
import { inside } from "#sketch/fixture";

const meter = inside(meterOf);
const sign = inside(signOf);
const ring = inside(ringOf);

const paper: Paper = {
  ...bones.paper,
  things: { crane: 0x7f9fffff, boat: 0x25b5a5ff, rest: 0x767a90ff },
};
const roomWith = (more: Partial<SketchRoom> = {}): SketchRoom => ({
  ...{ wide: 200, high: 8, time: 0, isCalm: false, isFlat: false, paper },
  ...{ place: () => undefined, sizeOf: () => undefined, rectOf: () => undefined },
  ...more,
});
const parts = [
  { id: "a", kind: "crane", value: 8 },
  { id: "b", kind: "boat", value: 4 },
  { id: "c", kind: "crane", value: null },
];
const whole: ChartWhole = { says: "12 of 16", most: 16, parts };
const live = (sketch: OwnSketch): Live => sketch.open(() => undefined);
/** How wide each colored box of a meter is, in the HTML that it writes. */
const boxesIn = (html: string): readonly (readonly [string, number])[] =>
  [...html.matchAll(/<rect x="[\d.]+" y="0" width="([\d.]+)"[^>]*fill="([^"]+)"/g)].map(
    ([, wide, fill]) => [fill ?? "", Number(wide)],
  );

it("shows one value of a most, and what it's made of", () => {
  const [below, ...all] = boxesIn(live(meter(whole)).html(roomWith()));
  expect(below?.[1]).toBe(200);
  const [crane, boat] = inksOf(
    { lanes: parts.map((part) => ({ ...part, name: "", of: [] })) },
    paper,
  );
  // Between two of them, one sees a bit of what is below. And of nothing, one sees nothing.
  expect(all).toEqual([
    [css(crane ?? 0), 98],
    [css(boat ?? 0), 48],
  ]);
});

it("shows only one part, in the color that its lane has in the chart", () => {
  const lanes = parts.map(({ id, kind }) => ({ id, kind, name: id, of: [1, 2] }));
  const inks = inksOf(givenOf(lanes), paper);
  for (const [k, { id }] of parts.entries()) {
    const only = { ...whole, only: id };
    const [, own] = boxesIn(live(meter({ ...only, most: 1 })).html(roomWith()));
    expect(own?.[0] ?? css(inks[k] ?? 0)).toBe(css(inks[k] ?? 0));
    expect(boxesIn(live(sign(only)).html(roomWith({ wide: 4, high: 28 })))).toEqual([
      [css(inks[k] ?? 0), 4],
    ]);
  }
  // A chart hands that over as it is.
  const { reads } = chart(givenOf(lanes, { most: 16, view: { chosen: "b" } }));
  expect(reads.whole).toMatchObject({
    chosen: "b",
    parts: [{ value: 2 }, { value: 2 }, { value: 2 }],
  });
});

it("is full at most, and never less than nothing", () => {
  const wide = (value: number): number | undefined =>
    boxesIn(live(meter({ most: 10, parts: [{ id: 1, value }] })).html(roomWith()))[1]?.[1];
  expect([wide(25), wide(10), wide(5), wide(-3)]).toEqual([200, 200, 100, undefined]);
  // With hardly anything in it, it's still round.
  expect(wide(0.05)).toBe(8);
});

it("flows to new numbers, and then it's quiet", () => {
  const shapes = new Lights();
  const own = live(meter(whole));
  const widths = (): readonly number[] =>
    Array.from({ length: shapes.count }, (_, k) => shapes.floats[k * 10 + 2] ?? 0);
  const draw = (time: number, more: Partial<SketchRoom> = {}): number | undefined => {
    shapes.clear();
    return own.draw(shapes, roomWith({ time, ...more }));
  };
  expect(draw(0)).toBeUndefined();
  const next = { ...whole, parts: parts.map((part) => ({ ...part, value: 2 })) };
  expect(own.take(meter(next))).toBe(true);
  expect(draw(1000)).toBe(0);
  expect(draw(1016)).toBe(0);
  const [, first = 0] = widths();
  expect(first).toBeLessThan(98);
  expect(first).toBeGreaterThan(60);
  let time = 1016;
  while (draw((time += 16)) !== undefined) {
    expect(time).toBeLessThan(2500);
  }
  expect(widths()).toEqual([200, 23, 23, 23]);
  // The same numbers once more are no news, and other things don't flow.
  expect(own.take(meter(next))).toBe(false);
  expect(own.take(meter({ ...next, parts: [{ id: "z", value: 16 }] }))).toBe(true);
  expect(draw(3000)).toBeUndefined();
  expect(widths()).toEqual([200, 200]);
  own.take(meter({ ...next, parts: [{ id: "z", value: 4 }] }));
  expect(draw(3016, { isCalm: true })).toBeUndefined();
  expect(widths()).toEqual([200, 50]);
  // Another kind of sketch has to go on by itself.
  expect(own.take(ring(whole))).toBe(true);
  expect(own.take({ ...ring(whole), of: {} })).toBeUndefined();
});

it("lets the chosen part rise out of its ring, and one sees all of it in every size", () => {
  const room = roomWith({ wide: 240, high: 190 });
  const heights = (chosen?: string): readonly number[] => {
    const shapes = new Lights();
    live(ring({ ...whole, ...(chosen !== undefined && { chosen }) })).draw(shapes, room);
    const all = Array.from({ length: shapes.count }, (_, k) => [
      ...[shapes.floats[k * 10] ?? 0, shapes.floats[k * 10 + 1] ?? 0],
    ]);
    const [xs, ys] = [all.map(([x]) => x ?? 0), all.map(([, y]) => y ?? 0)];
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  };
  const [left = 0, right = 0, top = 0, bottom = 0] = heights();
  expect([left > 0, right < 240, top > 0, bottom < 190]).toEqual([true, true, true, true]);
  expect(right - left).toBeGreaterThan(180);
  // The first part begins at the back. So the ring is higher there when that one has risen.
  expect(heights("a")[2]).toBeLessThan(top - 5);
  expect(live(ring(whole)).html(room)).toContain("<svg");
});

/** The same picture is the same text, but for the names of its colors: those count on and on. */
const seenIn = (sketch: OwnSketch, room = roomWith()): string =>
  live(sketch)
    .html(room)
    .replaceAll(/id="[^"]+"|url\([^)]+\)/g, "");
it("makes nothing pale for a part that isn't there, such as out of an old address", () => {
  const room = roomWith({ wide: 300, high: 200 });
  const usual = seenIn(ring(whole), room);
  expect(seenIn(ring({ ...whole, chosen: "gone" }), room)).toBe(usual);
  expect(seenIn(ring({ ...whole, chosen: "b" }), room)).not.toBe(usual);
});
it("takes what isn't a number for nothing at all", () => {
  const wrong = parts.map((part) => (part.value === null ? { ...part, value: Number.NaN } : part));
  for (const one of [ring, meter, sign]) {
    expect(seenIn(one({ ...whole, parts: wrong }))).toBe(seenIn(one(whole)));
    expect(seenIn(one({ ...whole, most: Number.NaN }))).not.toMatch(/NaN/);
  }
});
