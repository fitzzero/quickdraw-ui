// The dots of the board: where they stand, and which of them are brighter near a hand.
import { expect, it } from "vitest";
import type { Pane, View } from "#board/view";
import { Dice } from "#board/robot";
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
/** The dots of a list, where they are in the window. */
function dotsOf({ floats, words, count }: Shapes, place: { x: number; y: number; by: number }) {
  return Array.from({ length: count }, (_, k): Dot => {
    const [x = 0, y = 0, wide = 0] = floats.subarray(k * SHAPE, k * SHAPE + 3);
    const [left, top] = [place.x + (x + wide / 2) * place.by, place.y + (y + wide / 2) * place.by];
    return { x: left, y: top, size: wide * place.by, color: words[k * SHAPE + 7] ?? 0 };
  });
}
const isIn = ({ x, y }: Dot): boolean => x >= 0 && y >= 0 && x <= PANE.wide && y <= PANE.high;
function anyView(dice: Dice): View {
  return { x: dice.from(-900, 900), y: dice.from(-900, 900), zoom: 2 ** dice.from(-3, 2) };
}

it("puts one at every 24 pixels of the board, or at every second, fourth or eighth of those", () => {
  const [dots, dice] = [new Dots(), new Dice(3)];
  for (let k = 0; k < 60; k++) {
    const view = anyView(dice);
    const { all, ...place } = dots.layOut(view, PANE, TINT);
    expect(all.length).toBe(1);
    const seen = all.flatMap((shapes) => dotsOf(shapes, place)).filter(isIn);
    const [first = 0, second = 0] = seen.map(({ x }) => x / view.zoom);
    const step = 24 * 2 ** Math.round(Math.log2((second - first) / 24));
    // Neither too close to each other, nor too few.
    expect(step * view.zoom).toBeGreaterThanOrEqual(16);
    expect(step * view.zoom).toBeLessThan(32.01);
    for (const { x, y, size, color } of seen.slice(0, 40)) {
      const [left, top] = [
        (x - PANE.wide / 2) / view.zoom + view.x,
        (y - PANE.high / 2) / view.zoom + view.y,
      ].map((at) => Math.abs(at / step - Math.round(at / step)) * step * view.zoom);
      expect(Math.max(left ?? 9, top ?? 9)).toBeLessThan(0.05);
      expect(size).toBeGreaterThan(1.1);
      expect(size).toBeLessThan(1.35);
      expect(color).toBe(TINT.dots);
    }
    const [across, down] = [PANE.wide, PANE.high].map((size) => size / (step * view.zoom));
    expect(seen.length).toBeGreaterThan(((across ?? 0) - 1) * ((down ?? 0) - 1));
  }
});

it("makes those near a hand brighter, the closer the more", () => {
  const [dots, dice] = [new Dots(), new Dice(4)];
  for (let k = 0; k < 30; k++) {
    const view = anyView(dice);
    const hand = [dice.from(0, PANE.wide), dice.from(0, PANE.high)] as const;
    dots.glow.step(hand, Number.POSITIVE_INFINITY);
    const { all, ...place } = dots.layOut(view, PANE, TINT);
    const [plain = [], bright = []] = all.map((shapes) => dotsOf(shapes, place));
    const farOf = ({ x, y }: Dot): number => Math.hypot(x - hand[0], y - hand[1]);
    const lit = bright.map((one) => [farOf(one), one.color & 255] as const);
    lit.sort(([one], [other]) => one - other);
    expect(lit.at(-1)?.[0]).toBeLessThanOrEqual(160.01);
    expect(lit.map(([, share]) => share)).toEqual(
      lit.map(([, share]) => share).sort((one, other) => other - one),
    );
    // Each lies on another one, and all others that are so near have one.
    const near = plain.filter((one) => farOf(one) < 161);
    const under = near.filter((one) => isIn(one) && farOf(one) < 159.9);
    const over = bright.filter(isIn);
    for (const { x, y, color } of over) {
      expect(near.some((one) => Math.hypot(one.x - x, one.y - y) < 0.01)).toBe(true);
      expect(color >>> 8).toBe(TINT.hand >>> 8);
    }
    expect(over.length).toBeGreaterThanOrEqual(under.length);
    expect(under.length).toBeGreaterThan(10);
    dots.glow.step(undefined, Number.POSITIVE_INFINITY);
    expect(dots.layOut(view, PANE, TINT).all.length).toBe(1);
  }
});
