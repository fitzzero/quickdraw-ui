// A robot takes any box of a page and lets go of it in any gap of any other box. The limits are a bit below
// what it reaches today.
import { expect, it, vi } from "vitest";
import { isIn } from "#bones/address";
import { change } from "#bones/change";
import type { Box } from "#bones/tree";
import { drop } from "#board/drop";
import { layFirst, pageOf } from "#board/fixture";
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
  ["exact", 97, 99],
  ["mouse", 92, 98],
  ["finger", 78, 91],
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

// The cards of a list, some with something in them. Those of a row stand beside each other.
const card = (k: number, facts: string): string => `    Card ${k}: ${facts}
      Photo ${k}: 40 x 40
      Column ${k + 20}: rest
        Name ${k}: 20 high
        When ${k}: 20 high
`;
const NUMBERS = [1, 2, 3, 4, 5];
const phone = (kind: string, cards: readonly string[]): string =>
  `Page: screen, 390 x 844\n  Head: 60 high\n  List: ${kind}\n${cards.join("")}`;
const LISTS = {
  low: phone(
    "rest",
    NUMBERS.map((k) => card(k, "row, 72 high")),
  ),
  high: phone(
    "rest",
    NUMBERS.map((k) => card(k, "row, 130 high")),
  ),
  plain: phone(
    "rest",
    NUMBERS.map((k) => `    Card ${k}: 72 high\n`),
  ),
  row: phone(
    "row, 300 high",
    NUMBERS.map((k) => card(k, "240 wide")),
  ).replace("390 x", "1400 x"),
};
it.each<[keyof typeof LISTS, number, number]>([
  ["low", 92, 88],
  ["high", 92, 90],
  ["plain", 92, 88],
  ["row", 66, 97],
])("puts the cards of a list into another order: %s", (name, byName, byAny) => {
  const laid = pageOf(LISTS[name]);
  for (const who of ["mouse", "finger"] as const) {
    const dice = new Dice(3);
    const held = (isByName: boolean): number =>
      right(Array.from({ length: 400 }, () => reorderOne(laid, HANDS[who], dice, isByName)));
    expect(held(true), `${who}, by its name`).toBeGreaterThan(byName);
    expect(held(false), `${who}, anywhere`).toBeGreaterThan(byAny);
  }
});
/** Takes a card to between two others. By its name the hand goes there, and otherwise the card's middle. */
function reorderOne(laid: Laid, hand: Hand, dice: Dice, isByName: boolean): Miss {
  const { page, tree } = laid;
  const list = numberOf(page, "Page.List");
  const { along } = cellAt(page, list);
  const kids = kidsOf(laid, list);
  const { path: box, rect: own } = dice.pick(kids);
  const others = kids.filter(({ path }) => path !== box);
  const next = dice.below(others.length + 1);
  const [before, after] = [others[next - 1], others[next]];
  const place = before ? { after: before.path } : { before: (after as Kid).path };
  const meant = change(tree, [{ do: "move", box, into: "Page.List", place }]).tree;
  const ends = [before && end(before.rect, along) + 5, after && start(after.rect, along) - 5];
  const seen = ends.flatMap((edge) => edge ?? []);
  const line = seen.reduce((sum, edge) => sum + edge, 0) / seen.length;
  // A name stands on the upper edge of its box, at the left. Without anything in the box, in its middle.
  const isFull = cellAt(page, numberOf(page, box)).holds;
  const name: Point = isFull ? [30, 0] : [own.wide / 2, own.high / 2];
  const grip: Point = isByName
    ? name
    : [own.wide * dice.from(0.15, 0.85), own.high * dice.from(0.2, 0.8)];
  const goesBy = isByName ? grip[along] : size(own, along) / 2;
  // Beside its way a hand goes a bit up and down, but not off the edge that it holds.
  const across = isByName ? dice.from(-6, 14) : dice.from(-20, 20);
  const corner: Point =
    along === 1 ? [own.x + across, line - goesBy] : [line - goesBy, own.y + across];
  const at: Point = [corner[0] + grip[0] + dice.miss(hand), corner[1] + grip[1] + dice.miss(hand)];
  const rect = { ...own, x: at[0] - grip[0], y: at[1] - grip[1] };
  const got = drop(laid, { box, at, rect, slack: hand.slack });
  const isRight = got && shapeOf(got.after.tree.boxes[0] as Box) === shapeOf(meant.boxes[0] as Box);
  return isRight ? undefined : `${box} to ${JSON.stringify(place)}: ${got?.box}`;
}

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
