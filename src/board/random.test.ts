// Random pages, with hands that draw, carry and cut anywhere. They find what nobody thinks of.
import { expect, it, vi } from "vitest";
import { around, entryAt } from "#bones/address";
import { change } from "#bones/change";
import { isUndrawn } from "#bones/names";
import { entries, equal, type Tree } from "#bones/tree";
import { clear } from "#board/clear";
import { cut } from "#board/cut";
import { drop } from "#board/drop";
import { layFirst } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, pathOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import type { Point, Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { randomTree } from "../../demo/same/random";

vi.setConfig({ testTimeout: 60_000 });

/** How many boxes somebody has drawn. */
const count = (tree: Tree): number => entries(tree).filter(({ box }) => !isUndrawn(box)).length;
/** A random page, and a point somewhere on it. */
function start(seed: number): { laid: Laid; dice: Dice; point: () => Point } {
  const [laid, dice] = [layFirst(randomTree(seed)), new Dice(seed)];
  const high = laid.part.h[0] ?? 0;
  return { laid, dice, point: () => [dice.from(0, 390), dice.from(0, high)] };
}
/** Whether the changes can be done, lead to the page that was shown, and can be taken back. */
function check({ tree }: Laid, { changes, after }: Reading): void {
  const answer = change(tree, changes);
  expect(answer.wrong).toEqual([]);
  expect(equal(answer.tree, after.tree)).toBe(true);
  const back = [...answer.did].reverse().flatMap((one) => one.back);
  expect(equal(change(answer.tree, back).tree, tree)).toBe(true);
}

/** Where everything is that one can see. */
const picture = ({ page, part }: Laid): ReadonlyMap<string, Rect> =>
  new Map(
    page.cells
      .filter(({ at }) => part.isThere[at])
      .map(({ at }) => [pathOf(page, at), rectOf(part, at)]),
  );

it("draws anywhere", () => {
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed);
    for (let k = 0; k < 4; k++) {
      const from = point();
      const to: Point = [from[0] + dice.from(-90, 210), from[1] + dice.from(-90, 210)];
      for (const one of land(laid, { from, to, slack: 10 })) {
        check(laid, one);
        expect(count(one.after.tree)).toBe(count(laid.tree) + 1);
      }
    }
  }
});

it("gives everything back when the new box goes again, and with it a row that nobody drew", () => {
  let rows = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed);
    const from = point();
    const to: Point = [from[0] + dice.from(20, 210), from[1] + dice.from(20, 210)];
    const added = land(laid, { from, to, slack: 10 }).filter(({ how, box, after }) => {
      const row = entryAt(after.tree, around(box));
      return how === "beside" && row !== undefined && !entryAt(laid.tree, row.path);
    });
    for (const { box, after } of added) {
      const without = change(after.tree, [{ do: "remove", box }]).tree;
      const { tree, wrong } = change(without, clear(without, around(box)));
      expect(wrong).toEqual([]);
      expect(count(tree)).toBe(count(laid.tree));
      // Another row that nobody drew can go along with it. Then others have the same places.
      if (entries(laid.tree).every(({ path }) => entryAt(tree, path))) {
        expect(picture(layFirst(tree))).toEqual(picture(laid));
        rows += 1;
      }
    }
  }
  expect(rows).toBeGreaterThan(100);
});

it("carries anything anywhere", () => {
  let carried = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed);
    const { path, box } = dice.pick(entries(laid.tree).slice(1));
    const at = point();
    const rect = { x: at[0] - 40, y: at[1] - 20, wide: 80, high: 40 };
    const got = drop(laid, { box: path, at, rect, slack: 10 });
    expect(got === undefined).toBe(box.over !== undefined);
    if (got) {
      carried += 1;
      check(laid, got);
      expect(count(got.after.tree)).toBe(count(laid.tree));
    }
  }
  expect(carried).toBeGreaterThan(200);
});

it("cuts anything", () => {
  let cuts = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed);
    const [x, y] = point();
    const high = laid.part.h[0] ?? 0;
    const isAcross = dice.next() < 0.5;
    const [from, to]: readonly [Point, Point] = isAcross
      ? [
          [dice.from(0, 90), y],
          [dice.from(300, 390), y + 4],
        ]
      : [
          [x, dice.from(0, high / 5)],
          [x + 4, dice.from((high * 4) / 5, high)],
        ];
    const got = cut(laid, { from, to, slack: 10 });
    if (got) {
      cuts += 1;
      check(laid, got);
    }
  }
  expect(cuts).toBeGreaterThan(100);
});
