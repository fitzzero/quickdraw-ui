import { expect, it } from "vitest";
import { arrange, type Sized } from "#board/arrange";
import type { Point } from "#board/rect";

const phone = (name: string): Sized => ({ name, wide: 390, high: 844 });
const desk = (name: string): Sized => ({ name, wide: 1280, high: 800 });
const placed = (pages: readonly Sized[], places: Record<string, Point> = {}): object =>
  Object.fromEntries(arrange(pages, new Map(Object.entries(places))));

it("puts pages into rows when nobody has put any of them anywhere", () => {
  const pages = ["A", "B", "C", "D"].map(phone);
  expect(placed(pages)).toEqual({ A: [0, 0], B: [480, 0], C: [960, 0], D: [0, 974] });
  // Of many, a row is about as wide as all rows are high.
  const rows = arrange(
    Array.from({ length: 48 }, (_, k) => desk(`${k}`)),
    new Map(),
  );
  const [right, bottom] = [0, 1].map((way) =>
    Math.max(...[...rows.values()].map((at) => at[way] ?? 0)),
  );
  expect(right).toBeGreaterThan(5000);
  expect(bottom).toBeGreaterThan(3000);
});

it("leaves a page where somebody has put it, and puts the next one beside it", () => {
  expect(placed([phone("A"), phone("B")], { A: [100, 50] })).toEqual({
    A: [100, 50],
    B: [580, 50],
  });
  // There's one already, so it goes on to the right.
  expect(placed([phone("A"), phone("B"), phone("C")], { A: [0, 0], C: [500, 40] })).toEqual({
    A: [0, 0],
    B: [980, 0],
    C: [500, 40],
  });
});

it("lets a page that has grown push down what is below it, and nothing else", () => {
  const places = { A: [0, 0], B: [430, 0], C: [0, 908], D: [430, 908], E: [0, 1816] } as const;
  const pages = ["A", "B", "C", "D", "E"].map(phone);
  // As long as none of them has grown, each lies where somebody has put it.
  expect(placed(pages, places)).toEqual(places);
  const [first, ...others] = pages;
  const grown = [{ ...(first as Sized), high: 1200 }, ...others];
  expect(placed(grown, places)).toEqual({ ...places, C: [0, 1264], E: [0, 2172] });
});

it("keeps sentences and pages apart, but not two sentences", () => {
  const words = (name: string): Sized => ({ name, wide: 600, high: 30, isWords: true });
  const all = [phone("A"), words('"head'), words('"more'), words('"foot')];
  const places = { A: [0, 70], '"head': [0, 0], '"more': [10, 20], '"foot': [0, 960] } as const;
  expect(placed(all, places)).toEqual({ ...places, A: [0, 90], '"foot': [0, 974] });
});
