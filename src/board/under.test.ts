import { expect, it } from "vitest";
import { MEANS, pageOf, widths } from "#board/fixture";
import { labelOf, type Lettering, statesOf } from "#board/labels";
import { cellAt, type Laid, layPage, numberOf, rectOf } from "#board/lay";
import { center, end, type Point } from "#board/rect";
import { under, wordUnder } from "#board/under";
import { bones } from "#skin/bones";

const lettering = (zoom = 1): Lettering => ({
  ...{ letters: { ...bones.words, ...bones.names }, zoom },
  wideOf: widths,
});
const AIM = { reach: 3, least: { wide: 44, high: 26 }, room: { wide: 90, high: 36 }, bar: 28 };
const PAGE = `Page: screen, 390 x 844
  Head: 200 high
  Row: row
    Words: title "Hi"
    Save: button "Save"
  Card: 200 high
    Photo: picture, 80 x 60
  List: rest
`;
/** Whether a hand would take something at this point, or draw in there. Its reach is the same on the screen. */
const what = (laid: Laid, x: number, y: number, zoom = 1): string => {
  const near = (size: typeof AIM.least): typeof AIM.least => ({
    ...{ wide: size.wide / zoom, high: size.high / zoom },
  });
  const [reach, bar] = [AIM.reach / zoom, AIM.bar / zoom];
  const aim = { reach, least: near(AIM.least), room: near(AIM.room), bar };
  const found = under(laid, [x, y] as Point, lettering(zoom), aim);
  return found ? `${found.isThing ? "take" : "draw in"} ${found.path}` : "nothing";
};

it("takes a box by its name, and draws everywhere else in it", () => {
  const page = pageOf(PAGE);
  // The name of an empty box stands in its middle.
  expect(what(page, 195, 112)).toBe("take Page.Head");
  expect(what(page, 178, 104)).toBe("take Page.Head");
  expect(what(page, 60, 60)).toBe("draw in Page.Head");
  expect(what(page, 195, 60)).toBe("draw in Page.Head");
  // And that of a box with others in it on its edge.
  const card = cellAt(page.page, numberOf(page.page, "Page.Card"));
  const { rect } = labelOf(page.part, card, lettering()) ?? { rect: { x: 0, y: 0, high: 0 } };
  expect(what(page, rect.x + 8, rect.y + 5)).toBe("take Page.Card");
  // Right below the name, somebody draws in the corner of the box.
  expect(what(page, rect.x + 8, rect.y + rect.high + 2)).toBe("draw in Page.Card");
  expect(what(page, 300, rect.y + 100)).toBe("draw in Page.Card");
  expect(what(page, 5, 400)).toBe("draw in Page");
  expect(what(page, 500, 400)).toBe("nothing");
});

it("takes words only where their letters are, and buttons and pictures everywhere", () => {
  const page = pageOf(PAGE);
  const y = (page.part.y[numberOf(page.page, "Page.Row.Words")] ?? 0) + 20;
  expect(what(page, 16, y)).toBe("take Page.Row.Words");
  const card = page.part.y[numberOf(page.page, "Page.Card.Photo")] ?? 0;
  expect(what(page, 60, card + 30)).toBe("take Page.Card.Photo");
  // Beside a short word one draws. That room looks free, and a row that nobody drew is no box.
  const alone = pageOf(`Page: screen, 390 x 844\n  Words: title "Hi"\n`);
  expect(what(alone, 20, 25)).toBe("take Page.Words");
  expect(what(alone, 200, 25)).toBe("draw in Page");
});

it("takes a small box wherever the hand is on it, because nobody draws in there", () => {
  const page = pageOf(`Page: screen, 390 x 844
  Card: row, 200 high
    Photo: 62 x 72
    Side: 120 wide
`);
  // It goes from 24, 18 to 86, 90. In two corners, right beside it, and where the next box begins.
  expect(what(page, 26, 20)).toBe("take Page.Card.Photo");
  expect(what(page, 85, 88)).toBe("take Page.Card.Photo");
  expect(what(page, 87, 40)).toBe("take Page.Card.Photo");
  expect(what(page, 89, 40)).toBe("draw in Page.Card");
  // This one is larger. And whoever comes closer can draw in the small one as well.
  expect(what(page, 100, 40)).toBe("draw in Page.Card.Side");
  expect(what(page, 26, 20, 2)).toBe("draw in Page.Card.Photo");
});

