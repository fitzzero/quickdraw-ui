// Which numbers there are on a slider, where its knob stands for one of them, and what is drawn of that in flat colors.
import { describe, expect, it } from "vitest";
import { column, drawing, row, screen, slider, text } from "#draw/index";
import { BARE, layPage } from "#engine/fixture";
import type { Slide } from "#engine/flesh";
import { SHAPE, Shapes } from "#engine/shape";
import { putSlide, rangeOf, shareOf, slideIn } from "#engine/slider";
import { larger, type Skin } from "#skin/skin";

const go = (): void => undefined;

describe("the numbers of a slider", () => {
  it("go from 0 to 100 in steps of 1, as long as code says nothing else", () => {
    const usual = { least: 0, most: 100, step: 1 };
    expect(rangeOf({ value: 3, onChoose: go })).toEqual(usual);
    expect(rangeOf({ least: -5, most: 5, step: 0.5 })).toEqual({ least: -5, most: 5, step: 0.5 });
    // A server can send anything, and no step leads backward or nowhere.
    for (const odd of ["7", null, Number.NaN, Infinity, {}, [7]]) {
      expect(rangeOf({ least: odd, most: odd, step: odd }), String(odd)).toEqual(usual);
    }
    expect([0, -2].map((step) => rangeOf({ step }).step)).toEqual([1, 1]);
    expect([undefined, null, "x", 7].map(rangeOf)).toEqual([usual, usual, usual, usual]);
  });

  it("say how far the knob is, and it stands at the nearest one that a step leads to", () => {
    const shares = (more: object, ...values: readonly unknown[]): readonly unknown[] =>
      values.map((value) => shareOf({ ...more, value }));
    expect(shares({ step: 5 }, 0, 30, 32, 32.5, 33, 100)).toEqual([0, 0.3, 0.3, 0.35, 0.35, 1]);
    expect(shares({ least: 20, most: 40 }, 20, 25, 40)).toEqual([0, 0.25, 1]);
    // Out of the way, it stays at the end.
    expect(shares({ least: 20, most: 40 }, 19, -1e9, 41, 1e9)).toEqual([0, 0, 1, 1]);
    // No step of 3 leads to 10, so the last number is 9.
    expect(shares({ most: 10, step: 3 }, 8, 9, 10)).toEqual([0.9, 0.9, 0.9]);
    // Computers count in halves, and 0.1 is none. All the same, ten steps of 0.1 lead to 1.
    expect(shares({ most: 1, step: 0.1 }, 0.3, 0.7, 1)).toEqual([0.3, 0.7, 1]);
  });

  it("has no knob as long as there is no number, and none can break it", () => {
    for (const value of [null, undefined, "30", Number.NaN, Infinity, {}, true]) {
      expect(shareOf({ value, onChoose: go }), String(value)).toBeUndefined();
    }
    // Nobody can choose anything between these.
    expect(shareOf({ value: 5, least: 7, most: 7 })).toBe(0);
    expect(shareOf({ value: 5, least: 9, most: 1 })).toBe(0);
    // Someone pulls it, and it's not yet what code says.
    expect(shareOf({ value: null, onChoose: go }, 40)).toBe(0.4);
  });
});

const Sound = drawing({
  Sound: screen({ Loud: slider, "Loud mistake": text("Too loud").for("Loud").onlyIn("wrong") }),
});
/** Each of these colors says what it is for. */
const [LINE, EDGE, BAR, KNOB, HELD, DEAD, GRAY, BAD] = [
  ...[0x11111101, 0x22222202, 0x33333303, 0x44444404, 0x55555505, 0x66666606, 0x77777707],
  0x88888808,
] as const;
const skin: Skin = {
  ...BARE,
  kinds: {
    slider: {
      ...{ pad: [3, 10], high: 44, fill: LINE, edge: EDGE, line: 1, pressed: HELD },
      on: { fill: BAR, edge: KNOB, ink: 0 },
      off: { fill: DEAD, edge: GRAY, ink: 0 },
      wrong: { fill: LINE, edge: BAD, ink: 0 },
    },
  },
};
/** What one sees of a slider that is 200 wide, and what is drawn of that. */
function see(
  given: object,
  isHeld = false,
): { readonly slide: Slide; readonly colors: readonly number[] } {
  const Loud = { value: null, onChoose: go, ...given };
  const { part, find } = layPage(
    Sound,
    "Sound",
    { wide: 200, high: 300 },
    { skin, values: { Loud } },
  );
  const [cell, shapes] = [find("Loud"), new Shapes()];
  const slide = slideIn(part, cell, shareOf(Loud));
  putSlide(part, cell, slide, shapes, isHeld);
  // Its color is the eighth of the numbers of a shape.
  const colors = Array.from({ length: shapes.count }, (_, k) => shapes.words[k * SHAPE + 7] ?? 0);
  return { slide, colors };
}

