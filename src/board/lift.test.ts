// A box becomes a part that stands on the board itself. Nothing on any page looks different after that, and one undo brings
// everything back.
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, equal, type Tree } from "#bones/tree";
import { Copy } from "#board/copy";
import { lostIn, oddTree, withSame } from "#board/drawings";
import { canLift, lift } from "#board/lift";
import { lookAt, lookOf } from "#board/looks";
import { othersIn } from "#board/presses";
import { Dice } from "#board/robot";

vi.setConfig({ testTimeout: 60_000 });

/** Makes a part out of this box, and looks whether all is well after that. */
function lifted(tree: Tree, path: string): Tree {
  const { changes = [], part = "" } = lift(tree, path) ?? {};
  const copy = new Copy("a", tree);
  const { wrong } = copy.make(changes);
  expect(wrong, `lift ${path}`).toEqual([]);
  const next = copy.shown;
  expect(next.boxes.map(({ name }) => name).sort(), `lift ${path}`).toEqual(
    [...tree.boxes.map(({ name }) => name), part].sort(),
  );
  expect(entryAt(next, path)?.box.same, `lift ${path}`).toBe(part);
  const again = readText(writeText(next));
  expect(lostIn(again.wrong), `lift ${path}`).toEqual([]);
  expect(equal(again.tree, next), `lift ${path}`).toBe(true);
  for (const page of tree.boxes) {
    const others = [...lookOf(tree, page)].filter(
      ([over, seen]) => seen !== lookAt(next, page.name, over),
    );
    expect(
      others.map(([over]) => over),
      `lift ${path}: ${page.name} looks as before`,
    ).toEqual([]);
  }
  copy.undo();
  expect(equal(copy.shown, tree), `take back: lift ${path}`).toBe(true);
  return next;
}
const APP = readText(readFileSync(new URL("app.txt", import.meta.url), "utf8")).tree;

it("makes a part out of any box of an app", () => {
  const all = entries(APP).filter(({ path }) => canLift(APP, path));
  expect(all.length).toBeGreaterThan(300);
  for (const [k, { path }] of all.entries()) {
    if (k % 7 === 0) {
      lifted(APP, path);
    }
  }
});

it("does the same with any box of any drawing", () => {
  let count = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const dice = new Dice(seed);
    const tree = withSame(dice, oddTree(dice));
    const all = entries(tree).filter(({ path }) => canLift(tree, path));
    if (all.length > 0) {
      lifted(tree, dice.pick(all).path);
      count += 1;
    }
  }
  expect(count).toBeGreaterThan(390);
});

/** The presses that do something else after a box has become a part. */
const othersAfter = (tree: Tree, path: string): readonly unknown[] =>
  othersIn(tree, change(tree, lift(tree, path)?.changes ?? []).tree);
