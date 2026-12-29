import { expect, it } from "vitest";
import type { Id } from "#engine/list";
import type { Plot, Thing, Tower } from "#scene/given";
import {
  DEEP,
  homesOf,
  insideOf,
  type Land,
  landOf,
  sharesOf,
  spotOn,
  tallOf,
  WIDE,
} from "#scene/plots";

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
  const [home] = homesOf({ things });
  expect(home).toMatchObject({ plot: { id: "", name: "", size: 16 }, taken: 8, isFull: false });
  expect(homesOf({ things: [], plots: plotsFrom(3) })).toMatchObject([{ plot: plotsFrom(3)[0] }]);
  const [only] = landOf(sharesOf(homesOf({ things: [] }))).plots;
  expect((only?.right ?? 0) - (only?.left ?? 0)).toBeCloseTo(WIDE, 6);
});

it("knows what stands on which plot, and where there is more than has room", () => {
  const on = (id: number, plot: number | undefined, floor: number): Tower => ({
    ...{ id, name: `Thing ${id}`, on: plot, floor, high: 1 },
  });
  const things = [on(1, 0, 0.1), on(2, 0, 0.2), on(3, 1, 4), on(4, undefined, 1), on(5, 9, 1)];
  const homes = homesOf({ things, plots: plotsFrom(0.3, 3.9, 20) });
  const idsOf = (towers: readonly Tower[]): readonly Id[] => towers.map(({ id }) => id);
  expect(homes.map(({ towers, isFull }) => [idsOf(towers), isFull])).toEqual([
    // A tenth and two tenths are a bit more than three tenths, but only for a computer.
    [[1, 2], false],
    [[3], true],
    // What says nothing about that, or something that isn't there, is on the largest one.
    [[4, 5], false],
  ]);
});

it("has a piece of floor for whatever stands somewhere, also where nothing has room", () => {
  const thing: Tower = { id: "a", name: "A", on: 0, floor: 3, high: 1 };
  const sizesFor = (...sizes: readonly number[]): readonly number[] =>
    sharesOf(homesOf({ things: [thing], plots: plotsFrom(...sizes) })).map(({ size }) => size);
  expect(sizesFor(0, 40, 0)).toEqual([2, 40, 0]);
  expect(sizesFor(0)).toEqual([1]);
  expect(homesOf({ things: [thing], plots: plotsFrom(0) })[0]?.isFull).toBe(true);
});

it("has no floor for a plot without a size, as long as nothing stands on it", () => {
  const landFor = (things: readonly Thing[], ...sizes: readonly number[]): Land =>
    landOf(sharesOf(homesOf({ things, plots: plotsFrom(...sizes) })));
  const edgesIn = ({ plots }: Land): readonly (readonly number[])[] =>
    plots.map(({ left, right, near, far }) => [left, right, near, far]);
  // All of them, one between two others, and so many that they would have a row of their own.
  expect(landFor([], 0, 0, 0)).toEqual({ plots: [], each: 0 });
  expect(edgesIn(landFor([], 40, 0, 16))).toEqual(edgesIn(landFor([], 40, 16)));
  expect(edgesIn(landFor([], 40, 16, 8, 0, 0, 0, 0, 0))).toEqual(edgesIn(landFor([], 40, 16, 8)));
  // Whatever stands somewhere can be seen, and that goes for a line as well.
  const rope: Thing = { id: "rope", name: "Rope", on: 1, through: [] };
  expect(landFor([rope], 40, 0, 0).plots.map(({ plot }) => plot.id)).toEqual([1, 0]);
});

it("makes what is twice as much twice as high, or four times as much when an app wants to see what is small", () => {
  const heightOf = (high: number, grows?: "root" | "even"): number =>
    tallOf({ says: "", things: [], most: 8, grows }, high);
  expect(heightOf(8)).toBe(300);
  expect([heightOf(8) / heightOf(4), heightOf(2) / heightOf(1)]).toEqual([2, 2]);
  expect(heightOf(3, "even")).toBe(heightOf(3));
  expect(heightOf(8, "root") / heightOf(2, "root")).toBeCloseTo(2, 9);
  // What is almost nothing can still be seen.
  expect([heightOf(0), heightOf(-3), heightOf(0.1), heightOf(800)]).toEqual([9, 9, 9, 300]);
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
