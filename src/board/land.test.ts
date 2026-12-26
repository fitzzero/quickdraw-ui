import { expect, it } from "vitest";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import { layFirst, pageOf } from "#board/fixture";
import { land, type Landing } from "#board/land";
import { kidsOf, type Laid, numberOf, rectOf } from "#board/lay";
import { type Pull, steady } from "#board/reading";
import type { Point, Rect } from "#board/rect";
import { Dice } from "#board/robot";

const phone = (text = ""): Laid => pageOf(`Page: screen, 390 x 844\n${text}`);
const pullOver = ({ x, y, wide, high }: Rect): Pull => ({
  ...{ from: [x, y], to: [x + wide, y + high], slack: 10 },
});
/** Where a box lands that somebody draws from here to there. */
function best(laid: Laid, x: number, y: number, right: number, bottom: number): Landing {
  const [first] = land(laid, { from: [x, y], to: [right, bottom], slack: 10 });
  if (!first) {
    throw new Error("it lands nowhere");
  }
  return first;
}
/** The page after that, without its first line. */
const drawn = (laid: Laid, ...pull: readonly [number, number, number, number]): string =>
  writeText(best(laid, ...pull).after.tree)
    .split("\n")
    .slice(1)
    .join("\n");

type Stroke = readonly [name: string, x: number, y: number, right: number, bottom: number];
/** Draws one box after the other, each on the page that is there by then. */
const drawAll = (start: Laid, strokes: readonly Stroke[]): string =>
  writeText(
    strokes.reduce((laid, [name, x, y, right, bottom]) => {
      const [first] = land(laid, { from: [x, y], to: [right, bottom], slack: 10 }, { name });
      return layFirst(change(laid.tree, first?.changes ?? []).tree);
    }, start).tree,
  );

it("makes a page for a phone out of eight strokes", () => {
  const strokes: readonly Stroke[] = [
    ["Head", 8, 10, 380, 64],
    ["Tabs", 6, 780, 384, 838],
    ["Photo", 20, 90, 370, 330],
    ["Story", 22, 350, 366, 470],
    ["Yes", 24, 700, 180, 756],
    ["No", 206, 704, 364, 760],
    ["Home", 20, 790, 120, 830],
    ["Me", 270, 790, 372, 830],
  ];
  expect(drawAll(phone(), strokes)).toBe(`Page: screen, 390 x 844
  Head: 56 high
  Photo: 240 high
  Story: 120 high
  Row: row, bottom
    Yes: 156 x 56
    No: 160 wide
  Tabs: 60 high, row, bottom
    Home: 100 x 40
    Me: 104 wide, right
`);
});

it("makes a page for a desk out of nine strokes", () => {
  const strokes: readonly Stroke[] = [
    ["Side", 8, 8, 262, 790],
    ["Main", 290, 14, 1268, 786],
    ["Head", 310, 24, 1250, 84],
    ["Name", 330, 34, 520, 72],
    ["New", 1140, 36, 1236, 70],
    ["List", 308, 104, 1252, 770],
    ["First", 330, 120, 1230, 180],
    ["Foot", 24, 730, 240, 780],
    ["Links", 24, 24, 246, 300],
  ];
  expect(drawAll(pageOf("Page: screen, 1280 x 800"), strokes)).toBe(`Page: screen, 1280 x 800, row
  Side: 256 wide
    Links: 276 high
    Foot: 52 high, bottom
  Main: rest
    Head: 60 high, row
      Name: 192 x 40
      New: 96 wide, right
    List: rest
      First: 60 high
`);
});

// --- free room

const TITLE = `  Title: title "Your trips"\n`;
const PLAY = `  Play: button "Play", 120 x 60, middle\n`;
const BAR = `  Bar: 56 high, bottom\n`;
/** As wide as the page, about, and from here down. */
const bar = (dice: Dice, y: number, high: number): Rect => {
  const [left, right] = [dice.from(4, 26), dice.from(4, 26)];
  return { x: left, y, wide: 390 - left - right, high };
};
/** In the middle of the page across, about, and from here down. */
const button = (dice: Dice, y: number, high: number): Rect => {
  const wide = dice.from(90, 160);
  return { x: 195 - wide / 2 + dice.from(-16, 16), y, wide, high };
};
/** The boxes in their order: < stands behind the one before it, = in the middle of the free room, > at its end. */
const inOrder = (laid: Laid): string =>
  kidsOf(laid, 0)
    .map(({ box, side }) => `${side === "end" ? ">" : side === "middle" ? "=" : "<"}${box.name}`)
    .join(" ");

