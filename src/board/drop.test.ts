import { expect, it } from "vitest";
import { writeText } from "#bones/text";
import { drop } from "#board/drop";
import { layFirst, pageOf } from "#board/fixture";
import { type Laid, numberOf, pathOf, rectOf } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import type { Reading } from "#board/reading";

const page = (text: string): Laid => pageOf(`Page: screen, 390 x 844\n${text}`);
const rectAt = (laid: Laid, name: string): Rect =>
  rectOf(
    laid.part,
    laid.page.cells.findIndex(({ box }) => box.name === name),
  );
/** Carries a box with the hand in its middle, and lets go of it here. */
function carry(laid: Laid, name: string, [x, y]: Point): Reading | undefined {
  const at = laid.page.cells.findIndex(({ box }) => box.name === name);
  const { wide, high } = rectOf(laid.part, at);
  const rect = { x: x - wide / 2, y: y - high / 2, wide, high };
  return drop(laid, { box: pathOf(laid.page, at), at: [x, y], rect, slack: 10 });
}
/** The page after that, without its first line. */
const carried = (laid: Laid, name: string, to: Point): string =>
  writeText(carry(laid, name, to)?.after.tree ?? { boxes: [], arrows: [] })
    .split("\n")
    .slice(1)
    .join("\n");

const CARD = page(`  Head: title "Settings"
  Who: text "Ada"
  What: text "Likes to swim"
  Box: 100 high
    Note: text "By the lake"
  "Go": button, 100 wide
`);

it("goes into the nearest gap of the box under the hand", () => {
  // Between the head and the first line.
  expect(carried(CARD, "Go", [62, 43])).toBe(`  Head: title "Settings"
  "Go": button, 100 wide
  Who: text "Ada"
  What: text "Likes to swim"
  Box: 100 high
    Note: text "By the lake"
`);
  const { y } = rectAt(CARD, "Note");
  expect(carried(CARD, "Who", [200, y + 30])).toBe(`  Head: title "Settings"
  What: text "Likes to swim"
  Box: 100 high
    Note: text "By the lake"
    Who: text "Ada"
  "Go": button, 100 wide
`);
});

it("goes beside a box when the hand is on its edge", () => {
  const { y } = rectAt(CARD, "Box");
  expect(carry(CARD, "Go", [200, y + 2])?.box).toBe("Page.Go");
  expect(carry(CARD, "Go", [200, y + 8])?.box).toBe("Page.Box.Go");
  // At the left there is no gap, up to the edge of the page. So that belongs to the box.
  expect(carry(CARD, "Go", [2, y + 50])?.box).toBe("Page.Box.Go");
});

it("goes beside a word, where the room looks free", () => {
  expect(carried(CARD, "Go", [170, 25])).toContain(`  Row: row
    Head: title "Settings"
    "Go": button, 100 wide
`);
  // At the far end, the word takes what is left.
  expect(carried(CARD, "Go", [330, 25])).toContain(`  Row: row
    Head: title "Settings", rest
    "Go": button, 100 wide
`);
  expect(carried(CARD, "Go", [20, 25])).toContain(`  Row: row
    "Go": button, 100 wide
    Head: title "Settings", rest
`);
});

const FREE = page(`  Head: title "Settings"
  "Go": button, 100 wide
  Bar: 56 high, bottom
`);

it("stays where the hand lets go, at one of the ends or in the middle", () => {
  const goes = (to: Point): string | undefined =>
    /"Go": .*/.exec(carry(FREE, "Go", to)?.after.tree ? carried(FREE, "Go", to) : "")?.[0];
  expect(goes([62, 740])).toBe('"Go": button, 100 wide, bottom');
  expect(goes([195, 410])).toBe('"Go": button, 100 wide, middle');
  expect(goes([330, 80])).toBe('"Go": button, 100 wide, right');
  expect(goes([330, 740])).toBe('"Go": button, 100 wide, bottom right');
});

it("gets a width for the middle, because no word says that for one direction alone", () => {
  const laid = page(`  Head: title "Settings"\n  Note: 60 high`);
  expect(carried(laid, "Note", [195, 440])).toContain("  Note: 366 x 60, middle\n");
  expect(carried(laid, "Note", [195, 780])).toContain("  Note: 60 high, bottom\n");
});

it("goes beside the only other box on a page, and gives the two of them a row", () => {
  const two = page(`  Head: title "Settings"\n  "Go": button, 100 wide`);
  expect(carried(two, "Go", [330, 25])).toBe(`  Row: row
    Head: title "Settings", rest
    "Go": button, 100 wide
`);
});

