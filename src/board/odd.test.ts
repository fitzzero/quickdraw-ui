// Whatever is on a shared board comes from somebody else: from another version, from an agent, from an old
// drawing. So a page of it can look odd, but nobody's board may fail because of that.
import { expect, it, vi } from "vitest";
import { resolve } from "#bones/resolve";
import { type Box, entries, type Facts, KINDS, PLACES, SIDES, type Tree } from "#bones/tree";
import { cut } from "#board/cut";
import { drop } from "#board/drop";
import { MEANS } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, layPage } from "#board/lay";
import type { Point } from "#board/rect";
import { gripsOf } from "#board/resize";
import { Dice } from "#board/robot";

const TOPS = ["Page", "Home", "Part"];
const NAMES = [...TOPS, "Box", "Head", "Row", "Column", "Hint", "List"];
const OTHERS = [...TOPS, "Page.Box", "Box", "Page.Row.Box", "Home.List", "Nobody"];

/** A box with any facts at all, whether they go together or not. */
function oddBox(dice: Dice, name: string, deep: number): Box {
  const other = (): string => dice.pick(OTHERS);
  const some: readonly (readonly [often: number, facts: () => Facts])[] = [
    [0.35, () => ({ kind: dice.pick(KINDS) })],
    [0.25, () => ({ words: dice.pick(["Hello", "", "A long line of words", "x"]) })],
    [0.3, () => ({ row: true })],
    [0.3, () => ({ wide: dice.pick([1, 40, 390, 5000]) })],
    [0.3, () => ({ high: dice.pick([1, 40, 844, 5000]) })],
    [0.1, () => ({ many: true })],
    [0.25, () => ({ rest: true })],
    [0.15, () => ({ scrolls: true })],
    [0.2, () => ({ at: dice.pick(PLACES) })],
    [0.1, () => ({ over: other() })],
    [0.12, () => ({ same: other() })],
    [0.08, () => ({ near: [{ side: dice.pick(SIDES), to: other() }] })],
    [0.25, () => ({ onlyIn: dice.pick(["empty", "full"]) })],
  ];
  const facts = some.flatMap(([often, one]) => (dice.next() < often ? [one()] : []));
  const names = dice.shuffle(NAMES).slice(0, deep === 0 ? 0 : dice.below(4));
  const inside = names.map((one) => oddBox(dice, one, deep - 1));
  return Object.assign({ name }, ...facts, inside.length > 0 && { inside }) as Box;
}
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
      const raw = { boxes: TOPS.map((name) => oddBox(dice, name, 3)), arrows: [] };
      const { tree } = resolve(raw);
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
    expect(pages).toBe(MANY * TOPS.length);
  },
);
