// A look of a part that a hand puts into a page.
import { expect, it } from "vitest";
import { bringTo } from "#board/bring";
import { MEANS } from "#board/fixture";
import { layPage, numberOf, rectOf } from "#board/lay";
import { looksOn } from "#board/library";
import type { Reading } from "#board/reading";
import type { Point } from "#board/rect";
import { oddTree } from "#board/drawings";
import { Dice } from "#board/robot";
import { NO_STATES } from "#board/states";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, equal, isForPages, type Tree } from "#bones/tree";

const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const APP = `Welcome: screen, 900 x 600, row
  Main: rest
    Hello: title
    Hint: text
Chats: screen, 900 x 600
  Head: 60 high
  Side: 200 high
Side: 240 x 500
  Me: button "Ben", only in signed in
  Sign in: button, only in signed out
  List: rest
    Bed: link, many, only in filled
    None: text, only in empty
`;
/** Lets go of this look at a point of a page. */
function dropped(tree: Tree, says: string, page: string, hand: Point): Reading | undefined {
  const look = looksOn(tree, "Side").find((one) => one.says === says) ?? { states: NO_STATES };
  const { wide, high } = rectOf(layPage(tree, "Side", MEANS).part, 0);
  const rect = { x: hand[0] - 20, y: hand[1] - 20, wide, high };
  return bringTo(layPage(tree, page, MEANS), { part: "Side", look }, { at: hand, rect, slack: 9 });
}
function after(tree: Tree, { changes }: Reading): Tree {
  const { tree: next, wrong, did } = change(tree, changes);
  expect(wrong).toEqual([]);
  const back = [...did].reverse().flatMap((one) => one.back);
  expect(equal(change(next, back).tree, tree)).toBe(true);
  return next;
}
const linesOf = (tree: Tree, reading: Reading | undefined): readonly string[] =>
  reading
    ? writeText(after(tree, reading))
        .split("\n")
        .filter((line) => line.includes("same as"))
    : [];

it("puts a part into a page, always in the state that one has seen", () => {
  const tree = read(APP);
  const inWelcome = (look: string): readonly string[] =>
    linesOf(tree, dropped(tree, look, "Welcome", [6, 30]));
  expect(inWelcome("signed out")).toEqual(["  Side: same as Side, as signed out"]);
  expect(inWelcome("empty")).toEqual(["  Side: same as Side, as empty"]);
  // The usual look says nothing about that, and code does.
  expect(inWelcome("")).toEqual(["  Side: same as Side"]);
});
it("gives it another name where that one is taken, and all others keep theirs", () => {
  const tree = read(APP);
  const reading = dropped(tree, "signed out", "Chats", [400, 590]);
  expect(linesOf(tree, reading)).toEqual([
    expect.stringMatching(/^ {2}Side 2: same as Side, as signed out/),
  ]);
  expect(reading?.box).toBe("Chats.Side 2");
});
it("changes the one that is there already, and brings no second one", () => {
  const tree = read(`${APP}Home: screen, 900 x 600, row
  Rail: same as Side, 260 wide
  Frame: rest
    Again: same as Shown
Shown: same as Side, as signed in
`);
  const lineAfter = (look: string, hand: Point, name: string, from = tree): string | undefined =>
    linesOf(from, dropped(from, look, "Home", hand)).find((line) => line.includes(name));
  expect(lineAfter("signed out", [100, 100], "Rail")).toBe(
    "  Rail: same as Side, as signed out, 260 wide",
  );
  // Also one that shows it through another one.
  expect(lineAfter("empty", [400, 100], "Again")).toBe("    Again: same as Shown, as empty");
  const signed = after(tree, dropped(tree, "signed out", "Home", [100, 100]) as Reading);
  expect(lineAfter("", [100, 100], "Rail", signed)).toBe("  Rail: same as Side, 260 wide");
  // One that is so already stays as it is.
  expect(dropped(signed, "signed out", "Home", [100, 100])?.changes).toEqual([]);
});
it("goes into no page that it's in itself", () => {
  const tree = read(APP);
  expect(dropped(tree, "signed out", "Side", [100, 100])).toBeUndefined();
});
it("goes anywhere on any page, and there one sees what hung on the hand", () => {
  let count = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const dice = new Dice(seed);
    const tree = oddTree(dice);
    const parts = tree.boxes.filter(isForPages);
    const part = parts.length > 0 ? dice.pick(parts) : undefined;
    const page = dice.pick(tree.boxes);
    const look = part && dice.pick(looksOn(tree, part.name));
    if (!part || !look) {
      continue;
    }
    const laid = layPage(tree, page.name, MEANS);
    const { wide, high } = rectOf(laid.part, 0);
    const hand: Point = [dice.below(Math.max(1, wide)), dice.below(Math.max(1, high))];
    const own = rectOf(layPage(tree, part.name, MEANS).part, 0);
    const rect = { ...own, x: hand[0] - own.wide / 2, y: hand[1] - own.high / 2 };
    const reading = bringTo(laid, { part: part.name, look }, { at: hand, rect, slack: 9 });
    if (reading) {
      const next = after(tree, reading);
      // Nothing is left of the page that only the hand knows, and the hand has seen the page as it is now.
      expect(next.boxes.map(({ name }) => name)).toEqual(tree.boxes.map(({ name }) => name));
      const [is, seen] = [layPage(next, page.name, MEANS), reading.after];
      expect(is.part.x, `${seed}`).toEqual(seen.part.x);
      expect(is.part.isThere, `${seed}`).toEqual(seen.part.isThere);
      expect(numberOf(is.page, reading.box), `${seed}`).toBeGreaterThan(0);
      count += entries(next).length > entries(tree).length ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(30);
});
