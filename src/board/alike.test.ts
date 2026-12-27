// The same box on several pages: which of them say the same, and what becomes of a page once it shows a part instead of its
// own copy.
import { expect, it, vi } from "vitest";
import { alikeTo, showThere } from "#board/alike";
import { Copy } from "#board/copy";
import { copiesOf } from "#board/copy-of";
import { canLift, lift } from "#board/lift";
import { lookAt, lookOf } from "#board/looks";
import { oddTree, withSame } from "#board/drawings";
import { Dice } from "#board/robot";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, equal, isForPages, type Tree } from "#bones/tree";
import { randomMenu } from "../../demo/same/random";
import YourChats from "../../drawings/your-chats";

vi.setConfig({ testTimeout: 60_000 });

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const pathsLike = (tree: Tree, path: string): readonly string[] =>
  alikeTo(tree, path).map((one) => one.path);

/** A card on its own page, and what another page has instead of it. */
const withOther = (other: string): Tree =>
  read(`Home: screen
  Card: row, 200 wide
    Face: picture, 40 x 40
    Who: text "Ada", rest
    More: button
Other: screen
${other.replace(/^/gm, "  ")}
`);
it.each<[what: string, other: string, isAlike: boolean]>([
  [
    "with another name, size and place",
    `Person: row, 300 x 90, right, only in ready
  Face: picture, 40 x 40
  Who: text "Ada", rest
  More: button`,
    true,
  ],
  [
    "with other words",
    `Card: row, 200 wide
  Face: picture, 40 x 40
  Who: text "Ben", rest
  More: button`,
    false,
  ],
  [
    "in another order",
    `Card: row, 200 wide
  Who: text "Ada", rest
  Face: picture, 40 x 40
  More: button`,
    false,
  ],
  [
    "below each other",
    `Card: 200 wide
  Face: picture, 40 x 40
  Who: text "Ada", rest
  More: button`,
    false,
  ],
  [
    "with another size inside",
    `Card: row, 200 wide
  Face: picture, 48 x 48
  Who: text "Ada", rest
  More: button`,
    false,
  ],
  [
    "with one more in it",
    `Card: row, 200 wide
  Face: picture, 40 x 40
  Who: text "Ada", rest
  More: button
  Less: button`,
    false,
  ],
])("a box %s", (_, other, isAlike) => {
  const tree = withOther(other);
  const name = /^\w+/.exec(other)?.[0] ?? "";
  expect(pathsLike(tree, "Home.Card")).toEqual(isAlike ? [`Other.${name}`] : []);
});

it("says what is on in only one of them, and an empty box counts by the name that somebody has chosen", () => {
  const tree = read(`Home: screen
  Nav
    First: link "Chats", on
    Second: link "People"
  Box: 40 high
  Hero: 200 high
People: screen
  Nav
    First: link "Chats"
    Second: link "People", on
  Box: 40 high
  Hero: 90 high
  Main: 200 high
`);
  expect(alikeTo(tree, "Home.Nav")).toEqual([{ path: "People.Nav", on: ["link", "link"] }]);
  expect(pathsLike(tree, "Home.Box")).toEqual([]);
  expect(pathsLike(tree, "Home.Hero")).toEqual(["People.Hero"]);
});

it("means the boxes of each page, and only the outermost one that says the same", () => {
  const tree = read(`Home: screen
  Side
    More: button
    Menu: over Home, below Home.Side.More
      Leave: button
  In
    In
      Go: button
Other: screen
  Side
    More: button
    Menu: over Other, below Other.Side.More
      Leave: button
  In
    In
      Go: button
`);
  expect(pathsLike(tree, "Home.Side")).toEqual(["Other.Side"]);
  expect(pathsLike(tree, "Home.In")).toEqual(["Other.In"]);
  // Nothing that is in the box itself, and nothing around it.
  expect(pathsLike(tree, "Home.In.In")).toEqual(["Other.In.In"]);
});

