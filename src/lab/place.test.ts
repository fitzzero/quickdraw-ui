import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { aloneFor, type Device } from "#lab/alone";
import { filledFor } from "#lab/filled";
import { appOf, type Piece } from "#lab/pieces";
import { boxOn, type Place, placesOf } from "#lab/place";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { write } from "#twin/write";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const DEVICES = ["desk", "phone"] as const;
function places(tree: Tree, name: string, device: Device): readonly Place[] {
  const piece = appOf({ app: tree }).pieces.find((one) => one.name === name) as Piece;
  return [...placesOf(aloneFor(piece, device), device)];
}
const boxAt = ({ tree, page, at }: Place) => boxOn(prepare(tree, page, bones), at);

const SHOP = read(`Shop: screen, 1000 x 700
  Side: same as Home.Side, 240 wide
Home: screen, 1000 x 700, row
  Side: 200 wide
    You: only in signed in
      Who: text "Ada"
    Nobody: only in signed out
      Go: button "Sign in"
  Main: rest
    Card: same as Card
    Rows: rest, scrolls
      Row: many
        Card: same as Card
        Star: picture
Home phone: screen, 390 x 844
  Card: same as Card
  Drawer: over Home phone, left
    Side: same as Home.Side
Sign in: screen
  Go: same as Home.Side.Nobody.Go
  Star: same as Home.Main.Rows.Row.Star
Card: row
  Who: text "Ada"
Loose: text "Nobody shows this one"
`);
it("knows where one sees a part on each device, and has a page for one that nobody shows there", () => {
  const says = (name: string): readonly string[] =>
    DEVICES.map((device) =>
      places(SHOP, name, device)
        .map(({ page, at }) => `${at} on ${page}`)
        .join(", "),
    );
  // First where it's written, if that's such a page.
  expect(says("Side")).toEqual([
    "Home.Side on Home, Shop.Side on Shop, Page.Side on Page",
    "Home phone.Drawer.Side on Home phone, Page.Side on Page",
  ]);
  expect(says("Card")).toEqual([
    "Home.Main.Card on Home, Home.Main.Rows.Row.Card on Home, Page.Card on Page",
    "Home phone.Card on Home phone, Page.Card on Page",
  ]);
  expect(says("Loose")).toEqual(["Page.Loose on Page", "Page.Loose on Page"]);
});
it("knows what has to be open for that, and in which state all of it is", () => {
  const [first] = places(SHOP, "Go", "phone");
  expect(first?.at).toBe("Home phone.Drawer.Side.Nobody.Go");
  expect(first?.open).toEqual(["Home phone.Drawer"]);
  expect([...(first?.states ?? [])]).toEqual([["Home.Side", { is: "signed out" }]]);
});
it("says whether a box is as high as its words, or as somebody has drawn it", () => {
  const page = prepare(
    read(`Home: screen, row
  Side: 200 wide
    Bar: row
    Words: text
    Rest: rest
    Low: 40 high
  Rows
    Row: many
      Name: text
`),
    "Home",
    bones,
  );
  const isHeld = (at: string) => boxOn(page, `Home.${at}`)?.isHeld;
  expect(["Side", "Side.Bar", "Side.Rest", "Side.Low"].map(isHeld)).toEqual([
    ...[true, true, true, true],
  ]);
  expect(["Side.Words", "Rows.Row", "Rows.Row.Name"].map(isHeld)).toEqual([false, false, false]);
  expect(isHeld("Side.Nothing")).toBeUndefined();
});
it("finds each part of a whole app wherever one sees it", () => {
  const app = appOf({ app: read(readFileSync("src/board/app.txt", "utf8")), shop: SHOP });
  let count = 0;
  for (const piece of app.pieces.filter((one) => one.isPart)) {
    for (const device of DEVICES) {
      for (const place of placesOf(aloneFor(piece, device), device)) {
        const { tree, page, at } = place;
        const { body } = write(filledFor({ tree, name: page }, place, { fields: "empty" }), bones);
        const all = [...body.matchAll(/class="([^"]*)"/g)].flatMap(([, names = ""]) =>
          names.split(" "),
        );
        expect(all, `${at} on ${page}`).toContain(`b${boxAt(place)?.id}`);
        count += 1;
      }
    }
  }
  expect(count).toBeGreaterThan(100);
});
