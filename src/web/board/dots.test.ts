// The dots of the board: where they stand, and which of them are brighter near a hand.
import { expect, it } from "vitest";
import type { Pane, View } from "#board/view";
import { Dice } from "#board/robot";
import { dotsApart } from "#board/snap";
import { SHAPE, type Shapes } from "#engine/shape";
import { bones } from "#skin/bones";
import { inLight } from "#skin/skin";
import { Dots } from "#web/board/dots";
import { tintOf } from "#web/board/tint";

const TINT = tintOf(inLight(bones), false);
const PANE: Pane = { wide: 900, high: 600, top: 0, bottom: 0, side: 0 };

interface Dot {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly color: number;
}
/** All dots of a list, where they are in the window. The painter finds them in the same way. */
function dotsOf({ floats, words, count }: Shapes, from: { x: number; y: number }): readonly Dot[] {
  return Array.from({ length: count }, (_, k) => k * SHAPE).flatMap((at) => {
    const [x = 0, y = 0, wide = 0, high = 0, step = 1, , size = 0] = floats.subarray(at, at + 7);
    const within = (start: number, long: number): readonly number[] => {
      const [first, last] = [Math.ceil(start / step), Math.floor((start + long) / step)];
      return Array.from({ length: last - first + 1 }, (_one, k) => (first + k) * step);
    };
    return within(y, high).flatMap((down) =>
      within(x, wide).map((across) => ({
        ...{ x: from.x + across, y: from.y + down, size, color: words[at + 7] ?? 0 },
      })),
    );
  });
}
const isIn = ({ x, y }: Dot): boolean => x >= 0 && y >= 0 && x <= PANE.wide && y <= PANE.high;
function anyView(dice: Dice): View {
  return { x: dice.from(-900, 900), y: dice.from(-900, 900), zoom: 2 ** dice.from(-3, 2) };
}

it("puts one at every 24 pixels of the board, or at every second, fourth or eighth of those", () => {
  const [dots, dice] = [new Dots(), new Dice(3)];
  for (let k = 0; k < 100; k++) {
    const view = anyView(dice);
    const { all, ...from } = dots.layOut(view, PANE, TINT);
    expect(all.length).toBe(1);
    const seen = all.flatMap((shapes) => dotsOf(shapes, from)).filter(isIn);
    const [first = 0, second = 0] = seen.map(({ x }) => x / view.zoom);
    const step = 24 * 2 ** Math.round(Math.log2((second - first) / 24));
    // A page that somebody pulls clicks into the ones that one sees.
    expect(step).toBe(dotsApart(view.zoom));
    // Neither too close to each other, nor too few.
    expect(step * view.zoom).toBeGreaterThanOrEqual(16);
    expect(step * view.zoom).toBeLessThan(32.01);
    for (const { x, y, size, color } of seen) {
      const [left = 9, top = 9] = [
        (x - PANE.wide / 2) / view.zoom + view.x,
        (y - PANE.high / 2) / view.zoom + view.y,
      ].map((at) => Math.abs(at / step - Math.round(at / step)) * step * view.zoom);
      expect(Math.max(left, top)).toBeLessThan(0.01);
      expect([size, color]).toEqual([Math.fround(1.2), TINT.dots]);
    }
    // All of the window is full of them, and none is there twice.
    const [across = 0, down = 0] = [PANE.wide, PANE.high].map((size) => size / (step * view.zoom));
    expect(seen.length).toBeGreaterThan((across - 1) * (down - 1));
    expect(new Set(seen.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`)).size).toBe(
      seen.length,
    );
  }
}, 30_000);

it("only makes them anew when they stand closer or further apart, and the light goes over them", () => {
  const dots = new Dots();
  const lay = (view: View): readonly Shapes[] => dots.layOut(view, PANE, TINT).all;
  const [plain] = lay({ x: 0, y: 0, zoom: 1 });
  const { turn = 0, count = 0 } = plain ?? {};
  // A shape for each row, and not for each dot.
  expect(count).toBeLessThan(PANE.high / 24 + 3);
  lay({ x: 50, y: -7, zoom: 1 });
  // With a light, there is one shape more.
  dots.glow.step([300, 200], Number.POSITIVE_INFINITY);
  const [, light] = lay({ x: 50, y: -7, zoom: 1 });
  expect(light?.count).toBe(1);
  expect((light?.words[7] ?? 0) >>> 8).toBe(TINT.hand >>> 8);
  dots.glow.step(undefined, Number.POSITIVE_INFINITY);
  expect(lay({ x: 50, y: -7, zoom: 1 })).toEqual([plain]);
  expect(plain?.turn).toBe(turn);
  lay({ x: 0, y: 0, zoom: 1.1 });
  expect(plain?.turn).toBe(turn + 1);
});

it("has none on paper, and no light there either", () => {
  const dots = new Dots();
  dots.glow.step([300, 200], Number.POSITIVE_INFINITY);
  expect(dots.layOut({ x: 0, y: 0, zoom: 1 }, PANE, { ...TINT, dots: 0 }).all).toEqual([]);
});
