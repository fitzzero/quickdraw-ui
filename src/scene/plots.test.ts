import { expect, it } from "vitest";
import type { Plot } from "#scene/given";
import { DEEP, insideOf, landOf, plotsOf, spotOn, tallOf, WIDE } from "#scene/plots";

const plotsFrom = (...sizes: readonly number[]): readonly Plot[] =>
  sizes.map((size, id) => ({ id, name: `Plot ${id}`, size }));

it("shares the floor by size, with the small plots in front of the large ones", () => {
  for (const sizes of [
    [64, 16, 8, 6],
    [5],
    [1, 1],
    Array.from({ length: 23 }, (_, k) => 1 + ((k * 7) % 11)),
  ]) {
    const { plots, each } = landOf(plotsFrom(...sizes));
    expect(plots).toHaveLength(sizes.length);
    for (const { plot, left, right, near, far } of plots) {
      expect((right - left) * (far - near)).toBeCloseTo(plot.size * each, 6);
      expect(
        Math.min(left + WIDE / 2, WIDE / 2 - right, near + DEEP / 2, DEEP / 2 - far),
      ).toBeGreaterThan(-1e-6);
      expect(Math.min(right - left, far - near)).toBeGreaterThan(12);
    }
    for (const [k, one] of plots.entries()) {
      for (const other of plots.slice(k + 1)) {
        expect(one.right < other.left || one.far < other.near).toBe(true);
        expect(one.plot.size).toBeLessThanOrEqual(other.plot.size);
      }
    }
    expect(Math.max(...plots.map(({ far }) => far))).toBeCloseTo(DEEP / 2, 6);
  }
});

it("has the small ones on the side of whoever looks", () => {
  const [small, large] = landOf(plotsFrom(30, 5), true).plots;
  expect([small?.plot.size, small?.right]).toEqual([5, WIDE / 2]);
  expect(large?.left).toBeCloseTo(-WIDE / 2, 6);
  expect((small?.left ?? 0) - (large?.right ?? 0)).toBeCloseTo(14, 6);
});

it("has one floor for all things when an app gives no plots", () => {
  const things = [
    { id: 1, name: "One", floor: 3, high: 1 },
    { id: 2, name: "Two", floor: 5, high: 1 },
    { id: 3, name: "A line", through: [] },
  ];
  expect(plotsOf({ things })).toEqual([{ id: "", name: "", size: 16 }]);
  expect(plotsOf({ things: [], plots: plotsFrom(3) })).toEqual(plotsFrom(3));
  const [only] = landOf(plotsOf({ things: [] })).plots;
  expect((only?.right ?? 0) - (only?.left ?? 0)).toBeCloseTo(WIDE, 6);
});

it("makes what is four times as much twice as high, or four times when it should be even", () => {
  const heightOf = (high: number, grows?: "even"): number =>
    tallOf({ says: "", things: [], most: 8, grows }, high) - 9;
  expect(heightOf(8)).toBe(291);
  expect(heightOf(8) / heightOf(2)).toBeCloseTo(2, 9);
  expect(heightOf(8, "even") / heightOf(2, "even")).toBeCloseTo(4, 9);
  expect([heightOf(0), heightOf(-3), heightOf(800)]).toEqual([0, 0, 291]);
});

it("knows where a point of a plot is", () => {
  const land = landOf(plotsFrom(10, 30));
  const [small, large] = land.plots;
  expect(spotOn(land, [0, 0, 0], 0)).toEqual([small?.left, 0, small?.near]);
  expect(spotOn(land, [1, 0.5, 1], 1)).toEqual([large?.right, 150, large?.far]);
  expect(spotOn(land, [0.5, 0, 0.5])).toEqual([0, 0, 0]);
  const { left, near } = insideOf(small ?? { left: 0, right: 0, near: 0, far: 0 });
  expect([left - (small?.left ?? 0), near - (small?.near ?? 0)]).toEqual([5, 5]);
});
