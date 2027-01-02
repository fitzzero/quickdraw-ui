import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { anyTree } from "#board/drawings";
import { MEANS } from "#board/fixture";
import { layPage, numberOf, rectOf } from "#board/lay";
import { Dice } from "#board/robot";
import type { Asked } from "#lab/address";
import { aloneFor, looksFor, pageSize } from "#lab/alone";
import { filledFor } from "#lab/filled";
import { appOf, type Piece } from "#lab/pieces";
import { statesAsText } from "#lab/text";
import { entryAt, nameIn } from "#bones/address";
import { needs } from "#bones/needs";
import { resolve } from "#bones/resolve";
import { readText } from "#bones/text";
import { type Box, entries, type Tree } from "#bones/tree";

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
it("keeps every address valid when a back end has no page, even with colliding names", () => {
  const back = read(`Api: service
  Login: same as Login
  Email: field
  Email mistake: text "No post gets there", for Email, only in wrong
  More: button "More"
  Menu: over Api, below Api.More
    Leave: button "Leave"
Worker: service
  Api
    More: button "Other"
Login
  In: text "Signed in", only in signed in
  Out: text "Signed out", only in signed out
`);
  const named = read(`All of it: service
  Login: same as Login
Login
  In: text "Signed in"
`);
  const app = appOf({ back, named });
  const piece = app.called("back") as Piece;
  for (const device of DEVICES) {
    const alone = aloneFor(piece, device);
    const looks = looksFor(app, piece, alone);
    expect(looks.map((one) => one.says)).toEqual(["", "signed out", "wrong", "Menu"]);
    expect(() => layPage(alone.tree, alone.name, MEANS)).not.toThrow();
    for (const look of looks) {
      expect(() => filledFor(alone, look, { fields: "filled" })).not.toThrow();
    }
  }
  const colliding = app.called("named") as Piece;
  for (const device of DEVICES) {
    const alone = aloneFor(colliding, device);
    expect(alone.name).not.toBe("All of it");
    const looks = looksFor(app, colliding, alone);
    expect(() => layPage(alone.tree, alone.name, MEANS)).not.toThrow();
    for (const look of looks) {
      expect(() => filledFor(alone, look, { fields: "filled" })).not.toThrow();
    }
  }
});
it("keeps near and inherited at on top-level boxes inheriting over through same", () => {
  const back = read(`Api: service, 400 x 400
  More: button "More"
  Other: button "Other"
Popup: over Api, below Api.More
  Leave: button "Leave"
Copy: same as Popup, below Api.Other
Chain: same as Copy, right of Api.Other
Dialog: over Api, middle
  Close: button "Close"
Second: same as Dialog
Plain
  Info: text "Info"
Beside: same as Plain, right of Api
`);
  const app = appOf({ back });
  const piece = app.called("back") as Piece;
  for (const device of DEVICES) {
    const alone = aloneFor(piece, device);
    const at = (name: string): string => `${alone.name}.${name}`;
    const copy = entryAt(alone.tree, at("Copy"))?.box;
    const chain = entryAt(alone.tree, at("Chain"))?.box;
    const second = entryAt(alone.tree, at("Second"))?.box;
    const beside = entryAt(alone.tree, at("Beside"))?.box;
    expect(copy?.near).toEqual([{ side: "below", to: at("Api.Other") }]);
    expect(copy?.at).toBeUndefined();
    expect(chain?.near).toEqual([{ side: "right of", to: at("Api.Other") }]);
    expect(chain?.at).toBeUndefined();
    expect(second?.at).toBeUndefined();
    expect(beside?.near).toBeUndefined();
    expect(beside?.at).toBe("top");

    const rectFor = (open: string, box: string) => {
      const laid = layPage(alone.tree, alone.name, { ...MEANS, over: at(open) });
      const idx = numberOf(laid.page, at(box));
      expect(idx).toBeDefined();
      return rectOf(laid.part, idx as number);
    };
    const other = rectFor("Copy", "Api.Other");
    const copyRect = rectFor("Copy", "Copy");
    const popupRect = rectFor("Popup", "Popup");
    expect(copyRect.y).toBeGreaterThanOrEqual(other.y + other.high);
    expect(copyRect.y).toBeGreaterThan(popupRect.y);

    const dialogRect = rectFor("Dialog", "Dialog");
    const secondRect = rectFor("Second", "Second");
    expect(dialogRect.y).toBeGreaterThan(100);
    expect(secondRect.y).toBe(dialogRect.y);
  }

  const states = statesAsText({ back }, "back");
  const stateBy = (says: string): string => {
    const found = states.find((one) => one.says === says);
    expect(found, says).toBeDefined();
    return (found as { readonly text: string }).text;
  };
  expect(stateBy("Copy")).toContain("\n  Copy: over Api, below Other\n");
  expect(stateBy("Chain")).toContain("\n  Chain: over Api, right of Other\n");
  expect(stateBy("Second")).toContain("\n  Second: over Api, middle\n");
  expect(stateBy("Copy")).toContain("\n  Beside: top\n");
  for (const { says, text } of states) {
    expect(readText(text).wrong, says).toEqual([]);
  }
});
it("handles random backend-only drawings without throwing", () => {
  const toService = (box: Box): Box => ({
    ...box,
    ...(box.kind === "screen" && { kind: "service" as const }),
    ...(box.inside && { inside: box.inside.map(toService) }),
  });
  let sameName = 0;
  for (let seed = 0; seed < 100; seed++) {
    const raw = anyTree(new Dice(seed), seed);
    const boxes = raw.boxes.map(toService);
    if (!boxes.some(({ kind }) => kind === "service") && boxes[0]) {
      boxes[0] = { ...boxes[0], kind: "service" };
    }
    const { tree } = resolve({ ...raw, boxes });
    sameName += entries(tree).filter(
      ({ box }) => box.same !== undefined && box.name === nameIn(box.same),
    ).length;
    const app = appOf({ back: tree });
    for (const piece of app.pieces) {
      for (const device of DEVICES) {
        const alone = aloneFor(piece, device);
        const looks = looksFor(app, piece, alone);
        layPage(alone.tree, alone.name, MEANS);
        for (const look of looks) {
          filledFor(alone, look, { fields: "filled" });
        }
      }
    }
  }
  expect(sameName).toBeGreaterThan(20);
});