const plant = (...boxes: readonly string[]): Laid => page(`  Card: row\n${boxes.join("")}`);
const PHOTO = "    Photo: 80 x 80\n";
const LINES = `    Column: rest
      Name: 24 high
      When: 24 high
`;
it.each([0, 16])("goes to the other end of a card, past a column that nobody drew: %s", (off) => {
  // The hand holds it in its middle. Its edge is at the end of the card then, or not quite.
  const [first, last] = [plant(PHOTO, LINES), plant(LINES, PHOTO)];
  const { x, y, wide } = rectAt(first, "Column");
  expect(carried(first, "Photo", [x + wide - 40 - off, y + 40])).toBe(
    `  Card: row\n${LINES}${PHOTO}`,
  );
  const { x: left } = rectAt(last, "Column");
  expect(carried(last, "Photo", [left + 40 + off, y + 40])).toBe(`  Card: row\n${PHOTO}${LINES}`);
  // In the middle, it goes in between the two lines.
  expect(carry(first, "Photo", [x + 110, y + 28])?.box).toBe("Page.Card.Column.Photo");
});

it("goes into an empty box only where it fits, across it and down", () => {
  const [photo, lines] = [
    "    Photo: 60 wide\n",
    "    Column: rest\n      Name: 24 high\n      Hint: 36 high\n",
  ];
  const laid = page(`  Card: 116 high, row\n${photo}${lines}`);
  const { x, y, wide } = rectAt(laid, "Hint");
  // Hint is as large as many photos, but much lower than one. So this goes past it, to the end of the card.
  expect(carried(laid, "Photo", [x + wide - 17, y + 18])).toBe(
    `  Card: 116 high, row\n${lines}${photo}`,
  );
  expect(carry(laid, "Name", [x + 100, y + 18])?.box).toBe("Page.Card.Hint.Name");
  // What is as wide as its page gets as narrow as the box that it goes into.
  const desk = pageOf(`Page: screen, 1280 x 800, row
  Side: 280 wide
  Main: rest
    Card: 72 high
`);
  expect(carry(desk, "Card", [150, 400])?.box).toBe("Page.Side.Card");
});

it("keeps a line in its column when somebody pulls it straight down by its first letters", () => {
  const laid = plant(
    PHOTO,
    `    Column: rest\n      Name: text "Ficus"\n      When: text "Water on Monday"\n`,
  );
  const [name, when] = [rectAt(laid, "Name"), rectAt(laid, "When")];
  const rect = { ...name, y: when.y + 12 };
  const at: Point = [name.x + 16, when.y + 24];
  const got = drop(laid, { box: "Page.Card.Column.Name", at, rect, slack: 10 });
  expect(writeText(got?.after.tree ?? laid.tree)).toContain(`    Column: rest
      When: text "Water on Monday"
      Name: text "Ficus"
`);
});

it("changes places with a box that is as large, and goes into an empty one that is larger", () => {
  const laid = page(`  One: 120 high\n  Two: 120 high\n  "Go": button, 100 wide`);
  const { y } = rectAt(laid, "Two");
  expect(carry(laid, "One", [195, y + 80])?.box).toBe("Page.One");
  expect(carried(laid, "One", [195, y + 80])).toContain("  Two: 120 high\n  One: 120 high\n");
  expect(carry(laid, "Go", [195, y + 60])?.box).toBe("Page.Two.Go");
});

it("goes beside a card that is as large, also when something is in that one", () => {
  const card = (name: string): string =>
    `  ${name}: 72 high, row\n    Photo ${name}: 40 x 40\n    Words ${name}: 24 high, rest\n`;
  const laid = page([card("One"), card("Two"), card("Three")].join(""));
  const { y } = rectAt(laid, "Three");
  // The upper quarter of the third one, its middle, and its lower quarter.
  expect(carry(laid, "One", [200, y + 10])?.box).toBe("Page.One");
  expect(carry(laid, "One", [200, y + 36])?.box).toBe("Page.Three.One");
  expect(carried(laid, "One", [200, y + 64])).toBe(
    [card("Two"), card("Three"), card("One")].join(""),
  );
  // Whoever holds it low goes by the picture of the card, which lies half on the second one here.
  const rect = { x: 12, y: y - 41, wide: 366, high: 72 };
  const got = drop(laid, { box: "Page.One", at: [200, y + 24], rect, slack: 10 });
  expect(got?.changes[0]).toMatchObject({ into: "Page", place: { after: "Page.Two" } });
});

it("stays among the others when it's pulled straight past them, wherever the hand holds it", () => {
  const laid = page("  One: 72 high\n  Two: 72 high\n  Three: 72 high\n");
  const [one, two] = [rectAt(laid, "One"), rectAt(laid, "Two")];
  // Near its right end, over the middle of the second one.
  const down = { ...one, y: two.y - 6 };
  const at: Point = [one.x + one.wide - 20, two.y + 30];
  expect(drop(laid, { box: "Page.One", at, rect: down, slack: 10 })?.box).toBe("Page.One");
  // Whoever goes to the right with it wants the two beside each other.
  const aside = { ...down, x: one.x + 60 };
  const got = drop(laid, { box: "Page.One", at: [at[0], at[1] + 6], rect: aside, slack: 10 });
  expect(got?.box).toBe("Page.Row.One");
});

it("loses a place that it has no more", () => {
  const low = page(`  Head: title "Settings"\n  "Go": button, bottom\n  Bar: 56 high, bottom`);
  expect(carried(low, "Go", [195, 70])).toBe(`  Head: title "Settings"
  "Go": button
  Bar: 56 high, bottom
`);
});

