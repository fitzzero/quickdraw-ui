// Where a sketch finds the boxes around it. `browser/rects.spec.ts` holds the same against what each browser says.
import { expect, it } from "vitest";
import { column, drawing, each, picture, row, screen, text } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import type { Rect } from "#engine/shape";
import type { Host, Moment, Rows, Sketch, SketchRoom } from "#engine/sketch";
import { bones } from "#skin/bones";
import { sketch } from "#sketch/sketch";
import { Desk } from "#sketch/sketches";

const SIZE = { wide: 300, high: 200 };
const moment = (time: number): Moment => ({
  ...{ time, isCalm: false, isFlat: false, paper: bones.paper },
});
/** How far each box is scrolled, by its name. */
type Scrolled = Readonly<Record<string, number>>;
/** The items of a list are called by their numbers, as long as nobody says something else. */
const listIn =
  (home: Fixture, idOf?: (row: Part) => string | number): Host["listAt"] =>
  (part, at): Rows => {
    const rows = home.rowsAt(part, at);
    return { rows, idOf: idOf ?? ((one) => rows.indexOf(one)), isLong: false };
  };
/** Draws one picture after another of a page. */
function newPictures(home: Fixture, more: Partial<Host> = {}): (scrolled?: Scrolled) => void {
  let time = 0;
  const errors: unknown[] = [];
  const desk = new Desk({
    ...{ page: () => home.part, listAt: listIn(home) },
    ...{ report: (error) => errors.push(error), refresh: () => undefined },
    ...more,
  });
  return (scrolled = {}) => {
    time += 16;
    desk.begin(moment(time), {
      scrolledTo: ({ list }, at) => scrolled[list.cells[at]?.box.name ?? ""] ?? 0,
      // Of all rows, one sees the first ten.
      rowsOf: (part, at) => home.rowsAt(part, at).slice(0, 10),
    });
    for (const { at, box } of home.part.list.cells) {
      if (box.kind === "picture") {
        desk.shapesIn(home.part, at);
      }
    }
    expect(errors).toEqual([]);
  };
}
/** A sketch that asks this, and keeps what it hears. */
const asks = (then: (room: SketchRoom) => void): Sketch =>
  sketch("", (_, room) => then(room), { key: "asks" });

it("says where one sees a box, whichever way all around it is scrolled", () => {
  const Page = drawing({
    Home: screen({
      Beside: picture.wide(50).high(20),
      List: column.high(100).scrolls({
        Inside: picture.wide(50).high(20),
        Strip: row.high(40).scrolls({ Tile: text.wide(600).high(30) }),
        Card: text.high(300),
      }),
    }),
  });
  const [beside, inside]: [(Rect | undefined)[][], (Rect | undefined)[][]] = [[], []];
  const NAMES = ["Beside", "List", "Tile", "Card"];
  const home = layPage(Page, "Home", SIZE, {
    values: {
      Beside: asks(({ rectOf }) => beside.push(NAMES.map(rectOf))),
      Inside: asks(({ rectOf }) => inside.push(NAMES.map(rectOf))),
      Tile: "",
      Card: "",
    },
  });
  /** Where these are, counted from the corner of a box, and moved by so much. */
  const from = (own: string, moved: Readonly<Record<string, readonly [number, number]>> = {}) => {
    const [x = 0, y = 0] = home.place(own);
    const [across, down] = moved[own] ?? [0, 0];
    return NAMES.map((name) => {
      const [left = 0, top = 0, wide = 0, high = 0] = home.place(name);
      const [right, below] = moved[name] ?? [0, 0];
      return { x: left + right - x - across, y: top + below - y - down, wide, high };
    });
  };
  const draw = newPictures(home);
  draw();
  expect([beside, inside]).toEqual([[from("Beside")], [from("Inside")]]);
  // The list is scrolled down, and a strip in it to the side.
  draw({ List: 70, Strip: 25 });
  const now = { Inside: [0, -70], Tile: [-25, -70], Card: [0, -70] } as const;
  expect([beside.at(-1), inside.at(-1)]).toEqual([from("Beside", now), from("Inside", now)]);
  // Nothing has moved since then, so nobody draws anything.
  draw({ List: 70, Strip: 25 });
  expect([beside.length, inside.length]).toEqual([2, 2]);
});

