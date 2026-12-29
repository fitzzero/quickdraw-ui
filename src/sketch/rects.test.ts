// Where a sketch finds the boxes around it. `browser/rects.spec.ts` holds the same against what each browser says.
import { expect, it } from "vitest";
import { column, drawing, picture, row, screen, text } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import type { Rect } from "#engine/shape";
import type { Moment, Sketch, SketchRoom } from "#engine/sketch";
import { bones } from "#skin/bones";
import { sketch } from "#sketch/sketch";
import { Desk } from "#sketch/sketches";

const SIZE = { wide: 300, high: 200 };
const moment = (time: number): Moment => ({
  ...{ time, isCalm: false, isFlat: false, paper: bones.paper },
});
/** How far each box is scrolled, by its name. */
type Scrolled = Readonly<Record<string, number>>;
/** Draws one picture after another of a page, and says how often a sketch in it was drawn. */
function newPictures(home: Fixture): (scrolled?: Scrolled) => void {
  let time = 0;
  const errors: unknown[] = [];
  const desk = new Desk({
    ...{ page: () => home.part, rowWith: () => undefined },
    ...{ report: (error) => errors.push(error), refresh: () => undefined },
  });
  return (scrolled = {}) => {
    time += 16;
    desk.begin(moment(time), {
      scrolledTo: ({ list }, at) => scrolled[list.cells[at]?.box.name ?? ""] ?? 0,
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
