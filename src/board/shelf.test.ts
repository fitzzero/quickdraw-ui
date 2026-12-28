import { describe, expect, it } from "vitest";
import { common, type Rect, spanOf } from "#board/rect";
import { Dice } from "#board/robot";
import { roomFor, shelfFor, type Size } from "#board/shelf";

const at = (size: Size, x = 0, y = 1000): Rect => ({ x, y, ...size });
const many = (size: Size, count: number): readonly Size[] =>
  Array.from({ length: count }, () => size);
const [SIDEBAR, BAR, CARD] = [
  { wide: 280, high: 776 },
  { wide: 942, high: 64 },
  { wide: 300, high: 100 },
];
/** How many begin at each height. */
const linesOf = (rects: readonly Rect[]): readonly number[] => {
  const tops = [...new Set(rects.map(({ y }) => y))];
  return tops.map((top) => rects.filter(({ y }) => y === top).length);
};
describe("the looks of a part", () => {
  it("stand beside a high one in two lines, half as large, and are as high as that", () => {
    const { scale = 0, rects = [] } = shelfFor(at(SIDEBAR), many(SIDEBAR, 9), []) ?? {};
    expect(scale).toBeCloseTo(0.47, 2);
    expect(linesOf(rects)).toEqual([5, 4]);
    const all = spanOf([at(SIDEBAR), ...rects]);
    expect(all.high).toBeCloseTo(776, 5);
    // All nine of them, and the part itself: less than a page for a desk.
    expect(all.wide).toBeLessThan(1050);
    expect(roomFor(SIDEBAR, many(SIDEBAR, 9))).toEqual({ wide: all.wide, high: all.high });
  });
  it("stand below a flat one, and are as large as that", () => {
    const { scale, rects = [] } = shelfFor(at(BAR), many(BAR, 2), []) ?? {};
    expect(scale).toBe(1);
    expect(linesOf(rects)).toEqual([1, 1]);
    expect(spanOf([at(BAR), ...rects])).toMatchObject({ x: 0, wide: 942, high: 280 });
  });
  it("are as large as a small one, each as high as what it says", () => {
    const looks = [CARD, { wide: 300, high: 180 }, ...many(CARD, 4)];
    const { scale, rects = [] } = shelfFor(at(CARD), looks, []) ?? {};
    expect(scale).toBe(1);
    // A line gets no wider than a page for a desk.
    expect(linesOf(rects)).toEqual([4, 2]);
    expect(rects[1]?.high).toBe(180);
    expect(rects[4]?.y).toBeGreaterThan(1000 + 180);
  });
  it("go below when something is in the way beside it, and nowhere when that isn't free either", () => {
    const [part, looks] = [at(SIDEBAR), many(SIDEBAR, 4)];
    const page = at({ wide: 390, high: 844 }, 500);
    const { rects = [] } = shelfFor(part, looks, [page]) ?? {};
    expect(linesOf(rects)).toEqual([2, 2]);
    expect(rects[0]?.y).toBeGreaterThan(1776);
    expect(spanOf(rects).wide).toBeCloseTo(280, 5);
    expect(shelfFor(part, looks, [page, at(CARD, 0, 1900)])).toBeUndefined();
  });
  it("stay as large beside a flat one, when there is no room below it", () => {
    const next = at(BAR, 0, 1150);
    const { scale, rects = [] } = shelfFor(at(BAR), many(BAR, 2), [next]) ?? {};
    expect(scale).toBe(1);
    expect(rects.map(({ x }) => x)).toEqual([976, 976]);
  });
  it("never lie on anything, on 500 boards", () => {
    let count = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const dice = new Dice(seed);
      const size = (): Size => ({ wide: dice.from(20, 1300), high: dice.from(20, 900) });
      const part = { ...at(size()), x: dice.from(-900, 900) };
      const looks = Array.from({ length: Math.round(dice.from(2, 12)) }, () => ({
        ...{ wide: part.wide, high: dice.from(20, 900) },
      }));
      const others = Array.from({ length: 4 }, () => ({
        ...{ ...size(), x: dice.from(-3000, 3000), y: dice.from(-2000, 4000) },
      })).filter((one) => common(one, part) === 0);
      const { rects } = shelfFor(part, looks, others) ?? {};
      for (const [k, rect] of (rects ?? []).entries()) {
        const before = [part, ...others, ...(rects ?? []).slice(0, k)];
        expect(
          before.filter((one) => common(one, rect) > 0.01),
          `${seed}`,
        ).toEqual([]);
      }
      count += rects ? 1 : 0;
    }
    expect(count).toBeGreaterThan(200);
  });
});
