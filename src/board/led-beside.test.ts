// What becomes of all other presses once several boxes show one part. None of them leads elsewhere, so a box stays as it is when one would.
import { expect, it, vi } from "vitest";
import { alikeTo, showThere } from "#board/alike";
import { copiesOf } from "#board/copy-of";
import { oddTree, withFields, withSame } from "#board/drawings";
import { canLift, lift } from "#board/lift";
import { liftAll } from "#board/lift-all";
import { othersIn } from "#board/presses";
import { Dice } from "#board/robot";
import { change } from "#bones/change";
import { readText } from "#bones/text";
import { entries, type Tree } from "#bones/tree";

vi.setConfig({ testTimeout: 60_000 });

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
/** The presses that do something else. One without an arrow can have got that of the others. */
const elsewhere = (before: Tree, after: Tree): readonly unknown[] =>
  othersIn(before, after).filter(({ was }) => was !== undefined);
interface Shown {
  /** Those that show the part now, by their address. */
  readonly all: readonly string[];
  readonly others: readonly unknown[];
}
/** Makes a part out of this box, and lets all that the board offers show it as well. */
function shown(tree: Tree, path: string): Shown {
  const { changes = [], part = "" } = lift(tree, path) ?? {};
  const middle = change(tree, changes).tree;
  const all = alikeTo(middle, part).map((one) => ({ path: one.path, part }));
  const { tree: next, wrong } = change(middle, showThere(middle, all).changes);
  expect(wrong).toEqual([]);
  return { all: all.map((one) => one.path), others: elsewhere(middle, next) };
}

const CARD = `  Card: row
    Who: text "Ada"
    More: button
`;
const page = (name: string, inside = CARD): string => `${name}: screen\n  Go: button\n${inside}`;
const menu = (on: string, name: string): string => `  ${name}: over ${on}, right
    Edit: button
    Close: button
`;
it.each<[what: string, text: string, path: string, show: readonly string[]]>([
  [
    "an arrow leads to the same card on another page",
    `${page("Home")}${page("Shop")}${page("Cart")}\nHome.Go -> Shop.Card\n`,
    "Home.Card",
    ["Cart.Card"],
  ],
  [
    "it leads there from the page that would show the part then",
    `${page("Home")}${page("Shop")}${page("Cart")}\nHome.Go -> Shop.Card\n`,
    "Shop.Card",
    ["Cart.Card"],
  ],
  [
    "it begins in the card itself",
    `${page("Home")}${page("Shop")}${page("Cart")}\nHome.More -> Shop.Card\n`,
    "Home.Card",
    ["Cart.Card"],
  ],
  [
    "it leads into the card from a page without one, and another page would come first",
    `${page("Home")}${page("Shop")}${page("Cart")}Pay: screen\n  Go: button\n\nPay.Go -> Shop.More\n`,
    "Shop.Card",
    ["Cart.Card"],
  ],
  [
    "the part leads to a list on a page that shows the part only then, and each page has such a list",
    `${page("Home", `${CARD}  List\n`)}${page("Shop", `${CARD}  List\n`)}${page("Cart")}\nHome.More -> Shop.List\n`,
    "Home.Card",
    ["Cart.Card"],
  ],
  [
    "two pages open the dialog of each other",
    `${page("Home", menu("Home", "Sure"))}${page("Shop", menu("Shop", "Sure"))}\nHome.Go -> Shop.Sure\nShop.Go -> Home.Sure\n`,
    "Home.Sure",
    [],
  ],
  [
    "two menus on one page each have a button that closes them",
    `${page("Home", menu("Home", "First") + menu("Home", "Second"))}\nFirst.Close -> First: closes\nSecond.Close -> Second: closes\n`,
    "Home.First",
    [],
  ],
  [
    "two rows on one page each open a menu of their own",
    `${page("Home", ["Ada", "Ben"].map((name) => `  ${name}: row\n    More: button\n    Menu: over Home.${name}\n      Out: button\n`).join(""))}\nAda.More -> Ada.Menu: opens\nBen.More -> Ben.Menu: opens\n`,
    "Home.Ada",
    [],
  ],
  [
    "a button opens the menu in which the card stands, to show what is in there",
    `${page("Home")}${page("Shop", `  Top: over Shop, right\n${CARD.replace(/^/gm, "  ").trimEnd()}\n`)}\nShop.Go -> Shop.Top.Card.Who: shows it\n`,
    "Home.Card",
    [],
  ],
  [
    "a face in there leads to two pages, and here the other one comes first",
    `${page("Home", "  Card\n    Who: same as Face\n")}${page("Shop", "  Card\n    Who: same as Face\n")}Cart: screen\nPay: screen\nFace\n\nHome.Who -> Cart\nFace -> Pay\nShop.Who -> Cart\n`,
    "Home.Card",
    [],
  ],
  [
    "the card stands in a service, and a press says what it leads to in there",
    `${page("Home")}${page("Shop", `  Server: service\n${CARD.replace(/^/gm, "  ").trimEnd()}\n`)}\nShop.Go -> Shop.Server.Card.Who\n`,
    "Home.Card",
    [],
  ],
  [
    "a phone page repeats the part and would lead to another phone page once its desk page shows it",
    `${page("Shop")}${page("Home")}${page("Home phone", "  Card: same as Shop.Card\n")}${page("Pay")}${page("Cart", "")}${page("Cart phone", "")}\nShop.More -> Cart\n`,
    "Shop.Card",
    ["Pay.Card"],
  ],
  [
    "a lent box brings an arrow that lands inside a card on top by name alone",
    `${page("Chats", `  Top: over Chats, right\n${CARD.replace(/^/gm, "  ").trimEnd()}\n`)}${page("Pay", `  Top: over Pay, right\n${CARD.replace(/^/gm, "  ").trimEnd()}\n  Lent: same as Shop.Top.Card\n`)}${page("Shop", `  Top: over Shop, right\n${CARD.replace(/^/gm, "  ").trimEnd()}\n`)}\nShop.Top.Card.Who -> Shop.Top.Card.More: marks\nShop.Top.Card.Who -> Pay.Lent: opens\n`,
    "Chats.Top.Card",
    [],
  ],
  [
    "a phone page repeats the part and its arrow to a top-level part would stay on the phone page once its desk page shows it",
    `Part\n  Box: text "Hi"\n${page("Shop")}${page("Home", `${CARD}  Show: same as Part\n`)}${page("Home phone", "  Card: same as Shop.Card\n")}${page("Pay")}\nShop.More -> Part.Box: opens\n`,
    "Shop.Card",
    ["Pay.Card"],
  ],
  [
    "a phone page repeats the part and its paired top-level part would redirect it to another phone page",
    `Home\n${CARD}${page("Shop")}${page("Home phone", "  Card: same as Shop.Card\n")}${page("Pay")}${page("Cart", "")}${page("Cart phone", "")}\nShop.More -> Cart\n`,
    "Shop.Card",
    ["Pay.Card"],
  ],
  [
    "a brought phone-page arrow lands inside another page's card while the phone page has its own card on top",
    `Home: screen\n  Btn: button\nHome phone: screen\n  Btn: same as Home.Btn\n  Card: row, over Home phone, right\n    Who: text "Ada"\n    More: button\nShop: screen\n  Card: row\n    Who: text "Ben"\n    More: button\nShop phone: screen\n${CARD}\nHome.Btn -> Shop.Card.More: opens\n`,
    "Home phone.Card",
    [],
  ],
  [
    "a brought phone-page arrow lands inside the lifted card while the phone page has a look-alike card on top",
    `Home: screen\n  Btn: button\nHome phone: screen\n  Btn: same as Home.Btn\n  Card: row, over Home phone, right\n    Who: text "Ada"\n    More: button\nShop: screen\n  Card: row\n    Who: text "Ben"\n    More: button\nShop phone: screen\n${CARD}\nHome.Btn -> Shop.Card.More: opens\n`,
    "Shop phone.Card",
    [],
  ],
])("leaves a box as it is when %s", (_, text, path, show) => {
  const { all, others } = shown(read(text), path);
  expect(others).toEqual([]);
  expect(all).toEqual(show);
});

