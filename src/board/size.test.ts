import { expect, it } from "vitest";
import { sitsAt } from "#bones/place";
import { type Facts, PLACES } from "#bones/tree";
import { factsFor, placeFor, type Slot } from "#board/size";

it("finds the word for every place", () => {
  for (const place of PLACES) {
    expect(placeFor(sitsAt(place, 0), sitsAt(place, 1))).toBe(place);
  }
  expect(placeFor("fill", "fill")).toBeUndefined();
  // "middle" alone means both, so the other direction says something as well.
  expect(placeFor("middle", "fill")).toBe("top middle");
  expect(placeFor("fill", "middle")).toBe("left middle");
});

/** A column, 400 wide and 800 high, with nothing in it. */
const EMPTY: Slot = {
  inner: { x: 0, y: 0, wide: 400, high: 800 },
  ...{ along: 1, gap: 10, isTaken: false },
};
const facts = (x: number, y: number, wide: number, high: number, slot = EMPTY): Facts =>
  factsFor({ x, y, wide, high }, slot, 10);

it("says nothing about a box that fills the room, and rounds the size of any other one", () => {
  expect(facts(4, 2, 391, 61)).toEqual({ high: 60 });
  expect(facts(4, 2, 201, 61)).toEqual({ wide: 200, high: 60 });
  expect(facts(4, 2, 3, 2)).toEqual({ wide: 8, high: 8 });
});

it("still fills the room when some is missing on both sides, but not with a whole bar on one", () => {
  const wide = { ...EMPTY, inner: { x: 0, y: 0, wide: 1000, high: 800 } };
  expect(facts(38, 0, 924, 60, wide)).toEqual({ high: 60 });
  expect(facts(76, 0, 924, 60, wide)).toEqual({ wide: 924, high: 60, at: "right" });
  expect(facts(0, 0, 924, 60, wide)).toEqual({ wide: 924, high: 60 });
});

it("takes the rest between two neighbors, but nothing that is gone already", () => {
  expect(facts(2, 6, 390, 790)).toEqual({ rest: true });
  expect(facts(2, 6, 390, 790, { ...EMPTY, isTaken: true })).toEqual({ high: 792 });
  expect(facts(2, 6, 390, 790, { ...EMPTY, isEndless: true })).toEqual({ high: 792 });
  // Together with others, somebody leaves room that nobody has taken yet.
  expect(facts(2, 6, 390, 790, { ...EMPTY, isFull: false })).toEqual({ high: 792 });
});

it("sits where it was drawn", () => {
  expect(facts(150, 370, 100, 60)).toEqual({ wide: 100, high: 60, at: "middle" });
  expect(facts(290, 730, 100, 60)).toEqual({ wide: 100, high: 60, at: "bottom right" });
  expect(facts(290, 20, 100, 60)).toEqual({ wide: 100, high: 60, at: "right" });
  expect(facts(2, 730, 390, 60)).toEqual({ high: 60, at: "bottom" });
  // "middle" means both directions, so here the box needs a width.
  expect(facts(2, 370, 390, 60)).toEqual({ wide: 400, high: 60, at: "middle" });
});

it("lets a line of text follow the one before it, also when somebody leaves a bit of room", () => {
  const before = { rect: { x: 0, y: 0, wide: 268, high: 24 }, side: "start" } as const;
  const inner = { x: 0, y: 0, wide: 268, high: 104 };
  const card: Slot = { ...EMPTY, inner, gap: 8, before };
  // 26 pixels further down than the first line would have it. Without that line, it's the middle of the card.
  expect(facts(1, 58, 266, 28, card)).toEqual({ high: 28 });
  expect(facts(1, 38, 266, 28, { ...EMPTY, inner })).toEqual({ wide: 268, high: 28, at: "middle" });
  // Right at the lower edge it stays there, and so does something that is no line.
  expect(facts(1, 74, 266, 28, card)).toEqual({ high: 28, at: "bottom" });
  const high = { ...card, inner: { ...inner, high: 200 } };
  expect(facts(1, 78, 60, 60, high)).toEqual({ wide: 60, high: 60, at: "left middle" });
});

it("goes along with a neighbor in the middle, or with the one at the end", () => {
  const middle = { rect: { x: 150, y: 370, wide: 100, high: 60 }, side: "middle" } as const;
  // Between the top and the one in the middle.
  expect(facts(150, 300, 100, 60, { ...EMPTY, after: middle }).at).toBe("middle");
  expect(facts(150, 20, 100, 60, { ...EMPTY, after: middle }).at).toBe("top middle");
  // Between that one and the bottom. Behind it, no word is needed.
  expect(facts(150, 440, 100, 60, { ...EMPTY, before: middle }).at).toBe("top middle");
  expect(facts(150, 720, 100, 60, { ...EMPTY, before: middle }).at).toBe("bottom middle");
});

it("needs its own size in a row that is lower than it is", () => {
  const row: Slot = { ...EMPTY, inner: { x: 0, y: 0, wide: 400, high: 26 }, along: 0 };
  expect(facts(0, 0, 100, 44, row)).toEqual({ wide: 100 });
  expect(facts(0, 0, 100, 44, { ...row, canGrow: true })).toEqual({ wide: 100, high: 44 });
});

it("needs no word for a button in the middle of a row, but one for the top and a size for all of it", () => {
  const inner = { x: 0, y: 0, wide: 400, high: 200 };
  const before = { rect: { x: 0, y: 0, wide: 100, high: 200 }, side: "start" } as const;
  const slot: Slot = { ...EMPTY, inner, along: 0, before };
  const what = { name: "Go", kind: "button" } as const;
  const drawn = (x: number, y: number, wide: number, high: number): Facts =>
    factsFor({ x, y, wide, high }, slot, 10, what);
  expect(drawn(112, 84, 80, 44)).toEqual({ wide: 80, high: 44 });
  expect(drawn(112, 4, 80, 44)).toEqual({ wide: 80, high: 44, at: "top" });
  expect(drawn(112, 154, 80, 44)).toEqual({ wide: 80, high: 44, at: "bottom" });
  expect(drawn(318, 78, 80, 44)).toEqual({ wide: 80, high: 44, at: "right" });
  expect(drawn(215, 78, 80, 44)).toEqual({ wide: 80, high: 44, at: "middle" });
  expect(drawn(112, 2, 80, 196)).toEqual({ wide: 80, high: 200 });
  expect(drawn(112, 78, 286, 44)).toEqual({ rest: true, high: 44 });
  // A picture without a height fills the row, and any other one says its height.
  const photo = { name: "Photo", kind: "picture" } as const;
  expect(factsFor({ x: 112, y: 2, wide: 80, high: 196 }, slot, 10, photo)).toEqual({ wide: 80 });
  expect(factsFor({ x: 112, y: 78, wide: 80, high: 44 }, slot, 10, photo)).toEqual({
    ...{ wide: 80, high: 44 },
  });
});
