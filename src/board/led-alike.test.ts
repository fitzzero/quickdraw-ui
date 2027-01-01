// Where a press leads once several pages show the same part. On each of them, it's the same as before.
import { expect, it, vi } from "vitest";
import { alikeTo, showThere } from "#board/alike";
import { copiesOf } from "#board/copy-of";
import { canLift, lift } from "#board/lift";
import { othersIn, pressesOn } from "#board/presses";
import { Dice } from "#board/robot";
import { isIn } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, type Entry, type Tree } from "#bones/tree";
import YourChats from "../../drawings/your-chats";

vi.setConfig({ testTimeout: 60_000 });

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
interface Shown {
  readonly middle: Tree;
  readonly next: Tree;
  readonly all: readonly { readonly path: string; readonly part: string }[];
}
/** The drawing after "Make a part", and after "Show the part there, too". */
function shown(tree: Tree, path: string): Shown {
  const { changes = [], part = "" } = lift(tree, path) ?? {};
  const middle = change(tree, changes).tree;
  const all = alikeTo(middle, part).map((one) => ({ path: one.path, part }));
  return { middle, next: change(middle, showThere(middle, all).changes).tree, all };
}
const pathsLike = (tree: Tree, path: string): readonly string[] =>
  alikeTo(tree, path).map((one) => one.path);

it("doesn't call two boxes the same when a press in there leads elsewhere, or says something else", () => {
  const page = (name: string): string => `${name}: screen
  Bar: row
    Back: button
    Name: text "The shop"
`;
  const pages = ["Home", "Shop", "Cart", "Pay"].map(page).join("");
  const like = (arrows: string): readonly string[] =>
    pathsLike(read(`${pages}\n${arrows}\n`), "Home.Bar");
  expect(like("")).toEqual(["Shop.Bar", "Cart.Bar", "Pay.Bar"]);
  const all = "Home.Bar.Back -> Shop\nShop.Bar.Back -> Cart\nCart.Bar.Back -> Home";
  expect(like(all)).toEqual(["Pay.Bar"]);
  // Two that agree with this one, but not with each other: the first of them counts.
  expect(like("Shop.Bar.Back -> Cart\nCart.Bar.Back -> Home")).toEqual(["Shop.Bar", "Pay.Bar"]);
  expect(like("Home.Bar.Back -> Pay: goes there\nShop.Bar.Back -> Pay: pays")).toEqual([
    ...["Cart.Bar", "Pay.Bar"],
  ]);
});

it("leaves one arrow where 30 pages have a bar that opens their own menu, and each still does", () => {
  const names = Array.from({ length: 30 }, (_, k) => `Page ${k + 1}`);
  const page = (name: string): string => `${name}: screen
  Bar: row
    More: button
  Menu: over ${name}, below ${name}.Bar.More
    Out: button
`;
  const arrow = (name: string): string => `${name}.Bar.More -> ${name}.Menu: opens\n`;
  const tree = read(`${names.map(page).join("")}\n${names.map(arrow).join("")}`);
  const { next, all } = shown(tree, "Page 1.Bar");
  expect(all).toHaveLength(29);
  expect(next.arrows).toEqual([{ from: "Bar.More", to: "Page 1.Menu", does: "opens" }]);
  for (const name of names) {
    expect([...pressesOn(next, name)]).toEqual([[`${name}.Bar.More`, `shows ${name}.Menu`]]);
  }
});

it("keeps the order of what a press does, also when some of it is in the part now", () => {
  const page = (name: string): string => `${name}: screen
  Card: row
    Note: text "Ada"
    Off: button
`;
  const tree = read(`${page("Shop")}${page("Home")}Cart: screen
  Go: button

Shop.Off -> Shop.Note: hides it
Shop.Off -> Cart
Go -> Shop.Card: looks there
Go -> Shop.Note: marks it
Go -> Shop
`);
  const { middle, next } = shown(tree, "Home.Card");
  expect(writeText(next).split("\n\n").at(-1)).toBe(`Go -> Shop.Card: looks there
Off -> Note: hides it
Off -> Cart
Go -> Note: marks it
Go -> Shop
`);
  expect([...pressesOn(next, "Shop")]).toEqual([...pressesOn(middle, "Shop")]);
  expect(othersIn(middle, next).filter(({ was }) => was !== undefined)).toEqual([]);
});

it("lets every press lead where it led before, on each page of your chats and its copy", () => {
  const { tree } = change(
    YourChats,
    copiesOf(YourChats, ["Your chats", "Your chats phone"]).changes,
  );
  for (const { path } of entries(tree).filter((one) => canLift(tree, one.path))) {
    const { middle, next } = shown(tree, path);
    expect([...othersIn(tree, middle), ...othersIn(middle, next)], path).toEqual([]);
  }
});