it.each<[string, string, string, (dice: Dice, at: (name: string) => Rect) => Rect]>([
  ["a bar at the bottom", "", ">Box", (dice) => bar(dice, dice.from(760, 800), 50)],
  ["one below a title", TITLE, "<Title >Box", (dice) => bar(dice, dice.from(760, 800), 50)],
  ["a head", "", "<Box", (dice) => bar(dice, dice.from(4, 40), 56)],
  ["a head above a bar", BAR, "<Box >Bar", (dice) => bar(dice, dice.from(4, 40), 56)],
  [
    "a second box above the bar",
    TITLE + BAR,
    "<Title >Box >Bar",
    (dice, at) => bar(dice, at("Bar").y - 44 - dice.from(0, 24), 44),
  ],
  [
    "a second box below the bar, over the end of the page",
    TITLE + BAR,
    "<Title >Bar >Box",
    (dice, at) => bar(dice, at("Bar").y + dice.from(40, 56), 44),
  ],
  ["a button in the middle", "", "=Box", (dice) => button(dice, 394 + dice.from(-24, 24), 56)],
  [
    "a button in the middle between two others",
    TITLE + BAR,
    "<Title =Box >Bar",
    (dice) => button(dice, 380 + dice.from(-24, 24), 56),
  ],
  [
    "a button below the one in the middle",
    TITLE + PLAY + BAR,
    "<Title =Play =Box >Bar",
    (dice, at) => button(dice, at("Play").y + 60 + dice.from(2, 24), 48),
  ],
  [
    "a line above the one in the middle",
    TITLE + PLAY + BAR,
    "<Title =Box =Play >Bar",
    (dice, at) => button(dice, at("Play").y - 32 - dice.from(2, 24), 32),
  ],
  [
    "a field below a title",
    TITLE + BAR,
    "<Title <Box >Bar",
    (dice, at) => bar(dice, at("Title").y + 26 + dice.from(4, 40), 44),
  ],
])("leaves %s where it was drawn", (_, text, order, draw) => {
  const laid = phone(text);
  const at = (name: string): Rect => rectOf(laid.part, numberOf(laid.page, `Page.${name}`));
  const dice = new Dice(4242);
  const orders = Array.from({ length: 60 }, () => {
    const [first] = land(laid, pullOver(draw(dice, at)));
    return first && inOrder(first.after);
  });
  expect(new Set(orders)).toEqual(new Set([order]));
});

it.each([
  ["", 820],
  [TITLE, 784],
  [TITLE + BAR, 718],
])("never puts a box further away than a third of the free room", (text, room) => {
  const laid = phone(text);
  for (const [wide, high] of [
    [366, 56],
    [120, 60],
    [300, 240],
  ] as const) {
    const [first] = kidsOf(laid, 0);
    const top = first ? first.rect.y + first.rect.high + 10 : 12;
    for (let y = top; y + high <= top + room; y += 6) {
      const x = 195 - wide / 2;
      const { rect } = best(laid, x, y, x + wide, y + high);
      expect(Math.abs(rect.y - y)).toBeLessThan((room - high) / 3 + 4);
    }
  }
});

it("keeps two boxes side by side that somebody draws without looking up in between", () => {
  const start = phone(TITLE + BAR);
  for (const y of [120, 200, 300, 420, 560]) {
    const [one, two] = [
      { x: 28, y, wide: 150, high: 46 },
      { x: 206, y: y + 4, wide: 156, high: 44 },
    ];
    const [first] = land(start, pullOver(one), { name: "Yes" });
    const next = layFirst(first?.after.tree ?? start.tree);
    const last = first && { drawn: one, rect: first.rect };
    const [second] = land(next, pullOver(two), { name: "No" }, last);
    expect(second?.box).toBe("Page.Row.No");
    // By then the first one is somewhere else. So without a hint, the second one often lands alone.
    if (y === 300) {
      expect(land(next, pullOver(two), { name: "No" })[0]?.box).toBe("Page.No");
    }
  }
});

// --- beside and around

const CARD = `  Head: title "Settings"
  Who: text "Ada"
  What: text "Likes to swim"
  "Go": button
`;

it("puts a picture beside two lines", () => {
  expect(drawn(phone(CARD), 250, 48, 366, 104)).toBe(`  Head: title "Settings"
  Row: row
    Column: rest
      Who: text "Ada"
      What: text "Likes to swim"
    Box: 116 wide
  "Go": button
`);
});

