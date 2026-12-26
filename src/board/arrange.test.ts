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
