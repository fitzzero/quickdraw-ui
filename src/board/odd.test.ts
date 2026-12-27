// Whatever is on a shared board comes from somebody else: from another version, from an agent, from an old
// drawing. So a page of it can look odd, but nobody's board may fail because of that.
import { expect, it, vi } from "vitest";
import { entries, type Tree } from "#bones/tree";
import { cut } from "#board/cut";
import { drop } from "#board/drop";
import { MEANS } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, layPage } from "#board/lay";
import type { Point } from "#board/rect";
import { gripsOf } from "#board/resize";
import { oddTree } from "#board/drawings";
import { Dice } from "#board/robot";

/** Everything that a hand can do on a page. */
function useIt(laid: Laid, tree: Tree, dice: Dice): void {
  const slack = 10;
  const [x, y] = [dice.from(0, 390), dice.from(0, 844)];
  const to: Point = [x + dice.from(5, 200), y + dice.from(5, 200)];
  land(laid, { from: [x, y], to, slack });
  cut(laid, { from: [0, y], to: [390, y], slack });
  const { path } = dice.pick(entries(tree));
  if (path.includes(".")) {
    drop(laid, { box: path, at: [x, y], rect: { x, y, wide: 40, high: 40 }, slack });
  }
  if (path.startsWith(`${laid.page.screen}.`)) {
    gripsOf(laid, path);
  }
}

// It takes a second for each, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });
const MANY = 100;

it.each([1, 101, 201, 301])(
  "lays out whatever is in a tree, and lets a hand work on it: %i",
  (first) => {
    let pages = 0;
    for (let seed = first; seed < first + MANY; seed++) {
      const dice = new Dice(seed);
      const tree = oddTree(dice);
      // An older board can still have a page that is there only sometimes, and a part that says so.
      const older = { ...tree, boxes: tree.boxes.map((box) => ({ ...box, onlyIn: "empty" })) };
      for (const { name } of tree.boxes) {
        const over = entries(tree).find(({ box }) => box.over !== undefined)?.path;
        const means = { ...MEANS, over: dice.next() < 0.5 ? over : undefined };
        const [laid, same] = [layPage(tree, name, means), layPage(older, name, means)];
        expect([laid.part.isThere[0], same.part.isThere[0]]).toEqual([true, true]);
        useIt(laid, tree, dice);
        useIt(same, older, dice);
        pages += 1;
      }
    }
    expect(pages).toBe(MANY * 3);
  },
);
