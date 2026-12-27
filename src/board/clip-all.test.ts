// Several at once go out as a text and come back. What random boards do is in `several.test.ts`.
import { expect, it } from "vitest";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { clipOf } from "#board/clip";
import { clipAll, spreadIn } from "#board/clip-all";
import type { ActiveNote } from "#board/beside";
import { goneTogether } from "#board/gone-together";
import { type Drawn, pasted, type Says, type Target } from "#board/paste";
import type { Lies } from "#board/rows";
import type { Lying } from "#board/several";

const TEXT = `Home: screen, 390 x 844
  Nav: 60 high, row
    Logo: picture, 40 x 40
  Offers
    Card: 90 high
      Price: text "5"
    Card 2: 90 high
      Price: text "7"
    Badge: 20 x 20, over Home.Offers.Card, top right
  Foot: rest

Shop: screen, 390 x 844
  Nav: same as Home.Nav
  Pay: button

Cart: screen, 390 x 844
  Nav: same as Shop.Nav

Pay -> Cart: goes there
Cart -> Home: goes back
`;
const { tree: TREE } = readText(TEXT);
const NOTES: readonly ActiveNote[] = [
  { id: "a", says: "2 Buy", at: [300, 0] },
  { id: "b", says: "Only with a card", on: "Shop.Pay" },
  { id: "c", says: "Somebody else's", on: "Home.Foot" },
];
const AT: Readonly<Record<string, readonly [number, number]>> = {
  ...{ Home: [0, 0], Shop: [600, 20], Cart: [1150, 20] },
};
const sizeOf: Lies["sizeOf"] = () => ({ wide: 390, high: 844 });
const lying: readonly Lying[] = [
  ...Object.entries(AT).map(([name, [x, y]]) => ({ name, x, y, wide: 390, high: 844 })),
  { name: '"a', x: 300, y: 0, wide: 60, high: 30, isWords: true },
];
const board = { shown: TREE, notes: new Map(NOTES.map((note) => [note.id, note])) };
const lies = (tree: Tree = TREE): Lies => ({
  ...{ tree, sizeOf, notes: [] },
  places: new Map(tree.boxes.map(({ name }, k) => [name, AT[name] ?? [k * 600, 3000]])),
});
const clip = (...names: readonly string[]): ReturnType<typeof clipAll> =>
  clipAll(board, lying, names, sizeOf);

let count = 0;
function paste(on: Lies, text: string, own?: string, target: Partial<Target> = {}): Drawn {
  const newId = (): string => `n${(count += 1)}`;
  const made: Drawn | Says = pasted(on, text, { at: [0, 5000], ...target }, newId, own);
  if ("says" in made) {
    throw new Error(made.says);
  }
  return made;
}
/** The drawing after that. */
function after(tree: Tree, { changes }: Drawn): string {
  const { tree: next, wrong } = change(tree, changes);
  expect(wrong).toEqual([]);
  return writeText(next);
}

it("gives a chat these pages with their rows, and spells out what they repeat of others", () => {
  const { plain } = clip("Cart", '"a', "Shop");
  // In the order of the drawing, whatever order somebody has selected them in.
  expect(plain).toContain(`
Shop: screen, 390 x 844
  Nav: 60 high, row
    Logo: picture, 40 x 40
  Pay: button

Cart: screen, 390 x 844
  Nav: same as Shop.Nav

Pay -> Cart: goes there
`);
  expect(plain).toContain('Its rows, from top to bottom:\n\n"2 Buy": Shop, Cart\n');
  expect(plain).toContain('"Only with a card": at Pay');
  expect(plain).not.toContain("Somebody else's");
  expect(plain).not.toContain("Foot: rest");
});

it("brings them back on the same board, and they repeat and lead where the first ones did", () => {
  const { plain, own } = clip("Shop", "Cart", '"a');
  const made = paste(lies(), plain, own);
  const text = after(TREE, made);
  expect(text).toContain(`
Shop 2: screen, 390 x 844
  Nav: same as Home.Nav
  Pay: button

Cart 2: screen, 390 x 844
  Nav: same as Shop 2.Nav
`);
  expect(text).toContain("Shop 2.Pay -> Cart 2: goes there\nCart 2 -> Home: goes back\n");
  const { places = {}, notes = [] } = made.beside;
  const [x = 0, y = 0] = places["Shop 2"] ?? [];
  expect(places["Cart 2"]).toEqual([x + 550, y]);
  expect(notes).toMatchObject([{ says: "2 Buy", at: [x - 300, y - 20] }]);
  expect(made.takes).toEqual(["Shop 2", "Cart 2", `"${notes[0]?.id}`]);
});

