import { expect, it } from "vitest";
import { writeText } from "#bones/text";
import { pageOf } from "#board/fixture";
import { type Laid, numberOf, rectOf } from "#board/lay";
import { gripsOf, resize } from "#board/resize";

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
