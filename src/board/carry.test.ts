// A robot takes any box of a page and lets go of it in any gap of any other box. The limits are a bit below
// what it reaches today.
import { expect, it, vi } from "vitest";
import { isIn } from "#bones/address";
import { change } from "#bones/change";
import type { Box } from "#bones/tree";
import { drop } from "#board/drop";
import { layFirst } from "#board/fixture";
import { canHold } from "#board/home";
import { cellAt, type Kid, kidsOf, type Laid, numberOf, pathOf, rectOf } from "#board/lay";
import { PAGES, ROOMY } from "#board/pages";
import { center, end, other, type Point, size, start } from "#board/rect";
import {
  Dice,
  type Hand,
  HANDS,
  type Miss,
  right,
  shapeOf,
  treeOf,
  withUndrawn,
} from "#board/robot";

vi.setConfig({ testTimeout: 60_000 });

it.each<[keyof typeof HANDS, number, number]>([
  ["exact", 99, 99],
  ["mouse", 94, 98],
  ["finger", 79, 90],
])("carries boxes from anywhere to anywhere: %s", (who, onPages, onRoomy) => {
  expect(right(carryAround(PAGES, HANDS[who]))).toBeGreaterThan(onPages);
  expect(right(carryAround(ROOMY, HANDS[who]))).toBeGreaterThan(onRoomy);
});

it.each<[keyof typeof HANDS, number, number]>([
  ["exact", 90, 96],
  ["mouse", 85, 94],
  ["finger", 70, 88],
])("carries boxes among rows and columns that nobody drew: %s", (who, onPages, onRoomy) => {
  expect(right(carryAround(withUndrawn(PAGES), HANDS[who]))).toBeGreaterThan(onPages);
  expect(right(carryAround(withUndrawn(ROOMY), HANDS[who]))).toBeGreaterThan(onRoomy);
});

function carryAround(pages: readonly Box[], hand: Hand): readonly Miss[] {
  const dice = new Dice(77);
  return pages.flatMap((page) => {
    const laid = layFirst(treeOf(page));
    return Array.from({ length: 60 }, () => carryOne(laid, hand, dice)).flat();
  });
}
function carryOne(laid: Laid, hand: Hand, dice: Dice): readonly Miss[] {
  const { page, part, tree } = laid;
  const box = pathOf(page, dice.pick(page.cells.slice(1)).at);
  const homes = page.cells.filter(
    (cell) => cell.holds && canHold(cell) && !isIn(pathOf(page, cell.at), box),
  );
  const home = dice.pick(homes).at;
  const kids = kidsOf(laid, home).filter(({ path }) => path !== box);
  const next = dice.below(kids.length + 1);
  const [before, after] = [kids[next - 1], kids[next]];
  const place = before ? { after: before.path } : after ? { before: after.path } : "last";
  const meant = change(tree, [{ do: "move", box, into: pathOf(page, home), place }]);
  // Two boxes with one name can't stand beside each other.
  if (meant.wrong.length > 0) {
    return [];
  }
  const at = aimAt(laid, home, [before, after], hand, dice);
  const { wide, high } = rectOf(part, numberOf(page, box));
  const rect = { x: at[0] - wide / 2, y: at[1] - high / 2, wide, high };
  const got = drop(laid, { box, at, rect, slack: hand.slack });
  const isRight =
    got && shapeOf(got.after.tree.boxes[0] as Box) === shapeOf(meant.tree.boxes[0] as Box);
  return [isRight ? undefined : `${box} at ${at.join()}: ${JSON.stringify(got?.changes)}`];
}

/** The middle of the gap, or a bit beside the only neighbor. Across, anywhere but near the edges. */
function aimAt(
  { page, part }: Laid,
  home: number,
  neighbors: readonly [Kid | undefined, Kid | undefined],
  hand: Hand,
  dice: Dice,
): Point {
  const { along, look } = cellAt(page, home);
  const [own, way] = [rectOf(part, home), other(along)];
  const pad = along === 0 ? look.padY : look.padX;
  const across = start(own, way) + pad + (size(own, way) - pad * 2) * dice.from(0.3, 0.7);
  const [last, first] = [
    neighbors[0] && end(neighbors[0].rect, along),
    neighbors[1] && start(neighbors[1].rect, along),
  ];
  const gap = gapFrom(last, first, start(own, along), end(own, along)) ?? center(own, along);
  const [x, y] = along === 0 ? [gap, across] : [across, gap];
  return [x + dice.miss(hand), y + dice.miss(hand)];
}
function gapFrom(
  last: number | undefined,
  first: number | undefined,
  top: number,
  bottom: number,
): number | undefined {
  if (last === undefined) {
    return first && Math.max(first - 6, (first + top) / 2);
  }
  return first === undefined ? Math.min(last + 10, (last + bottom) / 2) : (last + first) / 2;
}
