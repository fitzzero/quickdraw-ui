import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import type { Asked } from "#lab/address";
import { aloneFor, looksFor, pageSize } from "#lab/alone";
import { appOf, type Piece } from "#lab/pieces";
import { entryAt } from "#bones/address";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { needs } from "#bones/needs";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const pieceOf = (tree: Tree, name: string): Piece =>
  appOf({ app: tree }).pieces.find((one) => one.name === name) as Piece;
const DEVICES = ["desk", "phone"] as const satisfies readonly Asked["device"][];

const SHOP = `Home: screen, 1000 x 700, row
  Side: 200 wide
    Go: button
Shop: screen, 1000 x 700
  Side: same as Home.Side, 240 wide
Shop phone: screen, 360 x 700
  Side: same as Home.Side
`;
it("shows a page as large as somebody has drawn it, and one for a desk alone in the width of a phone", () => {
  const sizes = (text: string, name: string): readonly unknown[] =>
    DEVICES.map((device) => pageSize(aloneFor(pieceOf(read(text), name), device), device));
  const [desk, phone] = [
    { wide: 1280, high: 800 },
    { wide: 390, high: 844 },
  ];
  expect(sizes(SHOP, "Shop")).toEqual([
    { wide: 1000, high: 700 },
    { wide: 360, high: 700 },
  ]);
  expect(sizes("Wide: screen, 1280 x 800\n", "Wide")).toEqual([desk, phone]);
  expect(sizes("Any: screen\n", "Any")).toEqual([desk, phone]);
  expect(sizes(SHOP, "Side")).toEqual([undefined, undefined]);
});
it("takes a part out of its page for that, but not its addresses, by which a look knows them", () => {
  const tree = read(`Home: screen
  List: rest, scrolls
    Row: row, many, 60 high
      Who: text
      Go: button
Shop: screen
  One: same as Home.List.Row
`);
  const { tree: own, name } = aloneFor(pieceOf(tree, "Row"), "desk");
  expect(name).toBe("Row");
  // By itself, it's one row and not a list.
  const page = needs(own, name);
  expect(page.group).toBe("part");
  expect(page.inside.map(({ entry }) => entry.path)).toEqual([
    ...["Home.List.Row.Who", "Home.List.Row.Go"],
  ]);
  expect(entryAt(own, "Home.List.Row")).toEqual(entryAt(tree, "Home.List.Row"));
});
it("leaves the looks of a part to the part, also on the page on which it's written", () => {
  const app = appOf({
    app: read(`Home: screen
  Side: 200 wide
    Me
      Name: button "Ada", only in signed in
      "Sign in": link, only in signed out
  List
    Row: link, many, only in filled
    None: text, only in empty
Shop: screen
  Side: same as Home.Side
`),
  });
  const says = (name: string): readonly string[] => {
    const piece = app.called(name) as Piece;
    return looksFor(app, piece, aloneFor(piece, "desk")).map((one) => one.says);
  };
  expect(["Home", "Shop", "Side"].map(says)).toEqual([["", "empty"], [""], ["", "signed out"]]);
});
it("can show each part and each page of a whole app by itself", () => {
  const app = appOf({ app: read(readFileSync("src/board/app.txt", "utf8")) });
  for (const piece of app.pieces) {
    for (const device of DEVICES) {
      const { tree, name } = aloneFor(piece, device);
      expect(() => layPage(tree, name, MEANS)).not.toThrow();
    }
  }
});
