// Which of many rectangles lie over each other.
import { expect, it } from "vitest";
import { type Overlap, overlapsIn } from "#board/overlaps";
import { common, type Rect } from "#board/rect";
import { Dice } from "#board/robot";

const inOrder = (all: readonly Overlap[]): readonly Overlap[] =>
  [...all].sort((one, two) => one[0] - two[0] || one[1] - two[1]);

it("finds the same ones as somebody who compares each with all others, wherever they are", () => {
  const dice = new Dice(77);
  let [count, few] = [0, 0];
  for (let k = 0; k < 300; k++) {
    // In a row, below each other, or all over the place. Some are as large as all of that.
    const [across, down] = dice.pick([
      [2000, 60],
      [60, 2000],
      [700, 700],
    ] as const);
    const all = Array.from({ length: dice.below(40) }, (): Rect => {
      const by = dice.pick([1, 1, 1, 9]);
      return {
        ...{ x: dice.from(-across, across), y: dice.from(-down, down) },
        ...{ wide: dice.from(0, 90) * by, high: dice.from(0, 90) * by },
      };
    });
    const first = dice.below(all.length + 1);
    const each = all.flatMap((one, a) =>
      all.flatMap((two, b): readonly Overlap[] => {
        const area = Math.round(common(one, two));
        return a < b && a < first && area > 0 ? [[a, b, area]] : [];
      }),
    );
    expect(inOrder(overlapsIn(all, first, Infinity)), `${k}`).toEqual(each);
    count += each.length;
    few += Number(first < all.length);
  }
  expect(Math.min(count, few * 10)).toBeGreaterThan(1000);
});

it("only looks at those that are near, however many there are and wherever they lie", () => {
  let looks = 0;
  const counted = (x: number, y: number): Rect => ({
    get x() {
      looks++;
      return x;
    },
    ...{ y, wide: 200, high: 100 },
  });
  const count = 6000;
  for (const [name, placeOf] of Object.entries({
    "in a row": (k: number) => counted(k * 210, 0),
    "below each other": (k: number) => counted(0, k * 110),
    "all over the place": (k: number) => counted((k % 77) * 210, Math.floor(k / 77) * 110),
    "at the same place": () => counted(0, 0),
  })) {
    looks = 0;
    const all = Array.from({ length: count }, (_, k) => placeOf(k));
    const found = overlapsIn(all, count / 2, 20_000);
    // It stops soon after so many.
    expect(found.length, name).toBeLessThan(20_000 + count);
    expect(looks / count, name).toBeLessThan(count / 8);
  }
});