/** Makes a part of this box, and lets these show it as well. */
function shown(tree: Tree, path: string): { readonly middle: Tree; readonly next: Tree } {
  const { changes = [], part = "" } = lift(tree, path) ?? {};
  const middle = change(tree, changes).tree;
  const all = alikeTo(middle, part).map((one) => ({ path: one.path, part }));
  const copy = new Copy("a", middle);
  expect(copy.make(showThere(middle, all).changes).wrong).toEqual([]);
  const next = copy.shown;
  copy.undo();
  expect(equal(copy.shown, middle), "one undo takes all of it back").toBe(true);
  return { middle, next };
}
it("keeps the size and the place of each of them", () => {
  const { next } = shown(
    read(`Home: screen
  Card: row, 200 x 60
    Who: text "Ada"
Other: screen
  Person: row, 300 x 60, right
    Who: text "Ada"
Third: screen
  Card: row, 200 wide
    Who: text "Ada"

Other.Person.Who -> Home: opens
Third.Card.Who -> Home: opens
`),
    "Home.Card",
  );
  // One of them says nothing about its height, so the part can't say it either.
  expect(writeText(next)).toBe(`Home: screen
  Card: same as Card, 60 high

Other: screen
  Person: same as Card, 300 x 60, right

Third: screen
  Card: same as Card
Card: 200 wide, row
  Who: text "Ada"

Who -> Home: opens
`);
});

it("lets nothing look different, in 300 drawings in which pages are there several times", () => {
  let [count, found] = [0, 0];
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    let tree = randomMenu(seed, seed % 2 === 0);
    const { path } = dice.pick(entries(tree).filter((one) => canLift(tree, one.path)));
    for (const page of tree.boxes.slice(0, 2)) {
      for (let k = 0; k < 2; k++) {
        tree = change(tree, copiesOf(tree, [page.name]).changes).tree;
      }
    }
    const { middle, next } = shown(tree, path);
    const again = readText(writeText(next));
    expect(again.wrong, `${seed}`).toEqual([]);
    expect(equal(again.tree, next), `${seed}`).toBe(true);
    for (const page of middle.boxes.filter((one) => !isForPages(one))) {
      const others = [...lookOf(middle, page)].filter(
        ([over, seen]) => seen !== lookAt(next, page.name, over),
      );
      expect(
        others.map(([over]) => over),
        `${seed}: ${page.name}, a part of ${path}`,
      ).toEqual([]);
    }
    count += 1;
    found += entries(next).filter(({ box }) => box.same !== undefined).length;
  }
  expect(count).toBe(300);
  expect(found).toBeGreaterThan(600);
});

it("does it with a sidebar that has a menu over one of its own boxes, and arrows in it", () => {
  const twice = change(YourChats, copiesOf(YourChats, ["Your chats", "Your chats phone"]).changes);
  const { next } = shown(twice.tree, "Your chats.Sidebar");
  const lines = writeText(next).split("\n");
  // The page for a phone has it from the other one, and now it has it from the part.
  expect(lines.filter((line) => line.startsWith("  Sidebar:"))).toEqual([
    "  Sidebar: same as Sidebar",
    "  Sidebar: same as Sidebar, over Your chats phone, left",
    "  Sidebar: same as Sidebar",
    "  Sidebar: same as Sidebar, over Your chats phone 2, left",
  ]);
  expect(lines.filter((line) => line.includes("User menu") && line.includes("->"))).toEqual([
    "User -> User menu: opens",
    "Sign Out -> User menu: closes",
  ]);
  const { tree, wrong } = change(next, [
    { do: "set", box: "Sidebar.Brand.quickdraw", facts: { words: "The lamp shop" } },
  ]);
  expect(wrong).toEqual([]);
  for (const page of ["Your chats", "Your chats 2"]) {
    expect(lookAt(tree, page), page).toContain("The lamp shop");
  }
});

it("never gets stuck, whatever lies over what in there, in 600 odd drawings", () => {
  let count = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const dice = new Dice(seed);
    let tree = withSame(dice, oddTree(dice));
    const some = entries(tree).filter(({ path }) => canLift(tree, path));
    const large = some.filter(({ box }) => (box.inside?.length ?? 0) > 1);
    if (large.length === 0) {
      continue;
    }
    const { path } = dice.pick(large);
    for (const { name } of tree.boxes.slice(0, 2)) {
      tree = change(tree, copiesOf(tree, [name]).changes).tree;
    }
    const { changes = [], part = "" } = lift(tree, path) ?? {};
    const middle = change(tree, changes).tree;
    const all = alikeTo(middle, part).map((one) => ({ path: one.path, part }));
    if (all.length > 0) {
      const made = showThere(middle, all).changes;
      expect(made.length, `${seed}`).toBeGreaterThan(0);
      const { tree: next, wrong } = change(middle, made);
      expect(wrong, `${seed}`).toEqual([]);
      expect(entryAt(next, all[0]?.path ?? "")?.box.same, `${seed}`).toBe(part);
      count += 1;
    }
  }
  expect(count).toBeGreaterThan(200);
});
