import { expect, it } from "vitest";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import { equal } from "#bones/tree";
import { clear } from "#board/clear";
import { layFirst, pageOf } from "#board/fixture";
import { land, type Landing, Search } from "#board/land";
import { kidsOf, type Laid, numberOf, rectOf } from "#board/lay";
import { type Pull, steady } from "#board/reading";
import type { Point, Rect } from "#board/rect";
import { Dice } from "#board/robot";

const phone = (text = ""): Laid => pageOf(`Page: screen, 390 x 844\n${text}`);
const desk = (text = ""): Laid => pageOf(`Page: screen, 1280 x 800\n${text}`);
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
    Home: 100 wide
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
  expect(drawAll(desk(), strokes)).toBe(`Page: screen, 1280 x 800, row
  Side: 256 wide
    Links: 276 high
    Foot: 52 high, bottom
  Main: rest
    Head: 60 high, row
      Name: 192 wide
      New: 96 wide, right
    List: rest
      First: 60 high
`);
});

// --- who gives room up, and who takes the rest

it("draws a head beside a sidebar, and not over it", () => {
  const strokes: readonly Stroke[] = [
    ["Side", 10, 10, 240, 790],
    ["Head", 250, 10, 1270, 70],
    ["Main", 250, 80, 1270, 790],
  ];
  expect(drawAll(desk(), strokes.slice(0, 2))).toBe(`Page: screen, 1280 x 800, row
  Side: 232 wide
  Head: 60 high, rest
`);
  // Only what comes below the head needs a column, together with it.
  expect(drawAll(desk(), strokes)).toBe(`Page: screen, 1280 x 800, row
  Side: 232 wide
  Column: rest
    Head: 60 high
    Main: rest
`);
});

it("draws a sidebar beside a head that is only as high as what is in it", () => {
  const head = `  Head: row
    "Your trips": title, rest
    "New": button
`;
  // Without its place, it would fill the whole height from now on.
  expect(drawn(desk(head), 10, 10, 240, 790)).toBe(
    `  Box: 232 wide\n${head.replace("row", "row, rest, top")}`,
  );
});

const LIST = `  List: rest
    First: 72 high
    Second: 72 high
`;

it("draws a sidebar beside a full list, when the hand draws along its edge", () => {
  const head = "  Head: 60 high\n";
  expect(drawn(desk(head + LIST), 12, 82, 244, 788)).toBe(`${head}  Row: row, rest
    Box: 232 wide
    List: rest
      First: 72 high
      Second: 72 high
`);
  // Further in, it goes into the list. The same for a line at its lower end, which is no foot of the page.
  expect(best(desk(head + LIST), 26, 96, 258, 774).box).toBe("Page.List.Box");
  const side = desk(`  Row: row, rest\n    Side: 232 wide\n      Links: 80 high\n    Main: rest\n`);
  expect(best(side, 12, 744, 244, 788).box).toBe("Page.Row.Side.Box");
});

it("draws a head over a full page, and not into the first part of it", () => {
  const page = `  Page: rest, scrolls
    Hero: 400 high
      Name: title "Sail with us", middle
    Story: text "We go out every day at eight."
`;
  expect(drawn(desk(page), 12, 12, 1268, 72)).toBe(`  Box: 60 high\n${page}`);
});

it("doesn't mind when something goes along with the middle of its room", () => {
  const mail = `  Side: 280 wide
  Page: rest
    Nothing: 240 x 80, middle
`;
  // It still stands in the middle of the page, which is smaller now.
  expect(drawn(pageOf(`Post: screen, 1280 x 800, row\n${mail}`), 300, 14, 700, 786)).toBe(
    mail.replace("  Page", "  Box: 400 wide\n  Page"),
  );
});

it("gives the rest of a row to the one in the middle, whoever comes last", () => {
  const [one, two, three]: readonly [Stroke, Stroke, Stroke] = [
    ["One", 10, 10, 310, 790],
    ["Two", 320, 10, 940, 790],
    ["Three", 950, 10, 1270, 790],
  ];
  const orders = [
    [one, two, three],
    [one, three, two],
    [two, one, three],
    [two, three, one],
    [three, one, two],
    [three, two, one],
  ];
  for (const order of orders) {
    // What was there before the one in the middle says that it stands at the end.
    expect(drawAll(desk(), order).replace(", right", "")).toBe(`Page: screen, 1280 x 800, row
  One: 300 wide
  Two: rest
  Three: 320 wide
`);
  }
});

