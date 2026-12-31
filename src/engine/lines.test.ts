import { describe, expect, it } from "vitest";
import type { Box, Facts } from "#bones/tree";
import { button, column, drawing, field, row, same, screen } from "#draw/index";
import { BARE, layPage } from "#engine/fixture";
import { longOf } from "#engine/lines";
import { type Cell, type Page, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { larger, type Skin } from "#skin/skin";

const fieldWith = (facts: Facts): Box => ({ name: "Note", kind: "field", ...facts });
it.each<[says: string, facts: Facts, inColumn: object | undefined, inRow?: object]>([
  ["nothing", {}, undefined],
  ["one line", { lines: 1 }, undefined],
  ["up to one line", { lines: { upTo: 1 } }, undefined],
  ["six lines", { lines: 6 }, { lines: 6 }],
  ["up to five", { lines: { upTo: 5 } }, { upTo: 5 }],
  // As high as somebody draws a field that has one line.
  ["64 high", { high: 64 }, undefined],
  ["65 high", { high: 65 }, {}],
  // In a row, that's only how wide it is.
  ["the rest", { rest: true }, {}, undefined],
  // On top of something, there is no rest.
  ["the rest on top", { rest: true, over: "Home" }, undefined],
  // Only a part used again can say several of them.
  ["the rest and six lines", { rest: true, lines: 6 }, {}, { lines: 6 }],
  ["low, and six lines", { high: 40, lines: 6 }, undefined],
  ["high, and up to five", { high: 200, lines: { upTo: 5 } }, {}],
])("knows how high a field gets that says: %s", (_, facts, inColumn, ...more) => {
  const [inRow] = more.length > 0 ? more : [inColumn];
  expect(longOf(fieldWith(facts), false)).toEqual(inColumn);
  expect(longOf(fieldWith(facts), true)).toEqual(inRow);
});
it("leaves one line to what never has more, however high it's drawn", () => {
  for (const takes of [
    ...(["password", "new password", "date", "birthday", "time", "color"] as const),
    ...(["files", "picture"] as const),
  ]) {
    for (const facts of [{ high: 200 }, { rest: true }, { lines: 4 }] satisfies readonly Facts[]) {
      expect(longOf(fieldWith({ ...facts, takes }), false)).toBeUndefined();
    }
  }
  expect(longOf(fieldWith({ high: 200, takes: "street" }), false)).toEqual({});
});
it("asks only a field about its lines", () => {
  expect(longOf({ name: "Note", kind: "text", high: 200 }, false)).toBeUndefined();
  expect(longOf({ name: "Note", rest: true }, false)).toBeUndefined();
});

const Notes = drawing({
  Notes: screen({
    One: field("One"),
    Six: field("Six").lines(6),
    Grows: field("Grows").linesUpTo(5),
    High: field("High").high(200),
    Bar: row({ Side: field("Side").rest, Other: field("Other").rest.lines(3) }),
    Holds: field.row.lines(2)({ Go: button("Go") }),
    List: column.scrolls.high(300)({ Row: field.many.lines(2) }),
    Rest: field("Rest").rest,
  }),
  Phone: screen({ Bar: row({ Six: same("Notes.Six"), High: same("Notes.Grows").high(90) }) }),
});
const cellOf = (page: Page, name: string): Cell =>
  page.cells.find(({ box: { name: own } }) => own === name) as Cell;

describe("in a page", () => {
  const page = prepare(Notes, "Notes", bones);
  it("knows which fields are for many lines, and gives their words a place of their own", () => {
    const long = page.cells.filter(({ rolls }) => rolls !== undefined);
    expect(long.map(({ box, rolls, upTo }) => [box.name, rolls, upTo])).toEqual([
      ["Six", 1, undefined],
      ["Grows", 2, 5],
      ["High", 3, undefined],
      ["Other", 4, undefined],
      ["Rest", 6, undefined],
    ]);
    // What scrolls and what rolls count together, so a number says which one is meant.
    const { scrollers, cells } = page;
    expect(scrollers.map((at) => cells[at]?.box.name)).toEqual([
      ...["Six", "Grows", "High", "Other", "List", "Rest"],
    ]);
    // A list has nothing to write into, and each of its rows does. Those count for themselves.
    const { rolls, rows } = cellOf(page, "Row");
    expect([rolls, rows?.cells[0]?.rolls, rows?.scrollers]).toEqual([undefined, 1, [0]]);
  });

  it("adds exactly one line for each, and the first one stands where the only one of others does", () => {
    const { line } = cellOf(page, "One").look.words;
    const [one, six] = [cellOf(page, "One").look, cellOf(page, "Six").look];
    expect(six.padY * 2 + line).toBe(one.high);
    expect(cellOf(page, "Six").size).toEqual([-1, one.high + 5 * line]);
    expect(cellOf(page, "Other").size).toEqual([-1, one.high + 2 * line]);
    expect(cellOf(page, "Grows").size).toEqual([-1, -1]);
    expect(cellOf(page, "High").size).toEqual([-1, 200]);
    // Also for somebody who needs larger words.
    const big = prepare(Notes, "Notes", larger(bones, 1.5));
    const { look, size } = cellOf(big, "Six");
    expect(size[1]).toBe(look.padY * 2 + 6 * look.words.line);
    expect(look.words.line).toBe(33);
  });

  it("asks a part used again for its lines, unless it says a height itself", () => {
    const phone = prepare(Notes, "Phone", bones);
    expect(cellOf(phone, "Six").size[1]).toBe(cellOf(page, "Six").size[1]);
    expect(cellOf(phone, "High")).toMatchObject({ size: [-1, 90], upTo: undefined });
  });
});

/** A field without anything typed is 30 high there, and each line more is 20. */
const FIELDS: Skin = { ...BARE, kinds: { field: { high: 30, pad: [0, 5] }, button: { high: 30 } } };
const lay = (boxes: Exclude<Parameters<typeof screen>[0], string>, typed: number) =>
  layPage(
    drawing({ Home: screen(boxes) }),
    "Home",
    { wide: 400, high: 300 },
    {
      ...{ skin: FIELDS, typed: { Say: typed } },
    },
  ).place;

it.each([
  [0, 30],
  [1, 30],
  [2, 50],
  [5, 110],
  [6, 110],
])("grows with what somebody writes, and all else makes room: %i lines", (typed, high) => {
  const place = lay({ List: column.rest, Say: field("Say").linesUpTo(5), Name: field("A") }, typed);
  expect(place("Say")).toEqual([0, 270 - high, 400, high]);
  expect(place("List")).toEqual([0, 0, 400, 270 - high]);
  expect(place("Name")).toEqual([0, 270, 400, 30]);
});

it("keeps a button beside it where the drawing says", () => {
  const Say = field("Say").rest.linesUpTo(5);
  const topAt = (place: "top" | "middle" | "bottom"): number | undefined =>
    lay({ Bar: row({ Say, Go: button("Go").at(place) }) }, 4)("Go")[1];
  expect([topAt("top"), topAt("middle"), topAt("bottom")]).toEqual([0, 30, 60]);
});

it("gets no higher than the box around it", () => {
  const boxes = { Bar: row.high(60)({ Say: field("Say").rest.linesUpTo(5) }) };
  expect(lay(boxes, 5)("Say")).toEqual([0, 0, 400, 60]);
});

it("stays in what it lies on, and is there in full as long as it fits", () => {
  const tree = drawing({
    Home: screen({ Say: field("Say").linesUpTo(50).over("Home").at("bottom") }),
  });
  const placeWith = (typed: number): readonly number[] =>
    layPage(
      tree,
      "Home",
      { wide: 400, high: 300 },
      { skin: FIELDS, values: { Say: {} }, typed: { Say: typed } },
    ).place("Say");
  expect(placeWith(3)).toEqual([0, 230, 400, 70]);
  expect(placeWith(40)).toEqual([0, 0, 400, 300]);
});
