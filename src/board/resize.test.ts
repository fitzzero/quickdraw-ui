import { expect, it } from "vitest";
import { writeText } from "#bones/text";
import { sizesFor } from "#board/as-large";
import { copiesOn, offsetOf } from "#board/copies";
import { layFirst, pageOf } from "#board/fixture";
import { homeAt } from "#board/home";
import { type Laid, numberOf, pathOf, rectOf } from "#board/lay";
import { PAGES, ROOMY } from "#board/pages";
import { end, size, start, stretch } from "#board/rect";
import { gripsOf, resize } from "#board/resize";
import { treeOf, withUndrawn } from "#board/robot";
import { whyIn } from "#board/why";
import type { Way } from "#bones/place";
import type { Cell } from "#engine/page";

const PAGE = `Page: screen, 390 x 844
  Head: 60 high
  Row: row, 200 high
    Side: 100 wide
    Main: 120 wide
  Foot: 200 x 80, right
`;
/** The line of a box after somebody has pulled it so wide and so high. */
function pulled(laid: Laid, box: string, by: { wide?: number; high?: number }): string {
  const rect = { ...rectOf(laid.part, numberOf(laid.page, box)), ...by };
  const ways = [...(by.wide === undefined ? [] : [0 as const]), ...(by.high ? [1 as const] : [])];
  const after = resize(laid, box, { rect, ways, slack: 10 })?.after;
  const name = box.slice(box.lastIndexOf(".") + 1);
  const lines = after ? writeText(after.tree).split("\n") : [];
  return lines.find((line) => line.trim().startsWith(name))?.trim() ?? "";
}

it("gives a box the size that somebody pulls it to, in steps", () => {
  const page = pageOf(PAGE);
  expect(pulled(page, "Page.Head", { high: 91 })).toBe("Head: 92 high");
  expect(pulled(page, "Page.Head", { wide: 200 })).toBe("Head: 200 x 60");
  expect(pulled(page, "Page.Row.Main", { wide: 171, high: 89 })).toBe("Main: 172 x 88");
  expect(pulled(page, "Page.Foot", { wide: 3, high: 80 })).toBe("Foot: 8 x 80, right");
});

it("takes the rest at the end of the room, and gives it back", () => {
  const page = pageOf(PAGE);
  expect(pulled(page, "Page.Row.Main", { wide: 250 })).toBe("Main: rest");
  expect(pulled(page, "Page.Row.Side", { wide: 232 })).toBe("Side: rest");
  // Across, it fills the box around it, and then it has no place there any more.
  expect(pulled(page, "Page.Foot", { wide: 360 })).toBe("Foot: 80 high");
  const taken = pageOf(PAGE.replace("120 wide", "rest"));
  expect(pulled(taken, "Page.Row.Main", { wide: 180 })).toBe("Main: 180 wide");
  // Another one has taken it already.
  expect(pulled(taken, "Page.Row.Side", { wide: 340 })).toBe("Side: 340 wide");
});

it("makes a button as high as its row again when somebody pulls it up to the edge", () => {
  const page = pageOf(`Page: screen, 390 x 844
  Card: row, 112 high
    Words: rest
    Buy: button
    Photo: picture, 40 x 40, top
`);
  expect(pulled(page, "Page.Card.Buy", { high: 94 })).toBe("Buy: button, 100 high");
  expect(pulled(page, "Page.Card.Photo", { high: 97 })).toBe("Photo: picture, 40 wide");
  // A picture fills the row without a height, so it says none. In the middle of the row, it needs one.
  const middle = pageOf(`Page: screen, 390 x 844
  Card: row, 112 high
    Photo: picture, 40 x 40, middle
`);
  expect(pulled(middle, "Page.Card.Photo", { high: 97 })).toBe("Photo: picture, 40 x 100, middle");
  // Anywhere else it gets the size of the hand, and stays in the middle.
  expect(pulled(page, "Page.Card.Buy", { high: 71 })).toBe("Buy: button, 72 high");
  const [down] = gripsOf(page, "Page.Card.Buy").filter(({ way }) => way === 1);
  expect(down).toEqual({ way: 1, isEnd: true, share: 0.5 });
});

it("gets larger alone in a row or a column that is only as large as that box", () => {
  const page = pageOf(`Page: screen, 390 x 844, row
  Main: rest
  Column: right
    Details: 100 wide
    Row: row
      Save: button, 80 x 40
`);
  // The left edge of the column goes 90 pixels to the left, and the lower edge of the row down.
  expect(pulled(page, "Page.Column.Details", { wide: 190 })).toBe("Details: 192 wide");
  expect(pulled(page, "Page.Column.Row.Save", { high: 130 })).toBe("Save: button, 80 x 132");
  // As wide as the column was, it still says so.
  expect(pulled(page, "Page.Column.Details", { wide: 98 })).toBe("Details: 100 wide");
});