it("lets those that are about as wide as each other share the rest", () => {
  const cards: readonly Stroke[] = [
    ["One", 10, 10, 430, 200],
    ["Two", 444, 16, 836, 196],
    ["Three", 850, 8, 1268, 204],
  ];
  for (const order of [
    [0, 1, 2],
    [2, 1, 0],
    [1, 0, 2],
  ]) {
    const text = drawAll(
      desk(),
      order.map((k) => cards[k] as Stroke),
    );
    expect([...text.matchAll(/(\w+): .*rest/g)].map(([, name]) => name)).toEqual([
      ...["One", "Two", "Three"],
    ]);
  }
  const columns = [0, 1, 2, 3].map((k): Stroke => [`C${k}`, 12 + k * 316, 12, 320 + k * 316, 788]);
  expect(drawAll(desk(), columns)).toBe(`Page: screen, 1280 x 800, row
  C0: rest
  C1: rest
  C2: rest
  C3: rest
`);
  // Below each other they are a list. The next one makes the page longer, and no row lower.
  const list = [0, 1, 2, 3].map((k): Stroke => [`R${k}`, 12, 12 + k * 196, 1268, 198 + k * 196]);
  expect(drawAll(desk(), list)).toBe(`Page: screen, 1280 x 800
  R0: 188 high
  R1: 188 high
  R2: 188 high
  R3: 188 high
`);
});

it("gives the rest to the new one of two, or to an old one that is a good deal bigger", () => {
  const two = drawAll(desk(), [
    ["Left", 10, 10, 730, 790],
    ["Right", 740, 10, 1270, 790],
  ]);
  expect(two).toContain("  Left: 720 wide\n  Right: rest\n");
  const big = drawAll(desk(), [
    ["Left", 10, 10, 900, 790],
    ["Right", 910, 10, 1270, 790],
  ]);
  expect(big).toContain("  Left: rest\n  Right: 360 wide\n");
});

it("keeps the size of what stands in a card that is only as high as what is in it", () => {
  const card = `  Card
    Face: 100 x 60
    Line: 100 x 40
  List: rest
`;
  expect(drawn(phone(card), 140, 28, 360, 84)).toContain(`  Card
    Row: row
      Face: 100 x 60
      Box: rest
    Line: 100 x 40
`);
  // Beside both of them, the card itself becomes the row. It doesn't get a height from that.
  expect(drawn(phone(card), 140, 28, 360, 140)).toContain(`  Card: row
    Column
      Face: 100 x 60
      Line: 100 x 40
    Box: rest
`);
  // The same for a column in a low row, and on a page that is longer than its screen.
  const low = `  Row: row\n    Face: 100 x 60\n    Line: 200 x 60\n  List: rest\n`;
  expect(drawn(phone(low), 124, 76, 320, 110)).toContain(
    "      Line: 200 x 60\n      Box: 36 high\n",
  );
  const two = `  Row: row\n    Face: 100 x 40\n    Photo: 60 x 80\n    "Go": button\n  List: rest\n`;
  expect(drawn(phone(two), 124, 82, 300, 130)).toContain("Photo: 60 x 80\n");
  const inRow = `  Row: row\n    Card: 300 wide\n      Photo: 60 x 80\n  List: rest\n`;
  expect(drawn(phone(inRow), 110, 30, 240, 100)).toContain("Photo: 60 x 80\n");
  const long = `  Photo: 700 high\n  Face: 120 x 100\n  Hint: 100 high\n`;
  expect(drawn(phone(long), 144, 724, 376, 820)).toContain("  Row: row\n    Face: 120 x 100\n");
});

it("keeps a width when the new column gets wider than what stands in it", () => {
  const row = `  Row: row, rest\n    Face: 120 x 40\n    Side: 120 wide\n`;
  expect(drawn(phone(row), 40, 68, 230, 140)).toContain("      Face: 120 x 40\n");
});

it("lets go of a height when a row gets lower", () => {
  const page = `  Head: 60 high
  Row: row, rest
    Side: 232 x 630
    Main: 630 high, rest
`;
  // The two of them were a bit lower than the row. Now they are as high as it is, so they need no height.
  expect(drawn(desk(page), 12, 730, 1268, 788)).toBe(`  Head: 60 high
  Row: row, rest
    Side: 232 wide
    Main: rest
  Box: 60 high
`);
});

it("gives the rest to one of those that get a column together", () => {
  const page = "  Head: 60 high\n  Talk: 640 high\n  Write: 56 high\n";
  expect(drawn(desk(page), 1010, 12, 1268, 788)).toBe(`  Column: rest
    Head: 60 high
    Talk: rest
    Write: 56 high
  Box: 260 wide
`);
});