it("leads to the page for a phone from a page for a phone, and to the one for a desk from the others", () => {
  const page = (name: string): string => `${name}: screen
  Bar: row
    Shop: link
`;
  const pages = ["Home", "Home phone", "Shop", "Shop phone", "Cart phone", "Cart"]
    .map(page)
    .join("");
  const like = (arrows: string): readonly string[] =>
    pathsLike(read(`${pages}\n${arrows}\n`), "Home.Bar");
  const [own, slip] = ["Home phone.Bar.Shop -> Shop phone", "Home phone.Bar.Shop -> Shop"];
  const tree = read(`${pages}\nHome.Bar.Shop -> Shop\n${own}\n`);
  expect(like(`Home.Bar.Shop -> Shop\n${own}`)).toContain("Home phone.Bar");
  const { middle, next } = shown(tree, "Home.Bar");
  expect(next.arrows).toEqual([{ from: "Bar.Shop", to: "Shop", does: "" }]);
  expect(pressesOn(next, "Home phone").get("Home phone.Bar.Shop")).toBe("goes to Shop phone");
  expect(othersIn(middle, next).filter(({ was }) => was !== undefined)).toEqual([]);
  // Once this one shows the part, it would lead to the page for a phone. Now it doesn't.
  expect(like(`Home.Bar.Shop -> Shop\n${slip}`)).not.toContain("Home phone.Bar");
  // It only does that where the page for a desk shows the part as well.
  const both = "Home.Bar.Shop -> Shop\nCart phone.Bar.Shop -> Shop phone";
  expect(like(both)).toContain("Cart phone.Bar");
  expect(like(`${both}\nCart.Bar.Shop -> Home`)).not.toContain("Cart phone.Bar");
});

it("counts a menu that stands at its button as well, without any arrow", () => {
  const page = (name: string, menu = "Menu"): string => `${name}: screen
  Bar: row
    More: button
${menu === "" ? "" : `  ${menu}: over ${name}, below ${name}.Bar.More\n    Out: button\n`}`;
  const like = (pages: string, arrows: string): readonly string[] =>
    pathsLike(read(`${page("Home")}${pages}\n${arrows}\n`), "Home.Bar");
  // Each still opens its own, whatever it's called. And one page has none.
  const all = page("Shop") + page("Cart", "Options") + page("Pay", "");
  expect(like(all, "")).toEqual(["Shop.Bar", "Cart.Bar", "Pay.Bar"]);
  // This arrow opens a menu of that name on each page that has one. But "Cart" would lead to "Shop" for it.
  expect(like(all, "Shop.More -> Shop.Menu: opens")).toEqual(["Shop.Bar", "Pay.Bar"]);
  // On "Home", a press opens the menu there, and it wouldn't any more.
  expect(like(all, "Shop.More -> Pay")).toEqual(["Cart.Bar", "Pay.Bar"]);
  expect(like(all, "Home.More -> Pay")).toEqual(["Pay.Bar"]);
  const { next } = shown(
    read(`${page("Home")}${page("Shop")}\nShop.More -> Shop.Menu: opens\n`),
    "Home.Bar",
  );
  for (const name of ["Home", "Shop"]) {
    expect(pressesOn(next, name).get(`${name}.Bar.More`)).toBe(`shows ${name}.Menu`);
  }
});

/** Pages for a desk and for a phone, in any order and with the same bar. Mostly they agree on where a press in there leads. */
function anyPages(dice: Dice): Tree {
  const names = dice.shuffle(
    ["Home", "Shop", "Cart", "Chats"].flatMap((name) =>
      dice.below(3) > 0 ? [name, `${name} phone`] : [name],
    ),
  );
  const menus = names.filter(() => dice.below(3) > 0);
  const plan = ["Go", "Pay", "More"].map((name) => [name, dice.pick([...names, "Menu"])] as const);
  const arrowsOf = (page: string): readonly string[] =>
    plan.flatMap(([name, goal]) => {
      const beside = `${goal.replace(" phone", "")}${page.endsWith(" phone") ? " phone" : ""}`;
      const own = names.includes(beside) && dice.below(8) > 0 ? beside : goal;
      const to = dice.below(10) === 0 ? dice.pick(names) : own;
      if (dice.below(6) === 0 || (to === "Menu" && !menus.includes(page))) {
        return [];
      }
      return [`${page}.Bar.${name} -> ${to === "Menu" ? `${page}.Menu` : to}: opens`];
    });
  const first = names.find((name) => !name.endsWith(" phone")) ?? "";
  const lent = names.filter((name) => name !== first && dice.below(6) === 0);
  // Some menus stand at their button. A press opens such a one without an arrow, too.
  const standsAt = (name: string): string =>
    lent.includes(name) || dice.below(2) === 0 ? "" : `, below ${name}.Bar.More`;
  const pages = names.map(
    (name) => `${name}: screen
${lent.includes(name) ? `  Bar: same as ${first}.Bar` : "  Bar: row\n    Go: link\n    Pay: link\n    More: button"}
${menus.includes(name) ? `  Menu: over ${name}, right${standsAt(name)}\n    Out: button\n` : ""}`,
  );
  const arrows = names.filter((name) => !lent.includes(name)).flatMap(arrowsOf);
  return read(`${pages.join("")}\n${arrows.join("\n")}\n`);
}
it("lets every press lead where it led before, in 1000 drawings with pages for a desk and for a phone", () => {
  let [found, left] = [0, 0];
  for (let seed = 1; seed <= 1000; seed++) {
    const dice = new Dice(seed);
    const tree = anyPages(dice);
    const bars = (one: Tree): readonly Entry[] =>
      entries(one).filter(({ box }) => box.name === "Bar" && box.inside);
    const { path } = dice.pick(bars(tree));
    const { middle, next, all } = shown(tree, path);
    expect(othersIn(tree, middle), `${seed}: ${path}`).toEqual([]);
    const others = othersIn(middle, next).filter(({ path: at, was }) => {
      // A page for a phone can show the part already. It leads to other pages for a phone once the one for a desk shows it, too.
      const isGiven = !at.includes(" phone.") || all.some((one) => isIn(at, one.path));
      return isGiven && was !== undefined;
    });
    expect(others, `${seed}: ${path}`).toEqual([]);
    found += all.length;
    left += bars(next).length - 1;
  }
  expect(found).toBeGreaterThan(1500);
  expect(left).toBeGreaterThan(1500);
});
