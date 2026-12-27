// How large a part is that lies on the board itself: as on the first page that shows it, until somebody says something else.
import { describe, expect, it } from "vitest";
import { aboutBox, saysBy } from "#board/about";
import { leastOn, meansFor, pagesWith, partsOn } from "#board/as-shown";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { newState } from "#board/states";
import { change } from "#bones/change";
import { readText } from "#bones/text";
import type { Box, Tree } from "#bones/tree";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const boxIn = (tree: Tree, name: string): Box => tree.boxes.find((one) => one.name === name) as Box;
/** What the editor says about a size: "616, as on Landing". */
function saysSize(tree: Tree, name: string): readonly string[] {
  const about = aboutBox(layPage(tree, name, meansFor(tree, MEANS)), name);
  return (about?.sizes ?? []).map(
    ({ now, by, page }) => `${now}, ${by === "number" ? "a number" : saysBy(by, undefined, page)}`,
  );
}
const TREE = read(`Landing: screen, 1000 x 700, row
  Side: same as Side, 200 wide
  Main: rest
    Card: same as Card
    Foot: same as Foot, rest
Phone: screen, 390 x 844
  Side: same as Side
  Card: same as Card
Side
  Home: link "Home"
Card: row
  Who: text "Ada"
Foot
  Logo: picture, 20 x 20
Loose: 120 wide
`);

it.each<[name: string, ...says: readonly string[]]>([
  // It fills the height of its page, and a page says how wide it is.
  ["Side", "200, as on Landing", "676, as on Landing"],
  // Below each other, a box is as wide as the page and only as high as what is in it.
  ["Card", "742, as on Landing", "34, as its content"],
  // It takes the rest there.
  ["Foot", "742, as on Landing", "604, as on Landing"],
  // No page shows this one, so it only has what somebody has said.
  ["Loose", "120, a number", "36, as its content"],
])("%s is as large as where one sees it first", (name, ...says) => {
  expect(saysSize(TREE, name)).toEqual(says);
});

it("has a number of its own once somebody pulls its edge, and that counts on all pages that say nothing else", () => {
  const { tree } = change(TREE, [{ do: "set", box: "Card", facts: { wide: 260, high: 90 } }]);
  expect(saysSize(tree, "Card")).toEqual(["260, a number", "90, a number"]);
  const { page, part } = layPage(tree, "Phone", MEANS);
  const { at = -1 } = page.cells.find(({ box }) => box.name === "Card") ?? {};
  expect([part.w[at], part.h[at]]).toEqual([260, 90]);
});

describe("where one doesn't see it right away", () => {
  it("is as large as in the dialog in which it is, or in the state to which it belongs", () => {
    const tree = read(`Home: screen, 390 x 844
  Ask: over Home, middle, 300 wide
    Who: same as Who
  Ready: only in ready
    Card: same as Card
  Gray: only in loading
Who
  Name: text "Ada"
Card: row
  Name: text "Ada"
`);
    // Both have room around what is in them.
    expect(saysSize(tree, "Who")[0]).toBe("272, as on Home");
    expect(saysSize(tree, "Card")[0]).toBe("342, as on Home");
  });
  it("is as large as in another part, when no page shows it itself", () => {
    const tree = read(`Home: screen, 390 x 844
  Bar: same as Bar
Bar: row
  Face: same as Face, 40 x 40
  Name: text "Ada"
Face
  Eye: picture, 8 x 8
`);
    expect(saysSize(tree, "Face")).toEqual(["40, as on Home", "40, as on Home"]);
  });
});

it("is as high as its lines when it's a field that says how many, also when its page makes it higher", () => {
  const tree = read(`Home: screen, 390 x 844
  Six: same as Six
  Grows: same as Grows, rest
  High: same as High, 200 high
Six: field "Write", 6 lines
Grows: field "Write", up to 5 lines
High: field "Write"
`);
  expect(["Six", "Grows", "High"].map((name) => saysSize(tree, name)[1])).toEqual([
    ...["154, as its lines", "44, as its lines", "200, as on Home"],
  ]);
});

it("knows which pages show it, also inside of another part", () => {
  const tree = read(`Home: screen
  Bar: same as Bar
Other: screen
  Face: same as Face
Third: screen
Bar: row
  Face: same as Face
Face: 40 x 40
`);
  expect(partsOn(tree, boxIn(tree, "Home")).map(({ name }) => name)).toEqual(["Bar", "Face"]);
  expect(pagesWith(tree, boxIn(tree, "Face")).map(({ name }) => name)).toEqual(["Home", "Other"]);
  expect(pagesWith(tree, boxIn(tree, "Bar")).map(({ name }) => name)).toEqual(["Home"]);
});

it("says nothing about a height that only comes from what is in it", () => {
  const shown = { page: "Home", wide: 390, high: undefined };
  const box = boxIn(TREE, "Card");
  expect(leastOn(box, shown)).toEqual({ wide: 390, high: 0, page: ["Home", undefined] });
  expect(newState(TREE, "Card", "ready")?.changes.length).toBeGreaterThan(0);
});