it("draws in a bar and in a rail, although those are low or narrow", () => {
  const page = pageOf(`Page: screen, 390 x 844
  Bar: 30 high
  Rail: 56 wide, 400 high
`);
  expect(what(page, 60, 30)).toBe("draw in Page.Bar");
  expect(what(page, 195, 27)).toBe("take Page.Bar");
  expect(what(page, 40, 100)).toBe("draw in Page.Rail");
  // From further away, they are too small for that as well.
  expect(what(page, 60, 30, 0.5)).toBe("take Page.Bar");
  // A line of text is as long, but only 21 pixels high in the window. Nobody draws in there.
  const lines = pageOf(`Page: screen, 390 x 844\n  Card: 200 high\n    Name: 24 high\n`);
  const { x, y, wide, high } = rectOf(lines.part, numberOf(lines.page, "Page.Card.Name"));
  for (const [across, down] of [
    [0.05, 0.2],
    [0.2, 0.9],
    [0.7, 0.5],
    [0.97, 0.8],
  ] as const) {
    const at = [x + wide * across, y + high * down] as const;
    expect(what(lines, ...at, 0.87)).toBe("take Page.Card.Name");
  }
  expect(what(lines, x + wide / 2, y + high + 20, 0.87)).toBe("draw in Page.Card");
});

it("shows from afar only names that somebody has chosen, and takes nothing by the others", () => {
  const page = pageOf(`Page: screen, 390 x 844\n  Box 2: 200 high\n  Photo: 200 high\n`);
  for (const [name, y] of [
    ["Box 2", 112],
    ["Photo", 322],
  ] as const) {
    expect(what(page, 195, y)).toBe(`take Page.${name}`);
    expect(what(page, 195, y, 0.3)).toBe(`${name === "Photo" ? "take" : "draw in"} Page.${name}`);
  }
});

it("takes a part that is used again as a whole", () => {
  const page = pageOf(`Page: screen, 390 x 844
  Again: same as Part
Part: 200 high
  Photo: picture, 80 x 60
`);
  expect(what(page, 60, 50)).toBe("take Page.Again");
  expect(what(page, 300, 150)).toBe("take Page.Again");
});

it("finds the name of a small box from afar, as long as one can read it", () => {
  const page = pageOf(PAGE);
  expect(what(page, 195, 112, 0.3)).toBe("take Page.Head");
  // There it's gone, but nobody could draw in there anyway.
  expect(what(page, 195, 112, 0.04)).toBe("take Page.Head");
});

it("takes the word for a state from further away than one sees it, and a finger from 44 pixels", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Head: 200 high
  List: rest
    Row: 60 high, only in filled
    Hint: text "None", only in empty
`);
  const { page, part } = laid;
  const [filled, , empty] = statesOf(part, cellAt(page, numberOf(page, "Page.List")), lettering());
  if (!filled || !empty) {
    throw new Error("the list has no words");
  }
  const finger = { reach: 10, least: { wide: 64, high: 44 } };
  /** What a press means that is so far above or below the middle of the word. */
  const beside = (by: number, aim: Pick<typeof AIM, "reach" | "least">): string | undefined => {
    const [x, y] = [center(empty.rect, 0), center(empty.rect, 1)];
    return wordUnder(laid, [x, y + by], lettering(), aim)?.to;
  };
  expect([-14, -13, 13, 14].map((by) => beside(by, AIM))).toEqual([
    ...[undefined, "empty", "empty"],
    undefined,
  ]);
  expect([-22, 22].map((by) => beside(by, finger))).toEqual(["empty", "empty"]);
  // Between two of them, it's the nearer one.
  const [from, to] = [end(filled.rect, 0), empty.rect.x];
  const at = (x: number): string | undefined =>
    wordUnder(laid, [x, center(empty.rect, 1)], lettering(), finger)?.to;
  expect([at(from + 1), at(to - 1), at(from - 5), at(from - 200)]).toEqual([
    ...["filled", "empty", "filled"],
    undefined,
  ]);
});

it("takes no word through whatever lies on top of it", () => {
  const text = (over: string): string => `Page: screen, 390 x 844
  List: rest
    Row: 60 high, only in filled
    Hint: text "None", only in empty
  Ask: 200 high, over Page, ${over}
`;
  const at = (over: string): string | undefined => {
    const { tree } = pageOf(text(over));
    const laid = layPage(tree, "Page", { ...MEANS, over: "Page.Ask" });
    const words = statesOf(laid.part, cellAt(laid.page, 1), lettering());
    const { rect } = words.at(-1) ?? { rect: { x: 0, y: 0, wide: 0, high: 0 } };
    return wordUnder(laid, [center(rect, 0), center(rect, 1)], lettering(), AIM)?.to;
  };
  expect([at("bottom"), at("top")]).toEqual(["empty", undefined]);
});