it("gets as large as the hand says, whatever box somebody pulls", () => {
  const all = [...withUndrawn([...PAGES, ...ROOMY]), ...PAGES, ...ROOMY].map((page) =>
    layFirst(treeOf(page)),
  );
  let count = 0;
  for (const laid of all) {
    for (const cell of laid.page.cells.filter(({ up, isBare }) => up >= 0 && !isBare)) {
      const [box, rect] = [pathOf(laid.page, cell.at), rectOf(laid.part, cell.at)];
      for (const { way, isEnd } of laid.part.isThere[cell.at] ? gripsOf(laid, box) : []) {
        if (size(rect, way) + 90 < roomFor(laid, cell, way)) {
          const [first, last] = [start(rect, way), end(rect, way)];
          const drawn = isEnd
            ? stretch(rect, way, first, last + 90)
            : stretch(rect, way, first - 90, last);
          const after = resize(laid, box, { rect: drawn, ways: [way], slack: 12 })?.rect ?? rect;
          const more = size(after, way) - size(rect, way);
          expect(Math.abs(more - 90), `${box}, by ${more}`).toBeLessThan(5);
          count += 1;
        }
      }
    }
  }
  expect(count).toBeGreaterThan(250);
});
/** How large a box can get there without pushing any other one out. A hand is a bit off. */
function roomFor(laid: Laid, { at, up }: Cell, way: Way): number {
  const { inner, along, gap, kids, canGrow, isEndless } = homeAt(laid, up);
  if (way === along ? isEndless : canGrow) {
    return Number.POSITIVE_INFINITY;
  }
  const others = way === along ? kids.filter(({ cell }) => cell.at !== at) : [];
  return size(inner, way) - others.reduce((sum, one) => sum + size(one.rect, way) + gap, 0) - 12;
}

it("gives a page a round size, and never one that nobody can draw in", () => {
  const page = pageOf(PAGE);
  expect(pulled(page, "Page", { wide: 1022 })).toBe("Page: screen, 1020 x 844");
  expect(pulled(page, "Page", { wide: 20, high: 612 })).toBe("Page: screen, 200 x 610");
});

it("says which edge moves when a box gets another size", () => {
  const page = pageOf(`${PAGE}  Ask: 200 x 80, middle
  Bar: 56 high, bottom
`);
  const sides = (box: string): string =>
    gripsOf(page, box)
      .map(
        ({ way, isEnd, share }) =>
          `${["left right", "top bottom"][way]?.split(" ")[isEnd ? 1 : 0]} ${share}`,
      )
      .join(", ");
  expect(sides("Page.Head")).toBe("right 1, bottom 1");
  // At the far end of its room, a box grows to the other side.
  expect(sides("Page.Foot")).toBe("left 1, bottom 1");
  expect(sides("Page.Bar")).toBe("right 1, top 1");
  // In the middle, it grows to both.
  expect(sides("Page.Ask")).toBe("right 0.5, bottom 0.5");
  expect(sides("Page")).toBe("right 1, bottom 1");
});

it("pulls, snaps, wraps ghost copies, and scopes logic bars per line in a wrapping row", () => {
  const wrapped = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps
    One: 160 x 60
    Two: 160 x 60
    Three: 140 x 60
`);
  // Pulling Three wider on line 2 does not clamp to 8px from subtracting line 1's widths.
  expect(pulled(wrapped, "Page.Deck.Three", { wide: 220 })).toBe("Three: 220 x 60");
  // Pulling a `wide, rest` card narrower in `row, wraps` preserves `rest`.
  const restCards = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps
    One: 160 wide, rest, 60 high
    Two: 160 wide, rest, 60 high
`);
  expect(pulled(restCards, "Page.Deck.One", { wide: 212 })).toBe("One: 212 x 60, rest");
  // In a fixed-height single-line wrapping row, pulling a card's bottom edge to the end snaps height to fill while keeping `wide, rest`.
  const fixedDeck = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps, 120 high
    One: 160 wide, rest, 60 high
    Two: 160 wide, rest, 108 high
`);
  expect(pulled(fixedDeck, "Page.Deck.One", { high: 106 })).toBe("One: 160 wide, rest");
  // When the fixed-height wrapping row scrolls vertically, pulling height sets an explicit number instead of snapping to fill.
  const scrollingDeck = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps, 120 high, scrolls
    One: 160 wide, rest, 60 high
    Two: 160 wide, rest, 108 high
`);
  expect(pulled(scrollingDeck, "Page.Deck.One", { high: 106 })).toBe("One: 160 x 108, rest");

  // Snap goals include halves and thirds even when the wrapping row scrolls vertically.
  const goals = sizesFor(wrapped, "Page.Deck.Three", 0);
  expect(goals.some((goal) => goal.key === "half")).toBe(true);
  expect(goals.some((goal) => goal.key === "third")).toBe(true);

  // Logic bars for Three scope to line 2 only, with no overlapping line-1 boxes.
  const logic = whyIn(wrapped, "Page.Deck.Three");
  expect(logic?.ones.map(({ kid }) => kid.box.name)).toEqual(["Three"]);
  expect(logic?.out).toBeUndefined();

  // Ghost copies of a `many` card that cannot fit two more beside it wrap onto the next line.
  const manyCards = pageOf(`Page: screen, 390 x 844
  Deck: row, wraps, 240 high
    Card: 160 x 60, many
`);
  const copies = copiesOn(manyCards.part);
  expect(copies).toHaveLength(2);
  const firstShift = offsetOf(manyCards.part, copies[0]?.at ?? 0, 1);
  const secondShift = offsetOf(manyCards.part, copies[0]?.at ?? 0, 2);
  expect(firstShift[1]).toBe(0);
  expect(secondShift[0]).toBe(0);
  expect(secondShift[1]).toBeGreaterThan(60);
});