it("still lets all others show it: an arrow can lead to them, and a button can open them on its own page", () => {
  const text = `${page("Home", CARD + menu("Home", "Sure"))}${page("Shop", CARD + menu("Shop", "Sure"))}Cart: screen
  Go: button

Home.Go -> Home.Sure: opens
Shop.Go -> Shop.Sure: opens
Home.Close -> Home.Sure: closes
Shop.Close -> Shop.Sure: closes
Cart.Go -> Shop.Card
`;
  expect(shown(read(text), "Home.Sure")).toEqual({ all: ["Shop.Sure"], others: [] });
  expect(shown(read(text), "Home.Card")).toEqual({ all: ["Shop.Card"], others: [] });
});

it("makes a part of its own for the second of two menus that each close themselves", () => {
  const tree = read(
    `${page("Home", menu("Home", "First") + menu("Home", "Second"))}\nFirst.Close -> First: closes\nSecond.Close -> Second: closes\n`,
  );
  const { changes, made } = liftAll(tree, ["Home.First", "Home.Second"]);
  expect(made.map(({ part }) => part)).toEqual(["First", "Second"]);
  expect(elsewhere(tree, change(tree, changes).tree)).toEqual([]);
});

// Once, a press led elsewhere in each of these random drawings. Here they are with all boxes gone that don't matter.
it.each<[seed: number, text: string, path: string]>([
  [
    2351,
    `Home
  Hint
    List
Home 2: screen
  Column: files
    Hint
      List
  Home: button

Home 2.Home -> Home 2.Hint.List: does 5
`,
    "Home.Hint",
  ],
  [
    2846,
    `Home: screen
  Page
    Column
      Page
    Row
    Same: same as Same 1
Home 2: screen
  Page
    Column
      Page
    Row
    Same: same as Same 1
Same 1: same as Home.Page.Column.Page

Home.Page.Same -> Home.Page.Row: does 6
Home.Page.Column.Page -> Home.Page.Row: does 7
Home 2.Page.Same -> Home 2.Page.Row: does 6
`,
    "Home.Page",
  ],
  [
    3187,
    `Home
  Hint
    Box
      List
Home 2: screen
  Hint
    Head: button
    Box
      List
Part
  Column: same as Home.Hint.Box

Home 2.Hint.Head -> Part.Column: does 1
`,
    "Home.Hint.Box",
  ],
  [
    2597,
    `Chats: screen
  Top: over Chats, right
    Card: row
      Who: text "Ada"
      More: button
Pay: screen
  Top: over Pay, right
    Card: row
      Who: text "Ada"
      More: button
  Lent: same as Shop.Top.Card
Shop: screen
  Top: over Shop, right
    Card: row
      Who: text "Ada"
      More: button

Shop.Top.Card.Who -> Shop.Top.Card.More: marks
Shop.Top.Card.Who -> Pay.Lent: opens
`,
    "Chats.Top.Card",
  ],
])("lets every press lead where it led before, in what is left of drawing %i", (_, text, path) => {
  expect(shown(read(text), path).others).toEqual([]);
});
it.each([2351, 2846, 3187, 3229, 7879, 9953])(
  "does the same in the whole of drawing %i",
  (seed) => {
    const dice = new Dice(seed);
    const odd = withSame(dice, oddTree(dice));
    let tree = seed % 2 === 0 ? odd : withFields(dice, odd);
    const large = entries(tree).filter(
      ({ path, box }) => canLift(tree, path) && (box.inside?.length ?? 0) > 1,
    );
    const { path } = dice.pick(large);
    for (const { name } of tree.boxes.slice(0, 2)) {
      tree = change(tree, copiesOf(tree, [name]).changes).tree;
    }
    expect(shown(tree, path).others).toEqual([]);
  },
);