it("goes along with what opens at its end, which counts below zero", () => {
  const Talk = drawing({
    Home: screen({
      Beside: picture.wide(50).high(20),
      Lines: column.high(100).scrollsFromTheEnd({ Old: text.high(150), New: text.high(50) }),
    }),
  });
  const seen: (number | undefined)[] = [];
  const home = layPage(Talk, "Home", SIZE, {
    values: { Beside: asks(({ rectOf }) => seen.push(rectOf("New")?.y)), Old: "", New: "" },
  });
  const draw = newPictures(home);
  draw();
  draw({ Lines: -30 });
  // It stands at the lower edge, and somebody who goes back pushes it down.
  expect(seen).toEqual([20 + 100 - 50, 20 + 100 - 50 + 30]);
});

it("draws nothing anew for somebody who scrolls when a sketch has asked for nothing", () => {
  const Page = drawing({
    Home: screen({
      List: column.high(100).scrolls({ Inside: picture.wide(50).high(20), Card: text.high(300) }),
    }),
  });
  let count = 0;
  const values = { Inside: asks(() => (count += 1)), Card: "" };
  const draw = newPictures(layPage(Page, "Home", SIZE, { values }));
  for (const List of [0, 10, 20]) {
    draw({ List });
  }
  expect(count).toBe(1);
});

const Shelves = drawing({
  Home: screen({
    Beside: picture.wide(50).high(20),
    Shelf: column.many.high(100)({
      Name: text.high(20),
      Books: row({ Book: text.wide(40).high(30).many }),
      Label: text.high(10),
    }),
  }),
});
/** Two shelves with three books each. A book is called by its shelf and its number there, such as 12. */
const shelves = (own: Sketch): Fixture =>
  layPage(Shelves, "Home", SIZE, {
    values: {
      Beside: own,
      Shelf: each([1, 2], () => ({ Name: "", Label: "", Book: each([1, 2, 3], () => "") })),
    },
  });

it("knows the box in the row of an item, also in a list in the rows of another one", () => {
  let found: readonly (Rect | undefined)[] = [];
  const home = shelves(
    asks(({ rectOf }) => {
      found = [
        ...[rectOf("Shelf", 2), rectOf("Label", 2), rectOf("Book", 23), rectOf("Book", 11)],
        ...[rectOf("Book", 41), rectOf("Shelf", 9), rectOf("Name"), rectOf("Beside", 2)],
      ];
    }),
  );
  const { at } = home.find("Shelf");
  const all = home.rowsAt(home.part, at);
  const idOf = (one: Part): number => {
    const own = all.indexOf(one);
    const shelf = all.findIndex((outer) => home.rowsAt(outer, booksIn(outer)).includes(one));
    return own >= 0
      ? own + 1
      : (shelf + 1) * 10 + home.rowsAt(all[shelf] as Part, booksIn(all[shelf])).indexOf(one) + 1;
  };
  const booksIn = (outer = all[0] as Part): number => home.find("Book", outer).at;
  const draw = newPictures(home, { listAt: listIn(home, idOf) });
  draw();
  const none = undefined;
  expect(found).toEqual([
    { x: 0, y: 20 + 100, wide: 300, high: 100 },
    { x: 0, y: 20 + 100 + 50, wide: 300, high: 10 },
    { x: 80, y: 20 + 100 + 20, wide: 40, high: 30 },
    { x: 0, y: 20 + 20, wide: 40, high: 30 },
    // Nobody has such an item, and no box of the page itself has this name. One that is in no list has nothing to do with an id.
    ...[none, none, none],
    { x: 0, y: 0, wide: 50, high: 20 },
  ]);
  // It's on its way to its place, and all that is in it goes along.
  (all[1] as Part).glide = { x: 3, y: -40, much: 0.5 };
  draw();
  expect(found.slice(0, 3)).toMatchObject([
    { x: 3, y: 80 },
    { x: 3, y: 130 },
    { x: 83, y: 100 },
  ]);
});

