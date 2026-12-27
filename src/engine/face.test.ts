import { expect, it } from "vitest";
import {
  button,
  column,
  drawing,
  type Fill,
  fill,
  picture,
  type Picture,
  row,
  screen,
  text,
} from "#draw/index";
import { type Face, faceOf, fitted, isTooLarge, letterIn, letteringOf } from "#engine/face";
import { BARE } from "#engine/fixture";
import { newPart, take } from "#engine/given";
import { canBePressed, type Cell, isFace, isRaised, type Page, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";

const Shop = drawing({
  Shop: screen({
    Logo: picture.wide(32).high(32),
    Cat: picture("A cat in a lamp").wide(40),
    Way: picture.to("Shop"),
    Frame: picture.column({ Play: button("Play") }),
    Hall: picture.wide(300).high(80),
    Photo: picture.many,
    Hint: text("Hello"),
    Person: row.many({ Face: picture, Name: text }),
  }),
});
const nothing = (): void => undefined;
const page = (skin: Skin = BARE): Page => prepare(Shop, "Shop", skin);
const cellOf = ({ cells }: Pick<Page, "cells">, name: string): Cell =>
  cells.find(({ box, rows }) => box.name === name && !rows) as Cell;

/** What code gave to one box, as the engine and the HTML see it. */
function given(name: string, value: unknown): Face | undefined {
  const own = page();
  const part = newPart(own);
  take(part, { [name]: value });
  return faceOf(part, cellOf(own, name));
}
const none = { isWhole: false, isLarge: false };

it("knows what a picture shows, whatever code leaves out", () => {
  const src = "/ada.png";
  const ada = { says: "Ada", letter: "Ada" };
  expect(given("Logo", { src, says: "Ada" })).toEqual({ src, ...ada, ...none });
  expect(given("Logo", { src, says: "", fit: "whole" })).toEqual({
    ...{ src, says: "", letter: "", isWhole: true, isLarge: false },
  });
  for (const no of [null, undefined, ""]) {
    expect(given("Logo", { src: no, says: "Ada" })).toEqual({ src: undefined, ...ada, ...none });
  }
  // Without types, code can forget what it says. Then it's what the drawing says.
  const cat = "A cat in a lamp";
  expect(given("Cat", { src })).toEqual({ src, says: cat, letter: cat, ...none });
  expect(given("Way", { src, says: "Home", onPress: nothing })).toMatchObject({
    src,
    says: "Home",
  });
});

it("shows another letter than the one of what it says, or none, or one that nobody hears", () => {
  const src = "/ada.png";
  expect(given("Logo", { src, letter: "Ada" })).toEqual({ src, says: "", letter: "Ada", ...none });
  expect(given("Logo", { src: null, letter: "Ada" })).toMatchObject({ says: "", letter: "Ada" });
  expect(given("Logo", { src, says: "Lamps", letter: "" })).toMatchObject({
    ...{ says: "Lamps", letter: "" },
  });
  // Whoever hears it still hears what the drawing says.
  expect(given("Cat", { src, letter: "Tom" })).toMatchObject({
    ...{ says: "A cat in a lamp", letter: "Tom" },
  });
});

it("leaves a picture alone that code says nothing about, and every other box", () => {
  for (const no of [undefined, null, {}, nothing, "/ada.png", { onPress: nothing }]) {
    expect(given("Logo", no)).toBeUndefined();
  }
  expect(given("Hint", { src: "/ada.png", says: "Ada" })).toBeUndefined();
  expect(given("Frame", { src: "/ada.png", says: "Ada" })).toBeUndefined();
  // Nobody gives anything to a page on a board.
  const board = prepare(Shop, "Shop", BARE, null);
  expect(board.cells.filter(isFace)).toEqual([]);
  expect(
    page()
      .cells.filter(isFace)
      .map(({ box }) => box.name),
  ).toEqual("Logo Cat Way Hall".split(" "));
});

it("has no picture for a box that is larger than 256 pixels in one direction", () => {
  const says = "Hall";
  expect(given("Hall", { src: "/hall.png", says })).toEqual({
    ...{ src: undefined, says, letter: says, isWhole: false, isLarge: true },
  });
  expect(given("Hall", { src: null, says })?.isLarge).toBe(false);
  expect([isTooLarge(256, 256), isTooLarge(20, 257), isTooLarge(256.5, 20)]).toEqual([
    ...[false, true, true],
  ]);
});

it("lies over its neighbors as in a browser, and only some of them can be pressed", () => {
  const { cells } = page();
  const names = (is: (cell: Cell) => boolean): readonly string[] =>
    cells
      .filter(({ box, rows }) => box.kind === "picture" && !rows)
      .filter(is)
      .map(({ box }) => box.name);
  expect(names(isRaised)).toEqual("Logo Cat Way Hall".split(" "));
  expect(names(canBePressed)).toEqual(["Way"]);
  const rows = cells.flatMap((cell) => cell.rows?.cells ?? []);
  expect(rows.filter(canBePressed).map(({ box }) => box.name)).toEqual(
    "Photo Person Name".split(" "),
  );
});

it.each([
  ["Ada Lovelace", "A"],
  ["ada", "a"],
  ["(Ben)", "B"],
  ["  · Émile", "É"],
  ["E\u0301mile", "E\u0301"],
  ["雨の音", "雨"],
  ["صباح الخير", "ص"],
  ["किरण", "कि"],
  ["7 lamps", "7"],
  ["🧦 Lost and found", "🧦"],
  ["👩🏽‍🚀 Uma", "👩🏽‍🚀"],
  ["❤️ Book club", "❤️"],
  ["🇫🇮 Tove", "T"],
  ["…", ""],
  ["", ""],
])("finds the first letter of %s", (says, letter) => {
  expect(letterIn(says)).toBe(letter);
});

it("makes that letter as large as its box is, as far as somebody says that", () => {
  const Sizes = drawing({
    Sizes: screen({
      Small: picture.wide(36).high(36),
      Odd: picture.wide(61).high(33),
      Wide: picture.high(120),
      Huge: picture.wide(400).high(300),
      Open: picture,
      Line: row({ Rest: picture.rest }),
      Box: column({ Go: button("Go") }),
    }),
  });
  const letters = (name: string, skin = BARE): readonly number[] => {
    const { size, line } = letteringOf(cellOf(prepare(Sizes, "Sizes", skin), name));
    return [size, line];
  };
  // Above and below it there are whole pixels.
  expect(letters("Small")).toEqual([15, 20]);
  expect(letters("Odd")).toEqual([14, 19]);
  expect(letters("Wide")).toEqual([50, 64]);
  expect(letters("Huge")).toEqual([108, 136]);
  // Nobody says how large this is, so its words are as large as everywhere.
  expect(letters("Rest")).toEqual([10, 14]);
  const icons = { ...BARE, kinds: { picture: { wide: 24, high: 24 } } };
  expect(letters("Open", icons)).toEqual([10, 14]);
  const cell = cellOf(prepare(Sizes, "Sizes", icons), "Small");
  expect(letteringOf(cell)).toMatchObject({ caps: true, track: 0, weight: BARE.words.weight });
});

it("fills a box with a picture, or puts all of it in there", () => {
  const [box, photo] = [
    { wide: 100, high: 50 },
    { wide: 300, high: 300 },
  ];
  expect(fitted(box, photo, false)).toEqual({ x: 0, y: -25, wide: 100, high: 100 });
  expect(fitted(box, photo, true)).toEqual({ x: 25, y: 0, wide: 50, high: 50 });
  expect(fitted(box, { wide: 10, high: 5 }, true)).toEqual({ x: 0, y: 0, wide: 100, high: 50 });
});

it("takes the picture of a person as an app has it", () => {
  interface User {
    readonly name: string;
    readonly image?: string | null;
  }
  const Row = ({ name, image }: User): Fill<typeof Shop, "Person"> => ({
    ...{ Name: name, Face: { src: image, says: name } },
  });
  const Logo: Picture = { src: "/logo.svg", says: "" };
  const filled = fill(Shop, "Shop", {
    ...{ Logo, Way: nothing, Play: nothing },
    Photo: { items: [], row: () => ({}), shared: undefined },
    Person: { items: [1], row: () => Row({ name: "Ada" }), shared: undefined },
  });
  const part = newPart(page());
  take(part, filled.values);
  expect(faceOf(part, cellOf(page(), "Logo"))).toMatchObject({ src: "/logo.svg", says: "" });
});