/** Pages as people draw them: each has the same card or menu once or twice, and arrows lead to pages, to those cards, and into them. */
function anyPages(dice: Dice): readonly [tree: Tree, path: string] {
  const names = dice.shuffle(["Home", "Shop", "Cart", "Pay"]).slice(0, 2 + dice.below(3));
  const what = dice.pick(["card", "menu", "card with a menu"]);
  const boxAt = (on: string, name: string): string => {
    const inside = `    Menu: over ${on}.${name}\n      Out: button\n`;
    return what === "menu"
      ? menu(on, name)
      : `${CARD.replace("Card", name)}${what === "card" ? "" : inside}`;
  };
  const cards = names.flatMap((on) =>
    dice.below(4) === 0
      ? [[on, "Card"] as const, [on, "Card 2"] as const]
      : [[on, "Card"] as const],
  );
  const pages = names.map((name) =>
    page(name, cards.flatMap(([on, one]) => (on === name ? [boxAt(on, one)] : [])).join("")),
  );
  const inside = { card: ["Who", "More"], menu: ["Edit", "Close"] };
  const any = (): string => {
    const [on, name] = dice.pick(cards);
    const own = dice.pick(["", ...(what === "menu" ? inside.menu : inside.card)]);
    return `${on}.${name}${own === "" ? "" : `.${own}`}`;
  };
  const goes = names.flatMap((name) =>
    dice.below(4) === 0
      ? []
      : [`${name}.Go -> ${dice.below(2) === 0 ? dice.pick(names) : any()}: opens`],
  );
  const hasOwn = dice.below(2) === 0;
  const own = cards.flatMap(([on, name]) => {
    const one = `${on}.${name}`;
    const all = { card: `More -> ${names[0]}`, menu: `Close -> ${one}: closes` };
    const arrow =
      what === "card with a menu" ? `More -> ${one}.Menu: opens` : all[what as "card" | "menu"];
    return hasOwn ? [`${one}.${arrow}`] : [];
  });
  const [on, name] = dice.pick(cards);
  return [read(`${pages.join("")}\n${[...goes, ...own].join("\n")}\n`), `${on}.${name}`];
}
it("lets every press on every page lead where it led before, in 400 drawings as people make them", () => {
  let [found, left] = [0, 0];
  for (let seed = 1; seed <= 400; seed++) {
    const [tree, path] = anyPages(new Dice(seed));
    const { all, others } = shown(tree, path);
    expect(others, `${seed}: ${path}`).toEqual([]);
    found += all.length;
    left += entries(tree).filter(({ box }) => /^Card/.test(box.name)).length - 1 - all.length;
  }
  // Most of them show it, and many have to stay as they are.
  expect(found).toBeGreaterThan(300);
  expect(left).toBeGreaterThan(100);
});
