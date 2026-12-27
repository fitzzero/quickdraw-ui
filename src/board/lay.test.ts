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
import { change } from "#bones/change";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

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
  // A part of a back end has no screen, so it's as high as what is in it, and at least 200 wide.
  expect(rectAt(pageOf("API: service, 300 wide\n  Who: 60 high"), "API").high).toBe(88);
  expect(rectAt(pageOf("API: service"), "API").wide).toBe(200);
  const longName = "Customer authentication and billing: service";
  expect(rectAt(pageOf(longName), "Customer authentication and billing").wide).toBeGreaterThan(240);
  expect(
    rectAt(pageOf(`${longName}\n  Key: 60 high`), "Customer authentication and billing").wide,
  ).toBeGreaterThan(240);
  expect(
    rectAt(pageOf("API: service\n  Row: row\n    One: 140 wide\n    Two: 140 wide"), "API").wide,
  ).toBeGreaterThan(300);
});

it("is as big as the page that it shows", () => {
  const { tree } = readText(`Desk: screen, 640 x 400
  Head: 40 high
Again: same as Desk
Narrow: same as Desk, 200 wide
Head only: same as Desk.Head
`);
  const sizeOf = (name: string): readonly number[] => {
    const { wide, high } = rectAt(layPage(tree, name, MEANS), name);
    return [wide, high];
  };
  expect(["Again", "Narrow", "Head only"].map(sizeOf)).toEqual([
    [640, 400],
    [200, 400],
    [390, 40],
  ]);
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

it("shows the first state, also beside what is always there", () => {
  const states = `    Row: 60 high, only in full\n    Hint: text, only in empty`;
  expect(seen(pageOf(`Page: screen\n  List\n${states}`))).toEqual(["Page", "List", "Row"]);
  const both = pageOf(`Page: screen\n  List\n    Head: title\n${states}`);
  expect(seen(both)).toEqual(["Page", "List", "Head", "Row"]);
});

it("shows an example like any other words, and it takes as much room", () => {
  const page = (words: string): Laid =>
    pageOf(`Page: screen, 390 x 844
  Row: row
    Who: text ${words}
    Role: text "Warden"
  Save: button ${words}`);
  const [example, fixed] = [page('"Ada", example'), page('"Ada"')];
  expect(example.part.words).toEqual(["", "", "Ada", "Warden", "Ada"]);
  const { words, x, y, w, h } = fixed.part;
  expect(example.part).toMatchObject({ words, x, y, w, h });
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

it("shows a menu at its button, and wherever somebody puts that", () => {
  const page = (rows: string): string => `Home: screen, 390 x 844
  Bar: row, 60 high
    Title: title "Home", rest
    More: button "More"
  List: rest
${rows}  Menu: 200 wide, over Home, below More, right
    Out: button "Log out"
`;
  const { tree } = readText(page(""));
  const menuIn = (one: Tree, path = "Home.Bar.More"): void => {
    const laid = layPage(one, "Home", { ...MEANS, over: "Home.Menu" });
    const [button, menu] = [rectAt(laid, path), rectAt(laid, "Home.Menu")];
    expect(seen(laid)).toContain("Out");
    expect(menu.y).toBeCloseTo(button.y + button.high + 6);
    // It never leaves the page, so it comes in from its edge.
    expect(menu.x).toBeCloseTo(Math.max(8, button.x + button.wide - 200));
  };
  menuIn(tree);
  const { tree: moved } = change(tree, [{ do: "move", box: "Home.Bar.More", into: "Home.List" }]);
  menuIn(moved, "Home.List.More");
  // One of many is a box like any other here, and so is what stands in it.
  menuIn(
    readText(page("    Row: row, many\n      Dots: button\n").replace("below More", "below Dots"))
      .tree,
    "Home.List.Row.Dots",
  );
});

it("shows a menu with the dialog that its button is in, and also without its button", () => {
  const { tree } = readText(`Home: screen, 390 x 844
  List
    Row: 60 high, only in filled
    Hint: text, only in empty
      More: button
  Ask: 300 x 200, over Home, middle
    Kind: button
  Kinds: over Home, below Kind
    One: button
  Menu: 100 x 80, over Home, below List.Row
  Odd: 100 x 80, over Home, below Hint.More
`);
  const lay = (over: string): Laid => layPage(tree, "Home", { ...MEANS, over });
  expect(seen(lay("Home.Kinds"))).toEqual(["Home", "List", "Row", "Ask", "Kind", "Kinds", "One"]);
  expect(seen(lay("Home.Ask"))).not.toContain("Kinds");
  const row = rectAt(lay("Home.Menu"), "Home.List.Row");
  expect(rectAt(lay("Home.Menu"), "Home.Menu")).toMatchObject({ x: row.x, y: row.y + 60 + 6 });
  // Its button is in another state. Then it lies at an edge, and one can still select it.
  const odd = lay("Home.Odd");
  expect(odd.part.away.size).toBe(0);
  expect(rectAt(odd, "Home.Odd")).toMatchObject({ wide: 100, high: 80, y: 844 - 80 - 8 });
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