it("takes the rest only among others that go the same way", () => {
  const list = page(`  Head: title "Settings"
  List: rest
  Side: 300 high
    Row: row, 80 high
      Mark: 40 wide
`);
  const { x, y } = rectAt(list, "Mark");
  expect(carried(list, "List", [x + 80, y + 66])).toContain(`    Row: 80 high, row
      Mark: 40 wide
      List
`);
  expect(carried(list, "List", [200, y + 180])).toContain(`      Mark: 40 wide
    List: rest
`);
});

it("comes from another page, and its arrows come along", () => {
  const { tree } = pageOf(`Page: screen
  Head: title "Settings"
Other: screen
  "Go": button, only in full
Go -> Page: goes there`);
  const laid = layFirst(tree);
  const got = drop(laid, {
    ...{ box: "Other.Go", at: [195, 60], slack: 10 },
    rect: { x: 145, y: 38, wide: 100, high: 44 },
  });
  expect(writeText(got?.after.tree ?? tree)).toBe(`Page: screen
  Head: title "Settings"
  "Go": button

Other: screen

Go -> Page: goes there
`);
});

it("clears away a row that nobody drew, once only one is left in it", () => {
  const low = page(`  Head: title "Settings"
  Row: row, bottom
    Bar: 200 x 56
    "Go": button, 100 wide
`);
  expect(carried(low, "Go", [62, 70])).toBe(`  Head: title "Settings"
  "Go": button, 100 wide
  Bar: 200 x 56, bottom
`);
  // Somebody has given this one a name, so it stays.
  const named = pageOf(writeText(low.tree).replace("Row: row", "Foot: row"));
  expect(carried(named, "Go", [62, 70])).toContain("  Foot: row, bottom\n    Bar: 200 x 56\n");
  // And this one is needed by what lies over it.
  const { tree } = pageOf(`${writeText(low.tree)}  Hint: 40 high, over Row`);
  expect(carried(layFirst(tree), "Go", [62, 70])).toContain(
    "  Row: row, bottom\n    Bar: 200 x 56\n",
  );
});

it("puts one of two in a row below the other one, and then there is no row any more", () => {
  const two = page(`  Head: title "Settings"
  Row: row
    One: picture, 160 x 120
    "Go": button, 100 wide
  Bar: 56 high, bottom
`);
  const { x, y } = rectAt(two, "One");
  const got = carry(two, "Go", [x + 50, y + 112]);
  expect(got?.box).toBe("Page.Go");
  expect(writeText(got?.after.tree ?? two.tree)).toBe(`Page: screen, 390 x 844
  Head: title "Settings"
  One: picture, 160 x 120
  "Go": button, 100 wide
  Bar: 56 high, bottom
`);
});

it("gives a box the next number where its name is taken", () => {
  const twins = page(`  One
    "Save": button
  Two: 200 high
    "Save": button
    Save 2: 40 high
`);
  const { y } = rectAt(twins, "Save 2");
  const at = numberOf(twins.page, "Page.One.Save");
  const { wide, high } = rectOf(twins.part, at);
  const got = drop(twins, {
    ...{ box: "Page.One.Save", at: [195, y + 60], slack: 10 },
    rect: { x: 195 - wide / 2, y: y + 60 - high / 2, wide, high },
  });
  expect(got?.box).toBe("Page.Two.Save 3");
});

it("has nothing to do for a box that is let go where it was", () => {
  const { x, y, wide, high } = rectAt(CARD, "What");
  expect(carry(CARD, "What", [x + wide / 2, y + high / 2])?.changes).toEqual([]);
});

it("leaves alone what lies on top, and pages", () => {
  const laid = page(`  Head: title "Settings"\n  Ask: 200 high, over Page`);
  expect(carry(laid, "Ask", [195, 60])).toBeUndefined();
  expect(carry(laid, "Page", [195, 60])).toBeUndefined();
  expect(numberOf(laid.page, "Page.Ask")).toBe(2);
});

it("drops into the gap on the second line of a wrapping row without borrowing neighbors from line 1", () => {
  const wrapped = page(`  Deck: row, wraps
    One: 170 x 60
    Two: 170 x 60
    Three: 170 x 60
  Chip: button "Add", 90 wide
`);
  const line2 = rectAt(wrapped, "Three");
  expect(line2.y).toBeGreaterThan(rectAt(wrapped, "One").y + 50);
  // Drop right after Three on line 2.
  const afterThree = carry(wrapped, "Chip", [line2.x + line2.wide + 30, line2.y + 30]);
  expect(writeText(afterThree?.after.tree ?? wrapped.tree)).toContain(`  Deck: row, wraps
    One: 170 x 60
    Two: 170 x 60
    Three: 170 x 60
    Chip: button "Add", 90 wide`);
  // Drop before Three at the start of line 2.
  const beforeThree = carry(wrapped, "Chip", [line2.x + 6, line2.y + 30]);
  expect(writeText(beforeThree?.after.tree ?? wrapped.tree)).toContain(`  Deck: row, wraps
    One: 170 x 60
    Two: 170 x 60
    Chip: button "Add", 90 wide
    Three: 170 x 60`);
});