it("leaves two of them their width beside a sidebar when there is room enough", () => {
  const page = `  Head: 800 x 60, top middle\n  Talk: 800 x 640, top middle\n`;
  expect(drawn(desk(page), 12, 12, 230, 780)).toBe(`  Box: 220 wide
  Column: rest
    Head: 800 x 60
    Talk: 800 x 640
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

it("leaves one in the middle where it is when something takes all the room below it", () => {
  const before = phone("  One: 200 x 200, middle");
  // Together, the two of them would go up into the middle.
  expect(drawn(before, 12, 530, 378, 836)).toBe(`  One: 200 x 200, bottom middle
  Box: 308 high
`);
  const [was, is] = [before, best(before, 12, 530, 378, 836).after].map((laid) =>
    rectOf(laid.part, 1),
  );
  expect(Math.abs((was?.y ?? 0) - (is?.y ?? 99))).toBeLessThan(12);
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
  // No word means the middle of one direction and all of the other one. So the row says how wide it is.
  const wide = drawAll(phone(), [
    ["Text", 130, 380, 380, 450],
    ["Photo", 12, 380, 120, 450],
  ]);
  expect(wide).toBe(`Page: screen, 390 x 844
  Row: 366 wide, row, middle
    Photo: 108 wide
    Text: 72 high, rest
`);
});

it("keeps an old word that is still true, although a row doesn't need it", () => {
  const page = phone(`  "Go": button, left\n  "Later": button, left\n  Note: 300 high`);
  const { after, box } = best(page, 250, 10, 378, 60);
  expect(writeText(after.tree)).toContain(`  Row: row
    "Go": button, left
    Box: 128 wide, right
`);
  // Without it, the button would be as wide as the page once the new box is gone again.
  const without = change(after.tree, [{ do: "remove", box }]).tree;
  expect(equal(change(without, clear(without, "Page.Row")).tree, page.tree)).toBe(true);
  // "Later" is as wide as the new column. That's no reason to fill it: a longer word can come.
  expect(drawn(page, 250, 10, 378, 108)).toContain(`    Column
      "Go": button, left
      "Later": button, left
`);
});

it("clears a row away, and what was in it stands as before", () => {
  const cleared = (lines: string, path: string): string => {
    const { tree } = phone(lines);
    const { tree: after, wrong } = change(tree, clear(tree, path));
    expect(wrong).toEqual([]);
    return writeText(after);
  };
  const page = "Page: screen, 390 x 844\n";
  const both = "  Row: row, rest\n    Column: rest\n      Text: 200 high\n";
  expect(cleared(both, "Page.Row")).toBe(`${page}  Text: 200 high\n`);
  // Something lies over the column in it. So that one stays.
  expect(cleared(`${both}  Hint: 80 x 40, over Column, middle`, "Page.Row")).toBe(
    `${page}  Column: rest\n    Text: 200 high\n  Hint: 80 x 40, over Column, middle\n`,
  );
  // And here it's the row itself.
  const over = `${both}  Hint: 80 x 40, over Row, middle\n`;
  expect(cleared(over, "Page.Row")).toBe(page + over);
  // What takes the rest can't say that it's in the middle across.
  expect(cleared("  Row: row, rest\n    Photo: 108 x 80, middle", "Page.Row")).toBe(
    `${page}  Photo: 108 x 80, middle\n`,
  );
});

it("turns a box around when only one other is in there", () => {
  expect(drawn(phone("  One: 120 x 120"), 150, 14, 370, 130)).toBe(`  One: 120 x 120
  Box: 116 high, rest
`);
  expect(best(phone("  One: 120 x 120"), 150, 14, 370, 130).after.tree.boxes[0]?.row).toBe(true);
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

it("draws a back end box by box, although a service has no room beyond what is in it", () => {
  // The first one is much higher than the empty page. The next ones begin at its end, or right below that.
  const strokes: readonly Stroke[] = [
    ["Orders", 20, 30, 180, 140],
    ["Mails", 20, 134, 182, 222],
    ["Every night", 22, 246, 178, 330],
  ];
  for (const slack of [10, 30]) {
    const [first] = land(pageOf("Shop: service\n"), { from: [30, 40], to: [170, 260], slack });
    expect(first?.how).toBe("inside");
  }
  expect(drawAll(pageOf("Shop: service\n"), strokes)).toBe(`Shop: service
  Orders: 112 high
  Mails: 88 high
  Every night: 84 high
`);
});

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
  // The same for whoever is in there already, although it's bigger and the two of them fill the list.
  const full = list.replace("60 high", "600 high");
  expect(drawn(phone(full), 26, 670, 364, 820)).toContain(
    "    First: 600 high\n    Box: 152 high\n",
  );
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

it("finds the same places when it looks for them a bit at a time", () => {
  const laid = phone("  Head: 60 high\n  Photo: picture, 120 x 80\n  Text: 24 high\n");
  const pull: Pull = { from: [150, 90], to: [360, 150], slack: 10 };
  const drawnBefore = { x: 150, y: 90, wide: 200, high: 60 };
  const last = { drawn: drawnBefore, rect: { ...drawnBefore, y: 160 } };
  for (const before of [undefined, last]) {
    const search = new Search(laid, pull, { name: "Box" }, before);
    let pauses = 0;
    let found = search.go(() => true);
    while (!found) {
      pauses += 1;
      found = search.go(() => true);
    }
    expect(pauses).toBeGreaterThan(3);
    const places = (all: readonly Landing[]): readonly unknown[] =>
      all.map(({ box, how, rect, cost }) => ({ box, how, rect, cost }));
    expect(places(found)).toEqual(places(land(laid, pull, { name: "Box" }, before)));
  }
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
