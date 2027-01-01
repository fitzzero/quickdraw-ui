// A box that hangs on a hand lies beside all pages and parts for that long. It still shows what it showed on its page.
import { expect, it } from "vitest";
import { laySeeing } from "#board/as-shown";
import { byItself } from "#board/by-itself";
import { oddTree, withSame } from "#board/drawings";
import { MEANS } from "#board/fixture";
import { cellAt, insideOf, type Laid, layPage, numberOf, rectOf } from "#board/lay";
import { Dice } from "#board/robot";
import { choose, NO_STATES } from "#board/states";
import { readText } from "#bones/text";
import { entries, type Tree } from "#bones/tree";

const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
/** What stands in a box, one after another, each with whether it's there. What lies on top is somewhere else. */
const seenIn = ({ page, part }: Laid, at: number): readonly string[] => [
  `${cellAt(page, at).box.name}${part.isThere[at] ? "" : ", not there"}`,
  ...insideOf(page, at).flatMap((cell) => seenIn({ page, part } as Laid, cell.at)),
];
/** The same for a box that hangs on a hand. */
function inHand(laid: Laid, path: string): readonly string[] {
  const own = byItself(laid, path, rectOf(laid.part, numberOf(laid.page, path)));
  return own ? seenIn(own, 0) : [];
}

const APP = `Home: screen, 390 x 844
  Card: same as Card
  Home: 200 high
    Who: same as Person
Card: row, 300 x 120
  Face: picture, 40 x 40
  Person: same as Person
  Now
    Pay: button, only in open
    Paid: text, only in paid
Person: 100 wide
  Card: 40 high
  Card 2: text
`;
it("shows a part, although it's called like that itself", () => {
  const laid = layPage(read(APP), "Home", MEANS);
  const card = ["Card", "Face", "Person", "Card", "Card 2", "Now", "Pay", "Paid, not there"];
  expect(inHand(laid, "Home.Card")).toEqual(card);
  expect(inHand(laid, "Home.Card")).toEqual(seenIn(laid, numberOf(laid.page, "Home.Card")));
  // One goes on looking at the same state, which has the address of the part.
  const states = choose(laid.tree, NO_STATES, "Card.Now", "paid");
  const paid = layPage(laid.tree, "Home", { ...MEANS, states });
  expect(inHand(paid, "Home.Card").slice(-2)).toEqual(["Pay, not there", "Paid"]);
});
it("is itself, although it's called like its page or like another one", () => {
  const laid = layPage(read(APP), "Home", MEANS);
  expect(inHand(laid, "Home.Home")).toEqual(["Home", "Who", "Card", "Card 2"]);
  const person = layPage(laid.tree, "Person", MEANS);
  expect(inHand(person, "Person.Card")).toEqual(["Card"]);
});
it("shows the same as on its page, whatever box of whatever drawing it is", () => {
  let [count, alike] = [0, 0];
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    const tree = withSame(dice, oddTree(dice));
    const { path, box } = dice.pick(entries(tree).filter((one) => one.parent));
    const laid = laySeeing(tree, path.split(".")[0] ?? "", MEANS, path);
    const at = numberOf(laid.page, path);
    if (laid.part.isThere[at]) {
      // Nobody takes a box that they don't see. One can lie over another one that is closed.
      expect(inHand(laid, path), `${seed}: ${path}`).toEqual(seenIn(laid, at));
      count += 1;
      alike += box.same?.split(".").at(-1) === box.name ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(280);
  // Some of them are called like the box that they show.
  expect(alike).toBeGreaterThan(20);
});
