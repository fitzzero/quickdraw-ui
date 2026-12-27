// Where new parts lie: in one row below all others, wherever somebody has moved that and whatever they call it.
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
  it("lies beside the others, one after another, and nothing says where the row begins once more", () => {
    const row = [
      words("parts", "Parts", -120, 1100),
      part("Card", 0, 1100),
      part("Side", 390, 1100),
    ];
    const more = { name: "More", wide: 50, high: 50 };
    expect(place([...PAGES, ...row], [NEW, more])).toEqual({
      places: { New: [780, 1100], More: [1070, 1100] },
    });
  });
  it("finds that row wherever somebody has moved it, and whatever they call it", () => {
    const row = [words("a", "All pieces", 2880, -400), part("Card", 3000, -400)];
    expect(place([...PAGES, ...row]).places?.["New"]).toEqual([3390, -400]);
    // Without a heading, too.
    expect(place([...PAGES, part("Card", 3000, -400)]).places?.["New"]).toEqual([3390, -400]);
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
      // Whatever lies below a row makes room by itself when a part in it is higher than all others there.
      const row = rowOfParts(TREE, spots);
      const band = Math.max(1, ...(row?.pages ?? []).map(({ high }) => high));
      for (const rect of rects) {
        const now = { ...rect, high: Math.min(rect.high, band) };
        const covered = spots.filter((one) => common(one, now) > 0).map(({ key }) => key);
        expect(covered, `${seed}: ${JSON.stringify(now)}`).toEqual([]);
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
