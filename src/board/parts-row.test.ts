// Where new parts lie: each in a line of its own below all others, wherever somebody has moved those and whatever they call them.
import { describe, expect, it } from "vitest";
import { notesIn, placesFor, rowOfParts } from "#board/parts-row";
import { common } from "#board/rect";
import { Dice } from "#board/robot";
import { type Spot, wordsSize } from "#board/rows";
import type { Beside } from "#board/wire";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

const { tree: TREE } = readText(`Home: screen, 390 x 844
  Card: same as Card
  Side: same as Side
Shop: screen, 390 x 844
Card: 300 x 80
Side: 200 x 600
Loose: 100 x 100
`);
const page = (key: string, x: number, y: number): Spot => ({ key, x, y, wide: 390, high: 844 });
const PAGES = [page("Home", 0, 0), page("Shop", 480, 0)];
const words = (id: string, says: string, x: number, y: number): Spot => ({
  ...{ key: `(${id})`, x, y },
  ...wordsSize(says),
  note: { id, says, at: [x, y] },
});
const part = (key: string, x: number, y: number, wide = 300, high = 80): Spot => ({
  ...{ key, x, y, wide, high },
});
const NEW = { name: "New", wide: 200, high: 100 };
/** The part of that name is there already, and it's the one that is to get a place. */
const withNew = (tree: Tree): Tree => ({ ...tree, boxes: [...tree.boxes, { name: "New" }] });
const place = (spots: readonly Spot[], all = [NEW], tree = withNew(TREE)): Beside =>
  placesFor(tree, spots, all, () => "id");