it("puts a box right behind a word, or at the end of the line", () => {
  const near = drawn(phone(CARD), 110, 10, 160, 40);
  expect(near).toContain(`  Row: row\n    Head: title "Settings"\n    Box: 52 wide\n`);
  // Only then the word takes the rest, and breaks into lines when it gets longer.
  const far = drawn(phone(CARD), 320, 10, 376, 40);
  expect(far).toContain(`  Row: row\n    Head: title "Settings", rest\n    Box: 56 wide\n`);
});

it("gives the row the place of what stood there", () => {
  expect(drawn(phone(`  Bar: 200 x 56, bottom`), 230, 780, 370, 830)).toBe(`  Row: row, bottom
    Bar: 200 x 56
    Box: rest
`);
  const middle = `  Play: button "Play", 100 x 44, middle\n  Note: text "Loud"`;
  expect(drawn(phone(middle), 260, 385, 330, 429)).toBe(`  Row: row, middle
    "Play": button, 100 x 44
    Box: 72 wide
  Note: text "Loud"
`);
});

it("turns a box around when only one other is in there", () => {
  expect(drawn(phone("  One: 160 x 120"), 190, 14, 370, 130)).toBe(`  One: 160 x 120
  Box: 116 high, rest
`);
  expect(best(phone("  One: 160 x 120"), 190, 14, 370, 130).after.tree.boxes[0]?.row).toBe(true);
});

it("puts a box around those that it's drawn around", () => {
  expect(drawn(phone(CARD), 4, 40, 386, 112)).toBe(`  Head: title "Settings"
  Box
    Who: text "Ada"
    What: text "Likes to swim"
  "Go": button
`);
  // With free room between them it keeps its size, or they would all move together.
  expect(drawn(phone(TITLE + PLAY + BAR), 4, 6, 386, 452)).toBe(`  Box: 448 high
    Title: title "Your trips"
    "Play": button, 120 x 60, middle
  Bar: 56 high, bottom
`);
});

it("lies on top of what nobody wants to see torn apart", () => {
  expect(drawn(phone(`  Photo: picture, rest`), 60, 300, 330, 480)).toBe(`  Photo: picture, rest
  Box: 272 x 180, over Page, middle
`);
});

// --- what the language and the board ask for

it("draws for the state that is shown", () => {
  const list = `  List: rest
    First: 60 high, only in full
    Hint: text "Nothing yet", only in empty`;
  expect(drawn(phone(list), 30, 110, 360, 160)).toBe(`  List: rest
    First: 60 high, only in full
    Box: 52 high, only in full
    Hint: text "Nothing yet", only in empty
`);
});

it("takes no rest where there is no end to the room", () => {
  const list = `  Head: title "Settings"\n  List: rest, scrolls\n    First: 60 high`;
  expect(drawn(phone(list), 26, 140, 364, 820)).toContain("    Box: 680 high\n");
});

it("puts nothing into a part that is used again", () => {
  const { tree } = pageOf(`Page: screen
  Copy: same as Part
Part: 300 high
Again: same as Page`);
  const [page, again] = [layFirst(tree), layFirst({ ...tree, boxes: [...tree.boxes].reverse() })];
  const all = land(page, { from: [30, 40], to: [300, 200], slack: 10 });
  expect(all.map(({ box }) => box)).not.toContain("Page.Copy.Box");
  expect(land(again, { from: [30, 40], to: [300, 200], slack: 10 })).toEqual([]);
});

it("gives a new box a name that nobody has on the page", () => {
  const page = phone("  Head\n    box: 40 high\n  Box 2: 60 high");
  expect(best(page, 20, 300, 370, 380).box).toBe("Page.Box 3");
});

it("knows other places, for whoever meant one of those", () => {
  const all = land(phone(CARD), { from: [6, 46], to: [380, 100], slack: 10 });
  expect(all.length).toBeGreaterThan(3);
  expect(all.map(({ cost }) => cost)).toEqual(all.map(({ cost }) => cost).sort((a, b) => a - b));
});

it("doesn't tremble when the hand does", () => {
  const laid = phone(CARD + BAR);
  const dice = new Dice(7);
  for (let k = 0; k < 40; k++) {
    const from: Point = [dice.from(0, 200), dice.from(0, 700)];
    const to: Point = [from[0] + dice.from(40, 180), from[1] + dice.from(30, 140)];
    // It comes from somewhere, arrives, and shakes by two pixels.
    let at = steady(from, to, 10);
    const seen = Array.from({ length: 10 }, () => {
      at = steady(at, [to[0] + dice.from(-1.2, 1.2), to[1] + dice.from(-1.2, 1.2)], 10);
      return JSON.stringify(land(laid, { from, to: at, slack: 10 })[0]?.changes);
    });
    expect(new Set(seen).size).toBe(1);
  }
});
