import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { find } from "#bones/address";
import { type Needed, needs } from "#bones/needs";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { type Step, stepsFrom } from "#twin/steps";

const treeOf = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const SHOP = treeOf(`Shop: screen, 390 x 844
  Head: row
    Menu: button
    Cart: button
  Goods: rest, scrolls
    Item: 72 high, many
      Buy: button
  Save: button
  Refresh: button
  Rename: button "Give new names"
  Places: over Shop, left
    Home: link
    Out: button
  Sure: over Shop, middle
    Question: title
    Yes: button
    No: button

Shop phone: screen, 390 x 844
  Goods: same as Shop.Goods, rest
  Again: same as Shop.Sure, over Shop phone, middle
  Direct: button

Cart page: screen, 390 x 844
  Back: button
  Paid: over Cart page, bottom

Cart page phone: screen, 390 x 844

Store: service
  Orders: database

Menu -> Shop.Places: opens
Shop.Cart -> Cart page: goes there
Item -> Cart page: goes there
Buy -> Shop.Sure: asks
Save -> Orders: writes to
Refresh -> Shop: loads it afresh
Rename -> Shop.Goods: turns them into fields
Shop.Places.Home -> Shop: goes there
Out -> Shop.Places: closes
Shop.Sure.Yes -> Cart page.Paid: goes there and says it
Shop.Sure.No -> Shop.Sure: macht das wieder zu
Direct -> Cart page: goes there
Shop -> Cart page: by itself, after a while
`);
/** `at` is where it stands, when that's something used again. */
const press = (screen: string, path: string, at?: string): readonly Step[] => {
  const from = find(SHOP, path);
  return stepsFrom(SHOP, screen, from, at ?? from.path);
};

it("goes to a page, and opens what lies on top", () => {
  expect(press("Shop", "Shop.Head.Menu")).toEqual([{ does: "show", key: "Places" }]);
  expect(press("Shop", "Shop.Head.Cart")).toEqual([{ does: "go", screen: "Cart page" }]);
  // What lies on top of another page comes along with that.
  expect(press("Shop", "Shop.Sure.Yes")).toEqual([
    { does: "go", screen: "Cart page", key: "Paid" },
  ]);
});

it("closes what somebody presses in when the arrow leads to that, in any language, or to its own page", () => {
  expect(press("Shop", "Shop.Places.Out")).toEqual([{ does: "hide", key: "Places" }]);
  expect(press("Shop", "Shop.Sure.No")).toEqual([{ does: "hide", key: "Sure" }]);
  expect(press("Shop", "Shop.Places.Home")).toEqual([{ does: "hide", key: "Places" }]);
  // Whoever is on that page already stays there.
  expect(press("Shop", "Shop.Refresh")).toEqual([]);
});

it("says what a drawing can't do alone, with the words that one has pressed", () => {
  expect(press("Shop", "Shop.Save")).toEqual([{ does: "say", says: "Save writes to Orders" }]);
  expect(press("Shop", "Shop.Rename")).toEqual([
    { does: "say", says: '"Give new names" turns them into fields' },
  ]);
});

it("does nothing without an arrow, or when the arrow is about a whole page", () => {
  expect(press("Shop", "Cart page.Back")).toEqual([]);
  expect(press("Shop", "Shop")).toEqual([]);
});

it("opens what stands at a box, also when nobody has drawn an arrow for that", () => {
  const tree = treeOf(`Home: screen
  Bar: row
    More: button
    Sort: button
    Help: button
  Item: row, many
    Dots: button
  Menu: over Home, below More, right
    Out: button
  Item menu: over Home, below Dots
  Orders: over Home, below Sort
  Side: over Home, left
  Hint: over Home, in front of Help

Home phone: screen
  Bar: same as Home.Bar
  Menu: same as Home.Menu

Sort -> Side: opens
`);
  const pressIn = (screen: string, path: string): readonly Step[] =>
    stepsFrom(tree, screen, find(tree, path));
  expect(pressIn("Home", "Home.Bar.More")).toEqual([{ does: "show", key: "Menu" }]);
  expect(pressIn("Home", "Home.Item.Dots")).toEqual([{ does: "show", key: "Item menu" }]);
  expect(pressIn("Home phone", "Home.Bar.More")).toEqual([{ does: "show", key: "Menu" }]);
  // An arrow says more. And what only lies in front of a box doesn't belong to it.
  expect(pressIn("Home", "Home.Bar.Sort")).toEqual([{ does: "show", key: "Side" }]);
  expect(pressIn("Home", "Home.Bar.Help")).toEqual([]);
  expect(pressIn("Home", "Home.Menu.Out")).toEqual([]);
});

it("finds what a part means on the page for a phone, although its arrows are written for a desk", () => {
  const goods = "Shop phone.Goods";
  // This page has the same question itself, so nobody has to go to the other one for it.
  expect(
    press("Shop phone", "Shop.Goods.Item.Buy", `${goods}/Shop.Goods.Item/0/Shop.Goods.Item.Buy`),
  ).toEqual([{ does: "show", key: "Again" }]);
  expect(press("Shop phone", "Shop.Sure.No", "Shop phone.Again/Shop.Sure.No")).toEqual([
    { does: "hide", key: "Again" },
  ]);
  // There are two of that page as well.
  expect(press("Shop phone", "Shop.Goods.Item", `${goods}/Shop.Goods.Item/0`)).toEqual([
    { does: "go", screen: "Cart page phone" },
  ]);
  // But an arrow that somebody has drawn on this very page leads to where it leads.
  expect(press("Shop phone", "Shop phone.Direct")).toEqual([{ does: "go", screen: "Cart page" }]);
});

