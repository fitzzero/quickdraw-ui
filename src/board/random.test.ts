// Random pages, with hands that draw, carry and cut anywhere. They find what nobody thinks of.
import { expect, it, vi } from "vitest";
import { around, entryAt } from "#bones/address";
import { change } from "#bones/change";
import { isUndrawn } from "#bones/names";
import { entries, equal, type Tree } from "#bones/tree";
import { wrongMake } from "#board/check";
import { clear } from "#board/clear";
import { cut } from "#board/cut";
import { drop } from "#board/drop";
import { layFirst } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, pathOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import { type Point, size, type Way } from "#board/rect";
import { Dice, tidyPage, treeOf } from "#board/robot";
import { randomTable, randomTree } from "../../demo/same/random";

vi.setConfig({ testTimeout: 60_000 });

/** How many boxes somebody has drawn. */
const count = (tree: Tree): number => entries(tree).filter(({ box }) => !isUndrawn(box)).length;
/** A random page, and a point somewhere on it. */
function start(
  seed: number,
  make: (seed: number) => Tree = randomTree,
): { laid: Laid; dice: Dice; point: () => Point } {
  const [laid, dice] = [layFirst(make(seed)), new Dice(seed)];
  const high = laid.part.h[0] ?? 0;
  return { laid, dice, point: () => [dice.from(0, 390), dice.from(0, high)] };
}
/** Any boxes, and tables with any boxes in them. */
const PAGES = [
  ["on any page", randomTree],
  ["on a page with a table", randomTable],
] as const;
/** Whether the changes can be sent and done, lead to the page that was shown, and can be taken back. */
function check({ tree }: Laid, { changes, after }: Reading): void {
  expect(wrongMake(changes)).toBeUndefined();
  const answer = change(tree, changes);
  expect(answer.wrong).toEqual([]);
  expect(equal(answer.tree, after.tree)).toBe(true);
  const back = [...answer.did].reverse().flatMap((one) => one.back);
  expect(equal(change(answer.tree, back).tree, tree)).toBe(true);
}

/** Where everything is that one can see. A row that nobody drew shows nothing itself. */
const picture = ({ page, part }: Laid): string =>
  page.cells
    .filter(({ at, isBare }) => part.isThere[at] && !isBare)
    .map(({ at }) => `${pathOf(page, at)} ${JSON.stringify(rectOf(part, at))}`)
    .join("\n");

it.each(PAGES)("draws anywhere %s", (_, make) => {
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed, make);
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

it("leaves every box as big as somebody made it", () => {
  const changed: string[] = [];
  for (let seed = 1; seed <= 1500; seed++) {
    const laid = layFirst(treeOf(tidyPage(seed)));
    const dice = new Dice(seed + 9000);
    const { wide, high } = rectOf(laid.part, 0);
    const from: Point = [dice.from(0, wide * 0.8), dice.from(0, high * 0.9)];
    const to: Point = [from[0] + dice.from(30, wide * 0.6), from[1] + dice.from(24, 240)];
    const [best] = land(laid, { from, to, slack: 10 });
    // Where nothing fits, something has to give.
    const isFit = best && best.cost < 150;
    changed.push(...(isFit ? resized(laid, best.after) : []).map((one) => `${seed}: ${one}`));
  }
  expect(changed).toEqual([]);
});
/** The boxes with a size of their own that has changed, although they don't take the rest. */
function resized(before: Laid, after: Laid): readonly string[] {
  return before.page.cells.slice(1).flatMap(({ at, box, size: own }) => {
    const next = after.page.cells.find((one) => one.box.name === box.name);
    if (!next || (next.box.rest && !box.rest)) {
      return [];
    }
    const [was, is, home] = [
      rectOf(before.part, at),
      rectOf(after.part, next.at),
      rectOf(after.part, next.up),
    ];
    const isOther = (way: Way): boolean =>
      own[way] >= 0 && Math.abs(size(is, way) - size(was, way)) > 40;
    // No box is wider than the one around it.
    const isSqueezed = is.wide < was.wide && is.wide + 30 > home.wide;
    return [
      ...(isOther(0) && !isSqueezed ? [`${box.name} wide ${was.wide} -> ${is.wide}`] : []),
      ...(isOther(1) ? [`${box.name} high ${was.high} -> ${is.high}`] : []),
    ];
  });
}

it("gives everything back when the new box goes again, and with it a row that nobody drew", () => {
  let [rows, same] = [0, 0];
  for (let seed = 1; seed <= 1000; seed++) {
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
        rows += 1;
        same += picture(layFirst(tree)) === picture(laid) ? 1 : 0;
      }
    }
  }
  expect(rows).toBeGreaterThan(100);
  // Whoever has taken the rest of the row keeps it. So that one is bigger afterwards, but that's rare.
  expect(same / rows).toBeGreaterThan(0.95);
});

it.each(PAGES)("carries anything anywhere %s", (_, make) => {
  let carried = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed, make);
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

it.each(PAGES)("cuts anything %s", (_, make) => {
  let cuts = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const { laid, dice, point } = start(seed, make);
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