it("lets every press lead where it led before, whichever box of an app becomes a part", () => {
  const all = entries(APP).filter(({ path }) => canLift(APP, path));
  for (const [k, { path }] of all.entries()) {
    if (k % 5 === 0) {
      expect(othersAfter(APP, path), path).toEqual([]);
    }
  }
});
it("does the same in 400 odd drawings, but for arrows that nobody would draw", () => {
  let [count, odd] = [0, 0];
  for (let seed = 1; seed <= 400; seed++) {
    const dice = new Dice(seed);
    const tree = withSame(dice, oddTree(dice));
    const all = entries(tree).filter(({ path }) => canLift(tree, path));
    if (all.length > 0) {
      count += 1;
      odd += othersAfter(tree, dice.pick(all).path).length > 0 ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(390);
  // Such as one from a box to itself, or into a part that no page shows.
  expect(odd).toBeLessThan(5);
});

/** What is drawn after a box has become a part. */
function textAfter(text: string, path: string): string {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return writeText(lifted(tree, path));
}
it.each<[what: string, path: string, before: string, after: string]>([
  [
    "keeps the state and the corner that belong to its place",
    "Home.Card",
    `Home: screen
  Card: right, only in ready
    Name: title "Ada"
    Ask: button "Go", only in open
  Gray: only in loading
`,
    `Home: screen
  Card: same as Card, right, only in ready
  Gray: only in loading
Card
  Name: title "Ada"
  Ask: button "Go", only in open
`,
  ],
  [
    "goes on taking the rest there, and the part doesn't say so",
    "Home.Main.Chat",
    `Home: screen, row
  Side: 200 wide
  Main: rest
    Chat: rest, scrolls
      Line: text, many
`,
    `Home: screen, row
  Side: 200 wide
  Main: rest
    Chat: same as Chat, rest
Chat: scrolls
  Line: text, many
`,
  ],
  [
    "still lies over its page, at its button",
    "Home.Menu",
    `Home: screen
  Bar: row
    More: button
  Menu: over Home, right, below More
    Leave: button
`,
    `Home: screen
  Bar: row
    More: button
  Menu: same as Menu, over Home, right, below More
Menu
  Leave: button
`,
  ],
  [
    "takes the button of a menu along, and the menu still opens there",
    "Home.Bar",
    `Home: screen
  Bar: row
    More: button
  Menu: over Home, right, below More
    Leave: button
`,
    `Home: screen
  Bar: same as Bar
  Menu: over Home, right, below More
    Leave: button
Bar: row
  More: button
`,
  ],
  [
    "leaves whatever stands beside it where it is",
    "Room.Lamp",
    `Room: screen, 800 x 600
  Table: 200 x 80, middle
  Lamp: 40 x 90, 20 right of Table
  Chair: 60 x 60, left of Lamp
`,
    `Room: screen, 800 x 600
  Table: 200 x 80, middle
  Lamp: same as Lamp, 20 right of Table
  Chair: 60 x 60, left of Lamp
Lamp: 40 x 90
`,
  ],
  [
    "says how many lines a field has, and the page how it takes the rest",
    "Home.Foot.Say",
    `Home: screen
  Foot: row
    Say: field "Write a message", up to 5 lines, rest
    Send: button, bottom
`,
    `Home: screen
  Foot: row
    Say: same as Say, rest
    Send: button, bottom
Say: field "Write a message", up to 5 lines
`,
  ],
  [
    "is still a row of many, and the part is one of them",
    "Home.List.Row",
    `Home: screen
  List
    Row: row, many
      Who: text "Ada"
`,
    `Home: screen
  List
    Row: same as Row, many
Row: row
  Who: text "Ada"
`,
  ],
])("a part %s", (_, path, before, after) => {
  expect(textAfter(before, path)).toBe(after);
});

it("takes the next free name, and arrows and all who have shown the box go along", () => {
  const text = `Card: 100 wide

Home: screen
  Card
    Name: title "Ada"
    Go: button

Other: screen
  Same: same as Home.Card
  Name: same as Home.Card.Name

Home.Card.Go -> Other: opens
Other -> Home.Card: back
`;
  expect(textAfter(text, "Home.Card")).toBe(`Card: 100 wide

Home: screen
  Card: same as Card 2

Other: screen
  Same: same as Card 2
  Name: same as Card 2.Name
Card 2
  Name: title "Ada"
  Go: button

Go -> Other: opens
Other -> Home.Card: back
`);
});

it("makes no part out of a page, of something that shows a part already, or of a part of a back end", () => {
  const { tree } = readText(`Home: screen
  Card: same as Card
Card
  Name: title
Shop: service
  Orders: database
`);
  for (const path of ["Home", "Home.Card", "Card", "Shop", "Shop.Orders", "Nobody"]) {
    expect(canLift(tree, path), path).toBe(false);
    expect(lift(tree, path), path).toBeUndefined();
  }
  expect(canLift(tree, "Card.Name")).toBe(true);
});
