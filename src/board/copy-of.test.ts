import { expect, it } from "vitest";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { Copy } from "#board/copy";
import { copyOf } from "#board/copy-of";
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
  const room = new Room({ n: 0, text: TEXT, beside: {} });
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
