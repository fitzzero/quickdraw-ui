// Which sketches are drawn anew, and when. Without any page: a box is only an object and a number here.
import { expect, it } from "vitest";
import type { Lights } from "#engine/lights";
import type { Live, Room, Sketch } from "#engine/sketch";
import { bones } from "#skin/bones";
import { type How, KIT, sketch } from "#sketch/sketch";
import { Desk } from "#sketch/sketches";

const room = (time: number, more: Partial<Room> = {}): Room => ({
  ...{ wide: 100, high: 20, time, isCalm: false, paper: bones.paper },
  ...more,
});
const HOME = {};
/** Counts how often each of its sketches is drawn. */
function newPage(): {
  desk: Desk;
  drawn: string[];
  errors: unknown[];
  make: (name: string, how?: How) => Sketch;
  /** One picture with this sketch in it. Says when it wants the next one. */
  see: (own: Sketch, time: number, more?: Partial<Room>) => number | undefined;
} {
  const [drawn, errors]: [string[], unknown[]] = [[], []];
  const desk = new Desk((error) => errors.push(error));
  return {
    ...{ desk, drawn, errors },
    make: (name, how) =>
      sketch(
        name,
        (pen) => {
          drawn.push(name);
          pen.box({ x: 0, y: 0, wide: 5, high: 5 }, { fill: 1 });
        },
        how,
      ),
    see: (own, time, more) => {
      desk.begin();
      desk.shapesOf(HOME, 3, own, room(time, more));
      return desk.wait(time);
    },
  };
}

it("draws a sketch once, and then only copies it, until something has changed", () => {
  const { desk, drawn, make, see } = newPage();
  const first = make("first");
  expect([see(first, 0), see(first, 16), see(first, 5000)]).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
  expect(drawn).toEqual(["first"]);
  // Its shapes carry the number of its box.
  const { words, count } = desk.shapesOf(HOME, 3, first, room(5000));
  expect([count, (words[5] ?? 0) >>> 20]).toEqual([1, 3]);
  // Another size, other colors, or less motion.
  see(first, 6000, { wide: 101 });
  see(first, 6016, { wide: 101, paper: { ...bones.paper } });
  see(first, 6032, { wide: 101, isCalm: true });
  expect(drawn).toHaveLength(4);
});

it("goes on with another one that code gives, and wants a picture for that at once", () => {
  const { desk, drawn, make, see } = newPage();
  see(make("one"), 0);
  const two = make("two");
  expect(desk.follow(HOME, 3, two)).toBe(true);
  expect(desk.wait(10)).toBe(0);
  expect(see(two, 16)).toBeUndefined();
  expect(drawn).toEqual(["one", "two"]);
  // Nobody has seen this box yet, so there is nothing to draw again.
  expect(desk.follow(HOME, 9, make("elsewhere"))).toBe(false);
  expect(desk.wait(20)).toBeUndefined();
});

it("leaves one alone whose key is the same", () => {
  const { desk, drawn, make, see } = newPage();
  see(make("half", { key: 0.5 }), 0);
  expect(desk.follow(HOME, 3, make("still half", { key: 0.5 }))).toBe(false);
  expect(desk.wait(10)).toBeUndefined();
  expect(desk.follow(HOME, 3, make("more", { key: 0.6 }))).toBe(true);
  // One without a key is another one each time.
  expect(desk.follow(HOME, 3, make("without"))).toBe(true);
  expect(drawn).toEqual(["half"]);
});

it("draws all of them again when code asks for that, but only those that one sees ask for a picture", () => {
  const { desk, drawn, make, see } = newPage();
  const own = make("own");
  see(own, 0);
  desk.redraw();
  expect(desk.wait(5)).toBe(0);
  see(own, 16);
  expect(drawn).toHaveLength(2);
  // It's out of sight in this picture. When it comes back, it's drawn anew all the same.
  desk.begin();
  desk.redraw();
  expect(desk.wait(40)).toBeUndefined();
  see(own, 80);
  expect(drawn).toHaveLength(3);
});

it("lets so many milliseconds pass between two pictures as it says", () => {
  const { desk, drawn, make, see } = newPage();
  const own = make("own", { every: 33 });
  see(own, 0);
  const waits: (number | undefined)[] = [];
  for (let time = 16; time <= 1000; time += 16) {
    desk.redraw();
    waits.push(see(own, time));
  }
  // 16 and 32 are too early, and 48 is the first one that isn't.
  expect(waits.slice(0, 3)).toEqual([17, 1, undefined]);
  expect(drawn.length).toBeGreaterThan(18);
  expect(drawn.length).toBeLessThanOrEqual(31);
  // With another size, it can't wait, or it would stick out of its box.
  const before = drawn.length;
  see(own, 1001, { high: 21 });
  expect(drawn).toHaveLength(before + 1);
});

it("lets one draw by itself for as long as it wants", () => {
  const desk = new Desk(() => undefined);
  const times: number[] = [];
  const live: Live = {
    take: () => false,
    html: () => "",
    draw: (_: Lights, { time }) => {
      times.push(time);
      return time < 40 ? 0 : time < 100 ? 50 : undefined;
    },
  };
  const own: Sketch = { says: "", kit: KIT, of: {}, open: () => live };
  const waits = [0, 16, 32, 48, 64, 80, 98, 114, 130].map((time) => {
    desk.begin();
    desk.shapesOf(HOME, 0, own, room(time));
    return desk.wait(time);
  });
  expect(times).toEqual([0, 16, 32, 48, 98, 148].filter((time) => time <= 130));
  expect(waits).toEqual([0, 0, 0, 50, 34, 18, 50, 34, 18]);
  // Once it's out of sight, it asks for nothing any more.
  desk.begin();
  expect(desk.wait(500)).toBeUndefined();
});

it("leaves only its own box empty when the code of a sketch fails, and says why", () => {
  const { desk, errors, see } = newPage();
  const wrong = sketch("wrong", (pen) => {
    pen.box({ x: 0, y: 0, wide: 5, high: 5 }, { fill: 1 });
    throw new Error("no numbers yet");
  });
  see(wrong, 0);
  see(wrong, 16);
  expect(desk.shapesOf(HOME, 3, wrong, room(32)).count).toBe(0);
  expect(desk.htmlOf(HOME, 3, wrong, room(32))).toBe("");
  // Once for each time that it was to be drawn.
  expect(errors).toEqual([new Error("no numbers yet"), new Error("no numbers yet")]);
});

it("hands a sketch of another kind to somebody else", () => {
  const { desk, drawn, make, see } = newPage();
  see(make("mine"), 0);
  const other: Sketch = {
    ...{ says: "", kit: KIT, of: {} },
    open: () => ({
      take: () => undefined,
      html: () => "",
      draw: () => {
        drawn.push("other");
        return undefined;
      },
    }),
  };
  expect(desk.follow(HOME, 3, other)).toBe(true);
  see(other, 16);
  desk.follow(HOME, 3, make("mine again"));
  see(make("mine again"), 32);
  expect(drawn).toEqual(["mine", "other", "mine again"]);
});

it("hears where the mouse is, also when it's gone", () => {
  const { desk, make, see } = newPage();
  const heard: unknown[] = [];
  see(make("own", { onPoint: (at) => heard.push(at) }), 0);
  desk.hear(HOME, 3, { does: "point", at: [4, 5] });
  desk.hear(HOME, 3, { does: "point", at: undefined });
  desk.hear(HOME, 4, { does: "point", at: [1, 1] });
  expect(heard).toEqual([[4, 5], undefined]);
});