describe("what one sees of a slider", () => {
  const line = { x: 10, y: 19, wide: 180, high: 6 };

  it("is a line in the middle of its box, a bar up to the knob, and that", () => {
    expect(see({ value: 0 }).slide).toEqual({
      line,
      // It ends below the middle of the knob, so nobody sees where.
      bar: { ...line, wide: 10 },
      knob: { x: 10, y: 12, wide: 20, high: 20 },
    });
    expect(see({ value: 50 }).slide.knob?.x).toBe(90);
    // At the end, it stands on the line as a whole.
    expect(see({ value: 100 }).slide.knob?.x).toBe(170);
    expect(see({ value: null }).slide).toEqual({ line });
  });

  it("goes around the line where something is wrong with it, so one sees that beside the bar as well", () => {
    const { slide } = see({ value: 50, wrong: true });
    expect(slide.line).toEqual({ x: 8, y: 17, wide: 184, high: 10 });
    expect(slide.bar).toEqual({ ...line, wide: 90 });
    // What nobody can use only looks like that.
    expect(see({ value: 50, wrong: true, onChoose: null }).slide.line).toEqual(line);
  });

  it("has the colors that its look says for that", () => {
    const colorsOf = (given: object, isHeld?: boolean): readonly number[] =>
      see(given, isHeld).colors;
    expect(colorsOf({ value: 50 })).toEqual([LINE, BAR, KNOB]);
    expect(colorsOf({ value: 50 }, true)).toEqual([HELD, BAR, KNOB]);
    expect(colorsOf({ value: null })).toEqual([LINE]);
    expect(colorsOf({ value: 50, wrong: true }, true)).toEqual([LINE, BAR, BAD]);
    expect(colorsOf({ value: 50, onChoose: null, wrong: true }, true)).toEqual([DEAD, GRAY, GRAY]);
  });

  it("is never less than nothing, however narrow its box is", () => {
    const Tight = drawing({ Tight: screen({ Loud: slider.wide(12) }) });
    const { part, find } = layPage(
      Tight,
      "Tight",
      { wide: 200, high: 300 },
      { skin, values: { Loud: { value: 100, onChoose: go } } },
    );
    const slide = slideIn(part, find("Loud"), 1);
    expect([slide.line.wide, slide.bar?.wide]).toEqual([0, 10]);
  });
});

describe("the room of a slider", () => {
  const Rooms = drawing({
    Rooms: screen({
      Bar: row({ Name: text("x".repeat(30)), Loud: slider.rest, Mute: text("x".repeat(6)) }),
      Below: column({ Quiet: slider.rest }),
      Fixed: slider.wide(90).high(60),
    }),
  });
  const lay = (by: number): ReturnType<typeof layPage>["place"] =>
    layPage(Rooms, "Rooms", { wide: 400, high: 800 }, { skin: larger(skin, by) }).place;

  it("is never lower than its look says, also when it takes the rest of a column", () => {
    expect(lay(1)("Quiet")).toEqual([0, 44, 400, 44]);
  });

  it("stays as it is with larger letters, because it has none", () => {
    for (const by of [1, 2, 3]) {
      expect(lay(by)("Fixed").slice(2), `${by} times`).toEqual([90, 60]);
      expect(lay(by)("Quiet")[3], `${by} times`).toBe(44);
    }
  });

  it("is a line of its own there, as soon as the words beside it would leave it nothing", () => {
    expect(lay(1)("Loud")).toEqual([240, 0, 112, 44]);
    // Now a word is as wide as before in here, but the row can go on in a new line.
    expect(lay(2)("Loud")[2]).toBeGreaterThanOrEqual(96);
    const Full = drawing({
      Full: screen({ Bar: row({ Name: text("x".repeat(40)), Loud: slider.rest }) }),
    });
    const placeIn = (by: number): readonly number[] =>
      layPage(Full, "Full", { wide: 400, high: 800 }, { skin: larger(skin, by) }).place("Loud");
    expect(placeIn(1).slice(1, 3)).toEqual([0, 80]);
    expect(placeIn(2)).toEqual([0, 40, 400, 44]);
  });
});