describe("a new part", () => {
  it("gets the row going, below everything, with its heading to the left of it", () => {
    const { places, notes = [] } = place([...PAGES, words("low", "Far below", 700, 1500)]);
    const { high } = wordsSize("Far below");
    const [x, y] = places?.["New"] ?? [0, 0];
    expect(x).toBe(0);
    expect(y).toBeGreaterThan(1500 + high + 100);
    const [left, top] = [-64 - wordsSize("Parts").wide, y];
    expect(notes).toEqual([{ id: "id", says: "Parts", at: [left, top] }]);
  });
  it("lies below the last one, each in a line of its own, also where the others lie in one row", () => {
    const row = [
      words("parts", "Parts", -120, 1100),
      part("Card", 0, 1100),
      part("Side", 390, 1100, 200, 600),
    ];
    const more = { name: "More", wide: 50, high: 50 };
    // Nothing says where they begin once more.
    expect(place([...PAGES, ...row], [NEW, more])).toEqual({
      places: { New: [0, 1810], More: [0, 2020] },
    });
    // The next one goes further down.
    const lines = [...row, part("Loose", 0, 1810, 100, 100)];
    expect(place([...PAGES, ...lines])).toEqual({ places: { New: [0, 2020] } });
  });
  it("leaves all looks of a part their room, beside that or below it", () => {
    const { tree } = readText(`Home: screen
  Bar: same as Bar
  Side: same as Side
Bar: row, 900 x 60
  Name: text, only in shown
  New name: field, only in changing
Side: 280 x 700
  Me: button, only in signed in
  "Sign in": link, only in signed out
`);
    const [bar, side] = [part("Bar", 0, 1100, 900, 60), part("Side", 0, 3000, 280, 700)];
    const under = place([page("Home", 0, 0), bar], [NEW], withNew(tree)).places?.["New"]?.[1] ?? 0;
    // Two bars, and the words above each of them.
    expect(under).toBeGreaterThan(1100 + 60 * 3 + 26 * 2 + 100);
    const at = (all: readonly Spot[], one = NEW, boxes = withNew(tree)): number =>
      placesFor(boxes, [page("Home", 0, 0), side, ...all], [one], () => "id").places?.[
        "New"
      ]?.[1] ?? Number.NaN;
    // They stand beside a high one, and are no higher than that. So the next one can be right below it.
    expect(at([])).toBe(3810);
    // Somebody has written something beside it. So the looks are below it, and the new one is below those.
    const said = words("a", "For whoever is signed out", 340, 3100);
    expect(at([said])).toBeGreaterThan(3700 + 300);
    // The new one has looks of its own, and those would be on another page.
    const states = { name: "New", wide: 280, high: 700 };
    const both = { ...tree, boxes: [...tree.boxes, { ...tree.boxes[2], name: "New" }] } as Tree;
    const shop = page("Shop", 400, 4300);
    expect([at([shop]), at([shop], states, both)]).toEqual([3810, 4300 + 844 + 110]);
  });
  it("finds that row wherever somebody has moved it, and whatever they call it", () => {
    const row = [words("a", "All pieces", 2880, -400), part("Card", 3000, -400)];
    expect(place([...PAGES, ...row]).places?.["New"]).toEqual([3000, -210]);
    // Without a heading, too.
    expect(place([...PAGES, part("Card", 3000, -400)]).places?.["New"]).toEqual([3000, -210]);
  });
  it("begins right after its heading when somebody has taken all parts out of there", () => {
    const all = [...PAGES, words("a", "Parts", 100, 2000)];
    const { places, notes } = place(all);
    expect(places?.["New"]?.[1]).toBe(2000);
    expect(places?.["New"]?.[0]).toBeGreaterThan(100 + wordsSize("Parts").wide);
    expect(notes).toBeUndefined();
  });
  it("doesn't take a row of boxes that no page shows for that", () => {
    expect(rowOfParts(TREE, [...PAGES, part("Loose", 0, 1100, 100, 100)])).toBeUndefined();
    // And neither one in which there are more pages than parts.
    expect(rowOfParts(TREE, [...PAGES, part("Card", 960, 0)])).toBeUndefined();
  });
  it("lies on nothing else, on 500 boards", () => {
    let count = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const dice = new Dice(seed);
      const at = (): number => dice.from(-2000, 2000);
      const spots = [
        ...["Home", "Shop"].map((key) => page(key, at(), at())),
        ...["Card", "Side"].map((key) =>
          part(key, at(), at(), dice.from(20, 900), dice.from(20, 900)),
        ),
        words("some", "Some words", at(), at()),
      ].filter(({ key }) => key === "Home" || dice.next() < 0.8);
      const all = [NEW, { name: "More", wide: dice.from(20, 900), high: dice.from(20, 900) }];
      const { places = {} } = place(spots, all);
      const rects = all.map(({ name, wide, high }) => {
        const [x = Number.NaN, y = Number.NaN] = places[name] ?? [];
        return { x, y, wide, high };
      });
      const [first, second] = rects;
      expect(first && second && common(first, second), `${seed}`).toBe(0);
      for (const rect of rects) {
        const covered = spots.filter((one) => common(one, rect) > 0).map(({ key }) => key);
        expect(covered, `${seed}: ${JSON.stringify(rect)}`).toEqual([]);
      }
      count += 1;
    }
    expect(count).toBe(500);
  });
});

it("keeps what somebody has said at a box that is in the part now, and says nothing twice", () => {
  const notes = new Map(
    [
      { id: "1", says: "Why so small?", on: "Shop.Card.Who" },
      { id: "2", says: "Larger", on: "Shop.Card.Go" },
      { id: "3", says: "Larger", on: "Card.Go" },
      { id: "4", says: "On the box itself", on: "Shop.Card" },
      { id: "5", says: "Elsewhere", on: "Shop.Foot" },
      { id: "6", says: "Free", at: [0, 0] as const },
    ].map((note) => [note.id, note]),
  );
  expect(notesIn({ notes }, new Map([["Shop.Card", "Card"]]))).toEqual([
    { id: "1", says: "Why so small?", on: "Card.Who" },
    { id: "2", says: null },
  ]);
});
