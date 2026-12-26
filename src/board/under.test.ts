import { expect, it } from "vitest";
import { pageOf, widths } from "#board/fixture";
import { labelOf, type Lettering } from "#board/labels";
import { cellAt, type Laid, numberOf } from "#board/lay";
import type { Point } from "#board/rect";
import { under } from "#board/under";
import { bones } from "#skin/bones";

const lettering = (zoom = 1): Lettering => ({
  ...{ letters: { ...bones.words, ...bones.names }, zoom },
  wideOf: widths,
});
const AIM = { reach: 3, least: { wide: 44, high: 26 } };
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
  const least = { wide: AIM.least.wide / zoom, high: AIM.least.high / zoom };
  const found = under(laid, [x, y] as Point, lettering(zoom), { reach: AIM.reach / zoom, least });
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
  const { rect } = labelOf(page.part, card, lettering()) ?? { rect: { x: 0, y: 0 } };
  expect(what(page, rect.x + 8, rect.y + 5)).toBe("take Page.Card");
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

it("takes a small box wherever the hand is on it, because nobody could draw in there", () => {
  const page = pageOf(`Page: screen, 390 x 844
  Card: row, 200 high
    Photo: 40 x 40
    Side: 120 wide
`);
  // Its name doesn't even fit in there.
  expect(what(page, 30, 40)).toBe("take Page.Card.Photo");
  expect(what(page, 90, 60)).toBe("draw in Page.Card.Side");
  expect(what(page, 300, 60)).toBe("draw in Page.Card");
  // Whoever comes closer can draw in it.
  expect(what(page, 30, 40, 2)).toBe("draw in Page.Card.Photo");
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
