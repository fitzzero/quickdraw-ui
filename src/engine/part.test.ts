import { expect, it } from "vitest";
import {
  button,
  column,
  drawing,
  field,
  picture,
  row,
  screen,
  text,
  title,
  toggle,
} from "#draw/index";
import { isInTheWay } from "#engine/colors";
import { BARE, layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import { type Drawn, drawPart, newDrawn, type Pen, putSwatch, signAt } from "#engine/part";
import { BOX, CROSSED, DOTTED, PICTURE, SHAPE, Shapes } from "#engine/shape";
import { type Skin, SWATCH } from "#skin/skin";

const PHONE = { wide: 400, high: 800 };
/** One color for each kind of box. The last byte makes it something that one sees. */
const color = (number: number): number => number * 256 + 255;
const FILL = { screen: 1, row: 2, column: 3, button: 4, pressed: 5, off: 6, toggle: 7, shade: 8 };
const EDGE = color(20);
const SKIN: Skin = {
  ...BARE,
  names: {},
  paper: { ...BARE.paper, shade: color(FILL.shade) },
  kinds: {
    screen: { fill: color(FILL.screen) },
    row: { fill: color(FILL.row) },
    column: { fill: color(FILL.column), edge: EDGE, line: 1, round: 7 },
    button: {
      ...{ fill: color(FILL.button), pressed: color(FILL.pressed) },
      off: { fill: color(FILL.off), edge: 0, ink: 0 },
    },
    toggle: { fill: color(FILL.toggle), pressed: color(FILL.pressed), edge: EDGE, line: 1 },
    text: { fill: 0 },
    title: { fill: 0 },
    field: { fill: 0 },
    picture: { fill: 0, edge: EDGE, line: 2, crossed: true },
  },
};

/** Writes a shape for the words of a box, and one for its name, so that a test sees when it's asked. */
const pen: Pen = {
  write: (part, cell, _ink, shapes) => {
    if (part.words[cell.at] !== "") {
      shapes.box({ x: 0, y: 0, wide: 1, high: 1 }, { place: cell.place, fill: WORDS });
    }
  },
  name: (_part, cell, shapes) =>
    shapes.box({ x: 0, y: 0, wide: 1, high: 1 }, { place: cell.place, fill: NAME }),
  begin: () => undefined,
  oldest: () => 0,
  gone: () => 0,
};
const [WORDS, NAME] = [color(30), color(31)];

function draw(part: Part, pressed = -1, own: Pen = pen, from = 0): Drawn {
  const drawn = newDrawn();
  drawPart(part, SKIN.paper, own, drawn, pressed, from);
  return drawn;
}
/** What each shape is, by its colors. An edge counts when it's thicker than nothing. */
function said({ shapes: { words, count } }: Drawn): readonly string[] {
  const names = new Map<number, string>(
    Object.entries(FILL).map(([name, number]) => [color(number), name]),
  );
  names.set(WORDS, "words").set(NAME, "name").set(EDGE, "edge");
  return Array.from({ length: count }, (_, shape) => {
    const [more = 0, fill = 0, edge = 0] = words.subarray(shape * SHAPE + 6, shape * SHAPE + 9);
    return [fill, more >>> 16 > 0 ? edge : 0].flatMap((one) => names.get(one) ?? []).join(" ");
  });
}

const home = drawing({
  Home: screen({
    Head: row({ Title: title("Home"), New: button("New") }),
    List: column.rest.scrolls({ Chat: row.many.high(40)({ Name: text }) }),
    Foot: text("Foot"),
    Ask: column.over("Home").at("middle")({ Topic: field("Topic"), Create: button("Create") }),
  }),
});
const ask = { Topic: {}, Create: () => undefined };
const chat = { items: [1, 2], row: () => "Somebody" };

it("draws from back to front, in the order of a browser", () => {
  const { part } = layPage(home, "Home", PHONE, {
    skin: SKIN,
    values: { New: () => undefined, Chat: chat, Ask: ask },
  });
  const drawn = draw(part);
  expect(said(drawn)).toEqual([
    // The page, and what stands in it. What scrolls comes last.
    ...["screen", "row", "words", "button", "words", "words", "column"],
    // Its edge, over all of its rows. Then the names.
    ...["edge", "name", "name"],
    // The dialog lies over all of that, with its edge over what scrolls in it and its name on top.
    ...["shade", "column", "words", "button", "words", "edge", "name"],
  ]);
  // The rows go between the fill of the list and its edge.
  expect(drawn.cuts).toEqual([{ before: 7, at: part.list.cells.find(({ rows }) => rows)?.at }]);
});

it("draws one box by itself, with what is in it", () => {
  const { part } = layPage(home, "Home", PHONE, {
    skin: SKIN,
    values: { New: () => undefined, Chat: chat, Ask: ask },
  });
  const numberOf = (name: string): number =>
    part.list.cells.findIndex(({ box }) => box.name === name);
  expect(said(draw(part, -1, pen, numberOf("Head")))).toEqual([
    ...["row", "words", "button", "words", "name"],
  ]);
  // Without a dialog around them, those in it have no shade.
  expect(said(draw(part, -1, pen, numberOf("Create")))).toEqual(["button", "words"]);
  // They stand where they stand on their page.
  const [alone, whole] = [draw(part, -1, pen, numberOf("New")), draw(part)];
  expect(alone.shapes.floats[1]).toBe(whole.shapes.floats[3 * SHAPE + 1]);
});

it("lets a pen put something behind a box, and at one without a name, and choose its edge", () => {
  const tree = drawing({
    Home: screen({
      Low: row.high(50)({ In: row({ Go: button("Go") }), Out: picture.wide(40).high(40) }),
    }),
  });
  const { part } = layPage(tree, "Home", PHONE, { skin: SKIN, values: { Go: ask.Create } });
  const own: Pen = {
    ...pen,
    behind: (_part, { box, place }, shapes) => {
      if (box.name === "Go") {
        shapes.box({ x: 0, y: 0, wide: 1, high: 1 }, { place, fill: WORDS });
      }
    },
    // Boxes in a low row show no name.
    hasMore: (_part, { box }) => box.name === "In",
    isDotted: ({ box }) => box.name === "Out",
  };
  const [plain, drawn] = [draw(part), draw(part, -1, own)];
  expect(said(plain)).toEqual([
    ...["screen", "row", "row", "button", "words", "edge", "name", "name"],
  ]);
  expect(said(drawn)).toEqual([
    ...["screen", "row", "row", "words", "button", "words", "edge", "name", "name", "name"],
  ]);
  const halves = (k: number): readonly number[] =>
    [5, 6].map((shape) => (drawn.shapes.words[shape * SHAPE + k] ?? 0) >>> 16);
  expect(halves(5)).toEqual([BOX, CROSSED]);
  expect(halves(6).map((line) => line >= DOTTED)).toEqual([false, true]);
});

it("puts a sign or a round at the end of a field, in the middle of its height", () => {
  const { part, find } = layPage(
    drawing({
      Home: screen({
        Day: field("Choose a day").takes("date").wide(200),
        Ink: field("Choose a color").takes("color").wide(200).high(72),
      }),
    }),
    "Home",
    PHONE,
    { skin: { ...SKIN, kinds: { ...SKIN.kinds, field: { pad: [10, 12] } } } },
  );
  const [day, ink] = [find("Day"), find("Ink")];
  const { line } = day.look.words;
  // A sign that is 8 wide in these letters stands in the middle of the 12 that every sign has.
  expect(signAt(part, day, 8)).toEqual({
    ...{ x: (part.x[day.at] ?? 0) + 200 - 12 - 12 + 2, place: day.place },
    y: (part.y[day.at] ?? 0) + ((part.h[day.at] ?? 0) - line) / 2,
  });
  const shapes = new Shapes();
  putSwatch(part, ink, { ink: EDGE, chosen: color(7) }, shapes);
  const { size } = SWATCH;
  expect([...shapes.floats].slice(0, 4)).toEqual([
    ...[(part.x[ink.at] ?? 0) + 200 - 12 - size, (part.y[ink.at] ?? 0) + (72 - size) / 2],
    ...[size, size],
  ]);
});

it("leaves out what isn't there, with everything in it", () => {
  const { part } = layPage(home, "Home", PHONE, {
    skin: SKIN,
    values: { New: () => undefined, Chat: { ...chat, items: [] }, Ask: null },
  });
  const drawn = draw(part);
  expect(said(drawn)).not.toContain("shade");
  expect(said(drawn).filter((one) => one === "button")).toHaveLength(1);
  expect(drawn.cuts).toEqual([]);
});

it("shows how a button and a switch stand", () => {
  const tree = drawing({
    Home: screen({ Go: button("Go"), Dark: toggle("Dark"), Photo: picture.wide(40).high(40) }),
  });
  const values = (canGo: boolean, on: boolean): unknown => ({
    Go: canGo ? () => undefined : null,
    Dark: { on, onToggle: () => undefined },
  });
  const page = (canGo: boolean, on: boolean): Part =>
    layPage(tree, "Home", PHONE, { skin: SKIN, values: values(canGo, on) }).part;
  const [on, off] = [draw(page(true, true)), draw(page(false, false))];
  // The switch with its knob and its words, then the photo, and last the photo's name.
  const rest = ["edge", "words", "edge", "name"];
  expect(said(on)).toEqual(["screen", "button", "words", "pressed edge", ...rest]);
  expect(said(off)).toEqual(["screen", "off", "words", "toggle edge", ...rest]);
  // The knob goes from one side to the other.
  const knob = ({ shapes }: Drawn): number => shapes.floats[4 * SHAPE] ?? 0;
  expect([knob(off), knob(on)]).toEqual([3, 19]);
  expect((on.shapes.words[6 * SHAPE + 5] ?? 0) >>> 16).toBe(CROSSED);
  // Number 1 is the button, and somebody holds it down.
  expect(said(draw(page(true, true), 1))[1]).toBe("pressed");
});

it("draws boxes that lie over each other in the order of a browser", () => {
  const tree = drawing({
    Home: screen({
      // Much higher than its room, so everything in it lies over what comes below.
      Low: column.high(10)({
        Plain: button("Plain"),
        Dark: toggle("Dark"),
        Under: column({ Go: text("Go"), Hint: column.over("Home.Low.Under")({ A: button("A") }) }),
      }),
      Next: button("Next"),
    }),
  });
  const { part } = layPage(tree, "Home", PHONE, {
    skin: { ...SKIN, kinds: { ...SKIN.kinds, column: { fill: color(FILL.column) } } },
    values: {
      ...{ Plain: ask.Create, Next: ask.Create, Hint: { A: ask.Create } },
      Dark: { on: false, onToggle: ask.Create },
    },
  });
  expect(said(draw(part))).toEqual([
    ...["screen", "column", "button", "words", "button", "words"],
    // A switch, and a box that something can lie over, come after their neighbors.
    ...["toggle edge", "edge", "words", "column", "words"],
    ...["name", "name", "column", "button", "words", "name"],
  ]);
});

it("draws a picture that has come between a box and its edge, and until then its letter", () => {
  const tree = drawing({
    Home: screen({
      Photo: picture.wide(80).high(80),
      Other: picture.wide(80).high(80),
      Hint: text("Hi"),
    }),
  });
  const values = { Photo: { src: "/ada.png", says: "Ada" } };
  const { part } = layPage(tree, "Home", PHONE, { skin: SKIN, values });
  // Both have a cross. One of them has a letter, and the other one, that code says nothing about, its name.
  expect(said(draw(part))).toEqual(["screen", "words", "edge", "words", "edge", "name"]);
  const own: Pen = {
    ...pen,
    picture: (_part, { box, place }) =>
      box.name === "Photo"
        ? (shapes) => shapes.picture({ x: 0, y: 0, wide: 1, high: 1 }, PIECE, place)
        : undefined,
  };
  const { shapes } = draw(part, -1, own);
  const kinds = Array.from({ length: shapes.count }, (_, shape) => {
    return (shapes.words[shape * SHAPE + 5] ?? 0) >>> 16;
  });
  // Its cross is gone, and only the edge lies on the picture.
  expect(kinds).toEqual([BOX, BOX, PICTURE, BOX, CROSSED, BOX]);
  expect(shapes.words[3 * SHAPE + 7]).toBe(0);
  expect(shapes.words[3 * SHAPE + 8]).toBe(EDGE);
});
const PIECE = { u: 0, v: 0, wide: 1, high: 1 };

it("lets a hand through a word that code has placed, and through no other box that one sees", () => {
  const City = drawing({
    Home: screen({
      Panel: column({ About: text("The harbour").example }),
      Pier: text("Pier").example.placed,
      Clock: column.wide(90).placed({ Hour: text("12:00").example }),
    }),
  });
  const { part } = layPage(City, "Home", PHONE, {
    skin: { ...SKIN, placed: { fill: color(FILL.row) } },
  });
  const { cells } = part.list;
  const inTheWay = cells.filter((cell) => isInTheWay(part, cell)).map(({ box }) => box.name);
  expect(inTheWay).toEqual(["Home", "Panel", "Clock"]);
});
