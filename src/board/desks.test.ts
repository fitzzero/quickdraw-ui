// A robot draws the usual pages for a desk: each box where it lies in the end, in every order. Whatever
// comes first, the page has to come out as it was meant, and on a bigger screen too.
import { expect, it, vi } from "vitest";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import type { Box } from "#bones/tree";
import { layFirst } from "#board/fixture";
import { land, type Last } from "#board/land";
import { rectOf } from "#board/lay";
import { DESKS } from "#board/pages";
import { between, end, type Rect, start } from "#board/rect";
import { Dice, type Hand, HANDS, type Miss, pullOver, right, treeOf } from "#board/robot";

// It takes a few seconds, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });

it.each(DESKS)("makes the same page in every order: $name", (page) => {
  const goal = writeText(treeOf(page));
  const wrong = ordersOf([...rectsIn(page).keys()]).flatMap((order) => {
    const text = writeText(treeOf(drawIn(page, order, HANDS.exact, new Dice(1))));
    // What was there before the one that takes the rest says that it stands at the end. So it does.
    const isSame = text.replaceAll(/, (?:bottom|right)$/gm, "") === goal;
    return isSame ? [] : [`${order.join()}\n${text}`];
  });
  expect(wrong).toEqual([]);
});

// The limits are a bit below what it reaches today.
it.each<[keyof typeof HANDS, number, number]>([
  ["mouse", 98, 98],
  ["finger", 94, 90],
])("has every edge about where it was meant with this hand: %s", (who, here, onBigger) => {
  const all = DESKS.flatMap((page) => {
    const orders = ordersOf([...rectsIn(page).keys()]);
    // Every page counts the same. The orders take turns: 7 goes through all of them.
    return Array.from({ length: 72 }, (_, k) => {
      const order = orders[(k * 7) % orders.length] ?? [];
      const got = drawIn(page, order, HANDS[who], new Dice(k * 7919 + 5));
      return [missOn(1280, 800, got, page), missOn(1600, 1000, got, page)] as const;
    });
  });
  expect(right(all.map(([miss]) => miss))).toBeGreaterThan(here);
  expect(right(all.map(([, miss]) => miss))).toBeGreaterThan(onBigger);
});

/** Where every box is that somebody draws. A row that nobody drew doesn't count. */
function rectsIn(page: Box): ReadonlyMap<string, Rect> {
  const { page: laid, part } = layFirst(treeOf(page));
  const drawn = laid.cells.filter(({ at, isBare }) => at > 0 && !isBare);
  return new Map(drawn.map(({ at, box }) => [box.name, rectOf(part, at)]));
}
const ordersOf = (names: readonly string[]): readonly (readonly string[])[] =>
  names.length < 2
    ? [names]
    : names.flatMap((first) =>
        ordersOf(names.filter((name) => name !== first)).map((more) => [first, ...more]),
      );
/** Draws all boxes of this page on an empty one, one after the other. */
function drawIn(page: Box, order: readonly string[], hand: Hand, dice: Dice): Box {
  const meant = rectsIn(page);
  const { inside: _inside, row: _row, ...empty } = page;
  let last: Last | undefined;
  let tree = treeOf(empty);
  for (const name of order) {
    const pull = pullOver(meant.get(name) as Rect, hand, dice);
    const [best] = land(layFirst(tree), pull, { name }, last);
    const next = change(tree, best?.changes ?? []);
    expect(next.wrong).toEqual([]);
    tree = next.tree;
    last = best && { drawn: between(pull.from, pull.to), rect: best.rect };
  }
  return tree.boxes[0] ?? empty;
}
/** Whatever has an edge more than 40 pixels away from where it was meant, on a screen of this size. */
function missOn(wide: number, high: number, got: Box, page: Box): Miss {
  const [is, meant] = [got, page].map((one) => rectsIn({ ...one, wide, high })) as [
    ReturnType<typeof rectsIn>,
    ReturnType<typeof rectsIn>,
  ];
  const far = [...meant].filter(([name, rect]) => isFar(is.get(name), rect));
  return far.length === 0 ? undefined : far.map(([name]) => name).join();
}
const isFar = (is: Rect | undefined, meant: Rect): boolean =>
  !is ||
  ([0, 1] as const).some((way) =>
    [start, end].some((edge) => Math.abs(edge(is, way) - edge(meant, way)) > 40),
  );
