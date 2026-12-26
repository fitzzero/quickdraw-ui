import { expect, it } from "vitest";
import { MEANS, pageOf } from "#board/fixture";
import {
  insideOf,
  kidsOf,
  type Laid,
  layPage,
  numberOf,
  pathOf,
  pictureOf,
  rectOf,
} from "#board/lay";
import type { Rect } from "#board/rect";

const rectAt = ({ page, part }: Laid, path: string): Rect => rectOf(part, numberOf(page, path));
/** The names of all that is to be seen. */
const seen = ({ page, part }: Laid): readonly string[] =>
  page.cells.filter(({ at }) => part.isThere[at]).map(({ box }) => box.name);

it("is as big as its screen, and grows with what is in it", () => {
  const rect = { x: 0, y: 0, wide: 390, high: 844 };
  expect(rectAt(pageOf("Page: screen"), "Page")).toEqual(rect);
  expect(rectAt(pageOf("Page: screen\n  Long: 1000 high"), "Page")).toEqual({
    ...rect,
    high: 1024,
  });
  // A part of a back end has no screen, so it's as high as what is in it.
  expect(rectAt(pageOf("API: service, 300 wide\n  Who: 60 high"), "API").high).toBe(88);
});

it("shows its own name in a box for which nobody has written any words", () => {
  const { page, part } = pageOf(`Page: screen
  Name: title
  Hint: text ""
  "Go": button
  Card
    Face: picture`);
  expect(page.cells.map(({ at }) => part.words[at])).toEqual(["", "Name", "", "Go", "", ""]);
});

it("knows a box by its address, also where that has a part of another one", () => {
  const { page } = pageOf(`Page: screen
  Card: same as Part
  Head
    Ask: over Page
Part
  Name: title`);
  const paths = page.cells.map(({ at }) => pathOf(page, at));
  expect(paths).toEqual(["Page", "Page.Card", "Page.Card.Name", "Page.Head", "Page.Head.Ask"]);
  expect(numberOf(page, "Page.Head")).toBe(3);
  expect(numberOf(page, "Page.Foot")).toBe(-1);
});

it("shows what is always there, and else the first state", () => {
  const states = `    Row: 60 high, only in full\n    Hint: text, only in empty`;
  expect(seen(pageOf(`Page: screen\n  List\n${states}`))).toEqual(["Page", "List", "Row"]);
  const both = pageOf(`Page: screen\n  List\n    Head: title\n${states}`);
  expect(seen(both)).toEqual(["Page", "List", "Head"]);
});

it("shows what lies on top only when somebody has to do with it", () => {
  const laid = pageOf(`Page: screen
  Ask: 200 high, over Page
    Topic: field
  Menu: 100 high, over Page`);
  expect(seen(laid)).toEqual(["Page"]);
  const over = (path: string): readonly string[] =>
    seen(layPage(laid.tree, "Page", { ...MEANS, over: path }));
  expect(over("Page.Ask")).toEqual(["Page", "Ask", "Topic"]);
  expect(over("Page.Menu")).toEqual(["Page", "Menu"]);
  expect(insideOf(laid.page, 0)).toEqual([]);
});

it("gives a row that nobody drew no edge, no name and no room", () => {
  const row = (name: string): Laid =>
    pageOf(`Page: screen\n  ${name}: row\n    One: 40 x 40\n    Two: 40 x 40`);
  const looks = (name: string): readonly unknown[] => {
    const { page, part } = row(name);
    const { look, named } = page.cells[1] ?? {};
    return [part.h[1], look?.line, named];
  };
  expect(looks("Row")).toEqual([40, 0, undefined]);
  expect(looks("Row 12")).toEqual([40, 0, undefined]);
  // Somebody has given this one a name, so it was meant.
  expect(looks("Rows")).toEqual([52, 1, "edge"]);
});

it("says on which side of the free room each box stands", () => {
  const laid = pageOf(`Page: screen
  Head: title
  Play: 60 high, middle
  Note: text
  Bar: 50 high, bottom
  Foot: text`);
  expect(kidsOf(laid, 0).map(({ side }) => side)).toEqual([
    ...["start", "middle", "middle", "end", "end"],
  ]);
});

it("knows where the letters of a word are", () => {
  const laid = pageOf(`Page: screen
  Head: title "Settings"
  "Open": link
  "Go": button`);
  // The letters of a title begin at its edge, and those of a link a bit further in.
  expect(pictureOf(laid, 1)).toEqual({ x: 12, y: 12, wide: expect.closeTo(71, 0), high: 26 });
  expect(pictureOf(laid, 2).x).toBe(20);
  // A button is to be seen as a whole.
  expect(pictureOf(laid, 3).wide).toBe(366);
});

it("says when there is no such page", () => {
  const { tree } = pageOf("Page: screen");
  expect(() => layPage(tree, "Home", MEANS)).toThrow('no page is called "Home"');
});