it("knows the boxes of the page below when it lies on top of that", () => {
  const Page = drawing({
    Home: screen({
      Card: text.high(30),
      Line: text.high(20).many,
      Top: picture.over("Home"),
      Note: column.wide(100).over("Home").at("top left")({
        Inside: picture.wide(50).high(20),
        Near: text.high(10),
      }),
    }),
  });
  let [top, inside]: (readonly (Rect | undefined)[])[] = [];
  const NAMES = ["Card", "Near"];
  const home = layPage(Page, "Home", SIZE, {
    values: {
      ...{ Card: "", Line: each([0, 1], () => "") },
      Top: asks(({ rectOf }) => (top = [...NAMES.map(rectOf), rectOf("Line", 1)])),
      Note: { Inside: asks(({ rectOf }) => (inside = NAMES.map(rectOf))), Near: "" },
    },
  });
  newPictures(home)();
  expect(top).toEqual([
    { x: 0, y: 0, wide: 300, high: 30 },
    // It also knows what is in the other things on top, as a sketch in the page does.
    { x: 0, y: 20, wide: 100, high: 10 },
    { x: 0, y: 30 + 20, wide: 300, high: 20 },
  ]);
  // One in a note only knows that note. Two of them never mix up their names.
  expect(inside).toEqual([undefined, { x: 0, y: 20, wide: 100, high: 10 }]);
});

it("goes through a list of thousands only once, and not again for each picture", () => {
  const Long = drawing({
    Home: screen({ Beside: picture.wide(50).high(20), Card: text.high(30).many }),
  });
  const COUNT = 5000;
  const items = Array.from({ length: COUNT }, (_, id) => id);
  const own = asks(({ rectOf }) => {
    for (const id of [3, 1000, 4999]) {
      expect(rectOf("Card", id)?.y).toBe(20 + 30 * id);
    }
  });
  const home = layPage(Long, "Home", SIZE, {
    values: { Beside: own, Card: each(items, () => "") },
  });
  const numbers = new Map(
    home.rowsAt(home.part, home.find("Card").at).map((one, number) => [one, number]),
  );
  let count = 0;
  const idOf = (one: Part): number => {
    count += 1;
    return numbers.get(one) ?? -1;
  };
  const draw = newPictures(home, { listAt: listIn(home, idOf) });
  for (let k = 0; k < 50; k++) {
    draw();
  }
  expect(count).toBe(COUNT);
});

it("asks the browser for a row of a long list that nobody sees, because the engine hasn't laid it out", () => {
  const Long = drawing({
    Home: screen({ Beside: picture.wide(50).high(20), Card: text.high(30).many }),
  });
  const items = Array.from({ length: 40 }, (_, id) => id);
  const found: (Rect | undefined)[] = [];
  const own = asks(({ rectOf }) => found.push(rectOf("Card", 5), rectOf("Card", 30)));
  const home = layPage(Long, "Home", SIZE, {
    values: { Beside: own, Card: each(items, () => "") },
  });
  const list = listIn(home);
  const rectIn: Host["rectIn"] = ({ list: { cells } }) =>
    cells.length > 1 ? { x: 7, y: 7, wide: 50, high: 20 } : { x: 7, y: 907, wide: 290, high: 33 };
  newPictures(home, {
    listAt: (part, at) => ({ ...(list(part, at) as Rows), isLong: true }),
    rectIn,
  })();
  expect(found).toEqual([
    { x: 0, y: 20 + 30 * 5, wide: 300, high: 30 },
    { x: 0, y: 900, wide: 290, high: 33 },
  ]);
});
