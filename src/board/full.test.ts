// Pages that are full already. A robot takes out one of the outer boxes, such as the sidebar or the head,
// and draws it again where it was. Then everything has to be back in its place.
import { expect, it } from "vitest";
import { around } from "#bones/address";
import { change } from "#bones/change";
import type { Box } from "#bones/tree";
import { clear } from "#board/clear";
import { layFirst } from "#board/fixture";
import { land } from "#board/land";
import { cellAt, type Laid, pathOf, rectOf } from "#board/lay";
import { FULL, PAGES, ROOMY } from "#board/pages";
import { end, type Rect, start } from "#board/rect";
import { Dice, type Hand, HANDS, type Miss, pullOver, right, treeOf } from "#board/robot";

// The limits are a bit below what it reaches today.
it.each<[keyof typeof HANDS, number]>([
  ["exact", 99],
  ["mouse", 94],
  ["finger", 86],
])("puts a sidebar or a head into a full page with this hand: %s", (who, limit) => {
  const misses = [...FULL, ...PAGES, ...ROOMY].flatMap((page) => drawMissing(page, HANDS[who]));
  expect(right(misses)).toBeGreaterThan(limit);
});

function drawMissing(page: Box, hand: Hand): readonly Miss[] {
  const goal = layFirst(treeOf(page));
  // The outer ones are in the page itself, or in a row in there that nobody drew.
  const outer = goal.page.cells.filter(
    ({ up, isBare }) => up >= 0 && !isBare && (up === 0 || cellAt(goal.page, up).isBare),
  );
  return outer.flatMap(({ at, end: next }) => {
    const path = pathOf(goal.page, at);
    const without = change(goal.tree, [{ do: "remove", box: path }]).tree;
    const now = layFirst(change(without, clear(without, around(path))).tree);
    // The new one is empty.
    const meant = rectsIn(goal, (one) => one > at && one < next);
    return Array.from({ length: 8 }, (_, k): Miss => {
      const pull = pullOver(rectOf(goal.part, at), hand, new Dice(k * 7919 + at));
      const [best] = land(now, pull, { name: "New" });
      const is = best ? rectsIn(best.after) : [];
      const isRight = is.length === meant.length && is.every((one, j) => isNear(one, meant[j]));
      return isRight ? undefined : `${path}: ${JSON.stringify(best?.changes)}`;
    });
  });
}
/** Where all boxes are that somebody has drawn, in their order. */
const rectsIn = ({ page, part }: Laid, isOut?: (at: number) => boolean): readonly Rect[] =>
  page.cells
    .filter(({ at, isBare }) => at > 0 && !isBare && !isOut?.(at))
    .map(({ at }) => rectOf(part, at));
const isNear = (one: Rect, two: Rect | undefined): boolean =>
  two !== undefined &&
  ([0, 1] as const).every((way) =>
    [start, end].every((edge) => Math.abs(edge(one, way) - edge(two, way)) <= 40),
  );