it("brings them to another board as they lay, with all that they repeat", () => {
  const { plain, own } = clip("Shop", "Cart");
  const { tree } = readText("Shop: screen, 390 x 844\n");
  const made = paste(lies(tree), plain, own);
  expect(after(tree, made)).toContain("Shop 2: screen, 390 x 844\n  Nav: 60 high, row\n");
  const { places = {} } = made.beside;
  expect(places["Cart"]).toEqual([(places["Shop 2"]?.[0] ?? 0) + 550, places["Shop 2"]?.[1]]);
  // An app or a chat can have changed the lines of it. Then it's only a drawing.
  expect(spreadIn('several {"at":{"Shop":[0,"x"]},"words":[]}\nShop: screen')).toBeUndefined();
  expect(spreadIn('several {"at":{\nShop: screen')).toBeUndefined();
  // A box can be called nearly so.
  expect(spreadIn("several offers: 90 high\n")).toBeUndefined();
  expect(paste(lies(tree), plain, 'several {"at":nothing\n').takes).toEqual(["Shop 2", "Cart"]);
});

it("brings only sentences back as sentences", () => {
  const { plain, own } = clip('"a');
  expect(plain).toBe("2 Buy");
  const { changes, beside, takes } = paste(lies(), plain, own);
  expect([changes, beside.notes?.map(({ says }) => says), takes?.length]).toEqual([
    ...[[], ["2 Buy"], 1],
  ]);
});

it("takes boxes of one page along, and two with the same name are still two", () => {
  const prices = clip("Home.Offers.Card.Price", "Home.Offers.Card 2.Price");
  expect(prices.plain).toBe('Price: text "5"\nPrice 2: text "7"\n');
  // Behind the last one of those that are selected, in the state in which that one is.
  const { plain, own } = clip("Home.Offers.Card", "Home.Offers.Badge");
  expect(plain).toBe('Card: 90 high\n  Price: text "5"\nBadge: 20 x 20, over Card, top right\n');
  const made = paste(lies(), plain, own, { behind: "Home.Offers.Badge" });
  expect(made.takes).toEqual(["Home.Offers.Card 3", "Home.Offers.Badge 2"]);
  expect(after(TREE, made)).toContain(`
    Badge: 20 x 20, over Card, top right
    Card 3: 90 high
      Price: text "5"
    Badge 2: 20 x 20, over Card 3, top right
`);
  // Without anything selected, both go into the page below the mouse, and the badge still lies on its card.
  const there = paste(lies(), plain, own, { at: [700, 400] });
  expect(after(TREE, there)).toContain(`
  Pay: button
  Card: 90 high
    Price: text "5"
  Badge: 20 x 20, over Shop.Card, top right
`);
});

it("says of a borrowed box on top that it lies on its page, alone and among several", () => {
  const { tree } = readText(`Desk: screen, 1280 x 800
  Sure: 300 wide, over Desk, middle
    Yes: button

Phone: screen, 390 x 844
  Hello: title
  Sure: same as Desk.Sure
`);
  const sure = "Sure: 300 wide, over Phone, middle\n  Yes: button\n";
  expect(clipOf(tree, "Phone.Sure")).toBe(sure);
  const { plain } = clipAll(
    { shown: tree, notes: new Map() },
    [],
    ["Phone.Sure", "Phone.Hello"],
    sizeOf,
  );
  expect(plain).toBe(`Hello: title\n${sure}`);
  // So on another board it lies on top as well, and doesn't stand in line.
  const { tree: other } = readText("Me: screen, 390 x 844\n");
  const { changes } = paste(lies(other), plain, undefined, { into: "Me" });
  expect(writeText(change(other, changes).tree)).toContain("  Sure: 300 wide, over Me, middle\n");
});

it("deletes several, and what only they need of each other goes along", () => {
  // Cart repeats what Shop repeats of Home. Nobody needs any of that once both are gone.
  const both = goneTogether(TREE, ["Shop", "Cart"]);
  expect(both).toMatchObject({ whole: undefined, says: undefined });
  expect(both.changes).toEqual([
    { do: "remove", box: "Cart" },
    { do: "remove", box: "Shop" },
  ]);
  // Somebody who stays gets it, and one hears where it is.
  const { changes, says } = goneTogether(TREE, ["Home", "Cart"]);
  expect(says).toBe('Their Nav stands on "Shop" now.');
  expect(writeText(change(TREE, changes).tree)).toBe(
    "Shop: screen, 390 x 844\n  Nav: 60 high, row\n    Logo: picture, 40 x 40\n  Pay: button\n",
  );
  const { tree } = readText("A: screen\n\nB: screen\n\nC: screen\n  Part: same as A\n");
  expect(goneTogether(tree, ["B", "A"]).says).toBe(
    'Everything on "A" stands on "C" now, where it\'s still needed.',
  );
});