it("means the page that one is on, when a part brings its arrow along", () => {
  const page = (name: string, more = ""): string => `${name}: screen
  Bar: same as Bar
${more}`;
  const menu = (name: string): string => `  Menu: over ${name}, right
    Out: button
`;
  const tree = treeOf(`${page("Home", menu("Home"))}
${page("Shop", menu("Shop"))}
${page("Cart")}
Paid: screen
  Search: field
Bar: row
  More: button
  Find: field
  Next: button

Bar.More -> Home.Menu: opens
Bar.Next -> Bar.Find: marks it
Paid.Search -> Bar.Find: does the same
`);
  const pressIn = (screen: string, path: string): readonly Step[] =>
    stepsFrom(tree, screen, find(tree, path), `${screen}.Bar/${path}`);
  expect(pressIn("Home", "Bar.More")).toEqual([{ does: "show", key: "Menu" }]);
  expect(pressIn("Shop", "Bar.More")).toEqual([{ does: "show", key: "Menu" }]);
  // This one has no menu of its own.
  expect(pressIn("Cart", "Bar.More")).toEqual([{ does: "go", screen: "Home", key: "Menu" }]);
  // What stands in the part itself is here, or else on the first page that shows it.
  expect(pressIn("Shop", "Bar.Next")).toEqual([{ does: "say", says: "Next marks it" }]);
  expect(stepsFrom(tree, "Paid", find(tree, "Paid.Search"))).toEqual([
    { does: "go", screen: "Home" },
  ]);
});

it("opens what lies on top when the arrow leads to something in it, also where that shows other parts", () => {
  const tree = treeOf(`Home: screen
  Go: button
  Menu: same as Menu, over Home
Menu
  Face: same as Face
Face: picture

Go -> Menu.Face: shows it
`);
  expect(stepsFrom(tree, "Home", find(tree, "Home.Go"))).toEqual([{ does: "show", key: "Menu" }]);
});

it("opens the menu of the page for a phone, as it does on a page for a desk", () => {
  const page = (name: string, inside: string): string => `${name}: screen
${inside}  Menu: over ${name}, right
    Out: button
`;
  const tree = treeOf(`${page("Home", "  Bar\n    More: button\n")}
Home phone: screen
  Bar: same as Home.Bar

${page("Shop", "")}
${page("Shop phone", "")}
Home.More -> Shop.Menu: opens
`);
  const more = find(tree, "Home.Bar.More");
  expect(stepsFrom(tree, "Home", more)).toEqual([{ does: "go", screen: "Shop", key: "Menu" }]);
  expect(stepsFrom(tree, "Home phone", more, "Home phone.Bar/Home.Bar.More")).toEqual([
    { does: "go", screen: "Shop phone", key: "Menu" },
  ]);
});

it("doesn't take a page for that of a phone, only because it has one word more", () => {
  const tree = treeOf(`Sign in: screen
  Name: field

Sign in required: screen
  Side: same as Home.Side

Home: screen
  Side
    Go: button

Home.Side.Go -> Sign in: goes there
`);
  const go = find(tree, "Home.Side.Go");
  expect(stepsFrom(tree, "Sign in required", go, "Sign in required.Side/Home.Side.Go")).toEqual([
    { does: "go", screen: "Sign in" },
  ]);
});

it("follows every arrow of a whole app, and leads nowhere that isn't there", () => {
  const app = treeOf(readFileSync(new URL("../board/app.txt", import.meta.url), "utf8"));
  const seen = new Map<string, number>();
  for (const { name, kind } of app.boxes) {
    const walk = (list: readonly Needed[], home: string): void => {
      for (const { entry, inside, group } of list) {
        for (const step of stepsFrom(app, name, entry, home + entry.path)) {
          seen.set(step.does, (seen.get(step.does) ?? 0) + 1);
          if (step.does === "go") {
            expect(app.boxes.map((box) => box.name)).toContain(step.screen);
            // Whoever is on a phone stays on one, as far as there is a page for that.
            const isPhone = name.endsWith(" phone");
            const hasPhone = app.boxes.some((box) => box.name === `${step.screen} phone`);
            const isOwn = entry.path.startsWith(`${name}.`);
            expect(isPhone && hasPhone && !isOwn, `${entry.path} on ${name}`).toBe(false);
          }
        }
        walk(inside, group === undefined ? home : `${home}${entry.path}/`);
      }
    };
    if (kind === "screen") {
      walk(needs(app, name).inside, "");
    }
  }
  expect(Object.fromEntries(seen)).toMatchObject({
    go: expect.any(Number),
    show: expect.any(Number),
  });
  expect(seen.get("go")).toBeGreaterThan(50);
  expect(seen.get("show")).toBeGreaterThan(10);
});
