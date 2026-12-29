// Several boxes become parts in one go, and the board says where the same is drawn once more.
import { expect, it } from "vitest";
import { alikeTo } from "#board/alike";
import { Copy } from "#board/copy";
import { canLiftSome, elsewhereOf, liftAll, saysElsewhere } from "#board/lift-all";
import { readText, writeText } from "#bones/text";
import { equal, type Tree } from "#bones/tree";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
/** Makes parts out of these in one stroke, and says what is drawn then. */
function after(tree: Tree, paths: readonly string[]): string {
  const { changes } = liftAll(tree, paths);
  const copy = new Copy("a", tree);
  expect(copy.make(changes).wrong).toEqual([]);
  const text = writeText(copy.shown);
  copy.undo();
  expect(equal(copy.shown, tree), "one undo takes all of it back").toBe(true);
  return text;
}
const CARDS = read(`Home: screen
  Ada: row
    Who: text "Name"
    Go: button
  Ben: row, 80 high
    Who: text "Name"
    Go: button
  Foot: row
    Go: button
`);

it("makes one part out of boxes with the same content, and one of its own for each other", () => {
  expect(liftAll(CARDS, ["Home.Ben", "Home.Foot", "Home.Ada"]).made).toEqual([
    { part: "Ada", from: "Home.Ada" },
    { part: "Ada", from: "Home.Ben" },
    { part: "Foot", from: "Home.Foot" },
  ]);
  expect(after(CARDS, ["Home.Ben", "Home.Foot", "Home.Ada"])).toBe(`Home: screen
  Ada: same as Ada
  Ben: same as Ada, 80 high
  Foot: same as Foot
Ada: row
  Who: text "Name"
  Go: button
Foot: row
  Go: button
`);
});

it("shows a part that says the same already, instead of making a second one", () => {
  const tree = read(`Home: screen
  Person: row, right
    Who: text "Name"
Card: row
  Who: text "Name"
`);
  expect(liftAll(tree, ["Home.Person"]).made).toEqual([
    { part: "Card", from: "Home.Person", wasThere: true },
  ]);
  expect(after(tree, ["Home.Person"])).toBe(`Home: screen
  Person: same as Card, right
Card: row
  Who: text "Name"
`);
});

const TWICE = read(`Home: screen, 390 x 844
  First: same as Card
  Second: row
    Who: text "Name"
    More: button
  Menu: over Home, below Second.More
    Leave: button
Card: row
  Who: text "Name"
  More: button
`);
it("makes a part of its own when a menu would go to the button of the one that is there", () => {
  const { made, stays } = liftAll(TWICE, ["Home.Second"]);
  expect([made, stays]).toEqual([[{ part: "Second", from: "Home.Second" }], []]);
  expect(after(TWICE, ["Home.Second"])).toContain("  Menu: over Home, below Second.More\n");
});
it("says which box stays in its page, because something at a box in there would go elsewhere", () => {
  const tree = read(
    writeText(TWICE)
      .replace("same as Card", "same as Home.Second")
      .replace(/\nCard[^]*/, "\n"),
  );
  expect(liftAll(tree, ["Home.Second"])).toMatchObject({ changes: [], stays: ["Home.Second"] });
  // What can't be a part anyway isn't one of them.
  expect(liftAll(tree, ["Home", "Home.First"]).stays).toEqual([]);
});

it("takes a box together with one in it, and leaves out what can't be a part", () => {
  const tree = read(`Home: screen
  List
    Card: row
      Who: text "Name"
  Side: same as Home.List
`);
  expect(liftAll(tree, ["Home", "Home.List", "Home.List.Card", "Home.Side"]).made).toEqual([
    { part: "List", from: "Home.List" },
    { part: "Card", from: "List.Card" },
  ]);
  expect(after(tree, ["Home.List", "Home.List.Card"])).toBe(`Home: screen
  List: same as List
  Side: same as List
List
  Card: same as Card
Card: row
  Who: text "Name"
`);
  expect(canLiftSome(tree, ["Home", "Home.Side"])).toBe(false);
  expect(canLiftSome(tree, ["Home", "Home.List"])).toBe(true);
  expect(liftAll(tree, ["Home"]).changes).toEqual([]);
});

const NAV = (page: string, nav = "Nav"): string => `${page}: screen
  ${nav}
    Home: link "Home"${page === "Home" ? ", on" : ""}
    People: link "People"${page === "People" ? ", on" : ""}
`;
it.each<[says: string, text: string, from: string]>([
  ["The same is on one other page.", NAV("Shop") + NAV("Cart"), "Shop.Nav"],
  ["The same is on 2 other pages.", NAV("Shop") + NAV("Cart") + NAV("Pay"), "Shop.Nav"],
  [
    "The same is once more on this page.",
    `Home: screen
  One
    Who: text "Name"
  Two
    Who: text "Name"
`,
    "Home.One",
  ],
  [
    "The same is 2 more times on this page, and on one other page.",
    `Home: screen
  One
    Who: text "Name"
  Two
    Who: text "Name"
  Three
    Who: text "Name"
Other: screen
  Four
    Who: text "Name"
`,
    "Home.One",
  ],
  [
    "The same is on 2 other pages, but for the link that is on.",
    NAV("Home") + NAV("People") + NAV("Shop"),
    "Home.Nav",
  ],
  [
    "The same is on one other page, but for the switch that is on.",
    `Home: screen
  Sound: row
    Loud: toggle, on
    Say: text "Loud"
Other: screen
  Sound: row
    Loud: toggle
    Say: text "Loud"
`,
    "Home.Sound",
  ],
])("says: %s", (says, text, from) => {
  const tree = read(text);
  const copy = new Copy("a", tree);
  const { changes, made } = liftAll(tree, [from]);
  copy.make(changes);
  const all = elsewhereOf(
    copy.shown,
    made.map(({ part }) => part),
  );
  expect(saysElsewhere(all, [from])).toBe(says);
  expect(alikeTo(copy.shown, made[0]?.part ?? "")).toHaveLength(all.length);
});
