import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { Copy } from "#board/copy";
import { copiesOf } from "#board/copy-of";
import { Room } from "#board/room";
import { write } from "#board/write";

const TEXT = `Home: screen, 390 x 844
  Card: 80 high, row
    Photo: picture, 60 x 60
    "Save": button
  Foot: rest

Shop: screen, 390 x 844
  "Open": button
  Side: same as Home.Card
  Ask: 300 wide, over Shop, middle
    "Yes": button, 20 right of No
    "No": button

Open -> Ask: opens
Yes -> Home: goes there
Home -> Shop: goes there
`;
const { tree: TREE } = readText(TEXT);
/** One alone. */
function copyOf(tree: Tree, path: string): { box: string; changes: readonly Change[] } | undefined {
  const { boxes, changes } = copiesOf(tree, [path]);
  const box = boxes.get(path);
  return box === undefined ? undefined : { box, changes };
}
/** The drawing with one more box. It also goes to text and back. */
function after(tree: Tree, path: string): string {
  const { tree: next, wrong } = change(tree, copyOf(tree, path)?.changes ?? []);
  expect(wrong).toEqual([]);
  const text = writeText(next);
  expect(writeText(readText(text).tree)).toBe(text);
  return text;
}

it("puts the same box right behind the first one, with the next free name", () => {
  const once = after(TREE, "Home.Card");
  expect(once).toContain(`
  Card: 80 high, row
    Photo: picture, 60 x 60
    "Save": button
  Card 2: 80 high, row
    Photo: picture, 60 x 60
    "Save": button
  Foot: rest
`);
  // The next one stands behind the one that was copied, and not behind all others.
  const { tree } = readText(once);
  expect(copyOf(tree, "Home.Card")?.box).toBe("Home.Card 3");
  expect(after(tree, "Home.Card")).toMatch(/Card: [^]*Card 3: [^]*Card 2: [^]*Foot/);
  expect(copyOf(TREE, "Home.Gone")).toBeUndefined();
});

it("points into the copy wherever the first one pointed into itself", () => {
  expect(after(TREE, "Shop")).toContain(`
Shop 2: screen, 390 x 844
  "Open": button
  Side: same as Home.Card
  Ask: 300 wide, over Shop 2, middle
    "Yes": button, 20 right of Shop 2.No
    "No": button

Shop.Open -> Shop.Ask: opens
Shop.Yes -> Home: goes there
Home -> Shop: goes there
Shop 2.Open -> Shop 2.Ask: opens
Shop 2.Yes -> Home: goes there
`);
});

it("lets the copy say something else, and its name goes along", () => {
  const copy = new Copy("a", TREE);
  copy.make(copyOf(copy.shown, "Shop.Open")?.changes ?? []);
  copy.make(write(copy.shown, "Shop.Open 2", "Close"));
  expect(writeText(copy.shown)).toContain('  "Open": button\n  "Close": button\n');
  copy.undo();
  copy.undo();
  expect(writeText(copy.shown)).toBe(TEXT);
});

it("loses no copy when two hands make the same one in the same moment", () => {
  const room = new Room({ n: 0, text: TEXT, beside: {} }, () => 0);
  const copies = ["a", "b"].map((page) => new Copy(page, room.start()));
  for (const copy of copies) {
    copy.make(copyOf(copy.shown, "Shop")?.changes ?? []);
  }
  for (const copy of [...copies, ...copies]) {
    for (let sent = copy.next(); sent; sent = copy.next()) {
      const { stroke, isTaken, wrong } = room.take(sent, { id: copy.page, name: copy.page });
      if (stroke) {
        copies.forEach((one) => one.hear(stroke));
      }
      const n = stroke && { n: stroke.n };
      expect(copy.ack(sent.id, { ...n, ...(isTaken && { isTaken }), wrong })).toBeUndefined();
    }
  }
  const text = writeText(room.tree);
  expect(copies.map(({ shown }) => writeText(shown))).toEqual([text, text]);
  const names = room.tree.boxes.map(({ name }) => name).sort();
  expect(names).toEqual(["Home", "Shop", "Shop 2", "Shop 3"]);
  // Each of them has its own dialog, and its own button that opens it.
  for (const name of names.slice(1)) {
    expect(text).toContain(`over ${name}, middle`);
    expect(text).toContain(`${name}.Open -> ${name}.Ask: opens`);
  }
});

const TWO = `Home: screen, 390 x 844
  Top: 80 high
  Card: 80 high, row
    Photo: picture, 60 x 60
  Card 2: 80 high, row
    Photo: same as Home.Card.Photo
    Badge: 20 x 20, over Home.Card, bottom right
  Foot: rest

Shop: screen, 390 x 844
  Side: same as Home.Card
  "Open": button

Cart: screen, 390 x 844
  Side: same as Shop.Side
  "Pay": button

Open -> Cart: opens
Pay -> Shop: goes back
Cart -> Home: goes there
`;
const { tree: BOTH } = readText(TWO);

it("copies two pages that lead to each other, and the copies lead to each other", () => {
  const { changes, boxes } = copiesOf(BOTH, ["Cart", "Shop"]);
  const { tree, wrong } = change(BOTH, changes);
  expect(wrong).toEqual([]);
  expect([...boxes]).toEqual([
    ["Shop", "Shop 2"],
    ["Cart", "Cart 2"],
  ]);
  expect(tree.boxes.map(({ name }) => name)).toEqual(["Home", "Shop", "Cart", "Shop 2", "Cart 2"]);
  expect(writeText(tree)).toContain(`
Shop 2: screen, 390 x 844
  Side: same as Home.Card
  "Open": button

Cart 2: screen, 390 x 844
  Side: same as Shop 2.Side
  "Pay": button

Shop.Open -> Cart: opens
Cart.Pay -> Shop: goes back
Cart -> Home: goes there
Shop 2.Open -> Cart 2: opens
Cart 2.Pay -> Shop 2: goes back
Cart 2 -> Home: goes there
`);
});

it("puts the copies of boxes that stand side by side behind the last one of them", () => {
  const { changes, boxes } = copiesOf(BOTH, ["Home.Card", "Home.Card 2", "Home.Foot"]);
  const { tree, wrong } = change(BOTH, changes);
  expect(wrong).toEqual([]);
  expect([...boxes.values()]).toEqual(["Home.Card 3", "Home.Card 4", "Home.Foot 2"]);
  const [home] = tree.boxes;
  expect(home?.inside?.map(({ name }) => name)).toEqual([
    ...["Top", "Card", "Card 2", "Foot"],
    ...["Card 3", "Card 4", "Foot 2"],
  ]);
  // What one of them repeats of another one, or lies over, the copy repeats of its copy.
  const second = home?.inside?.find(({ name }) => name === "Card 4");
  expect(second?.inside).toMatchObject([{ same: "Home.Card 3.Photo" }, { over: "Home.Card 3" }]);
});

it("leaves the others where they are when two don't stand side by side", () => {
  const { tree } = change(BOTH, copiesOf(BOTH, ["Home.Foot", "Home.Top"]).changes);
  expect(tree.boxes[0]?.inside?.map(({ name }) => name)).toEqual([
    ...["Top", "Top 2", "Card", "Card 2", "Foot", "Foot 2"],
  ]);
});
