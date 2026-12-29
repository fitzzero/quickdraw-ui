// Which sketches are drawn anew, and when. The page has a few pictures in it, and no browser around it.
import { expect, it } from "vitest";
import { drawing, picture, screen } from "#draw/index";
import { layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import type { Lights } from "#engine/lights";
import { closed, type Live, type Moment, type OwnSketch, type Stage } from "#engine/sketch";
import { bones } from "#skin/bones";
import { KIT } from "#kit";
import { type SketchOptions, sketch as sketchOf } from "#sketch/sketch";
import { Desk } from "#sketch/sketches";
import { inside } from "#sketch/fixture";

const sketch = inside(sketchOf);

const Page = drawing({
  Home: screen({ Own: picture.wide(100).high(20), Other: picture.wide(100).high(20) }),
});
/** The numbers of both boxes. */
const [OWN, OTHER] = [1, 2];
const moment = (time: number, more: Partial<Moment> = {}): Moment => ({
  ...{ time, isCalm: false, isFlat: false, paper: bones.paper },
  ...more,
});
/** Nothing is scrolled, and no list is there. */
const STILL: Stage = { scrolledTo: () => 0, rowsOf: () => [] };
interface Test {
  desk: Desk;
  part: Part;
  drawn: string[];
  errors: unknown[];
  make: (name: string, how?: SketchOptions) => OwnSketch;
  /** Code gives this to the box, and that's one picture with it. Says when it wants the next one. */
  see: (own: OwnSketch, time: number, more?: Partial<Moment>) => number | undefined;
}
/** Counts how often each of its sketches is drawn. */
function newPage(): Test {
  const [drawn, errors]: [string[], unknown[]] = [[], []];
  const { part } = layPage(Page, "Home", { wide: 300, high: 200 }, { values: {} });
  const desk = new Desk({
    page: () => part,
    listAt: () => undefined,
    report: (error) => errors.push(error),
    refresh: () => drawn.push("again"),
  });
  return {
    ...{ desk, part, drawn, errors },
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
      part.given[OWN] = own;
      desk.begin(moment(time, more), STILL);
      desk.shapesIn(part, OWN);
      return desk.wait(time);
    },
  };
}

it("draws a sketch once, and then only copies it, until something has changed", () => {
  const { desk, part, drawn, make, see } = newPage();
  const first = make("first");
  expect([see(first, 0), see(first, 16), see(first, 5000)]).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
  expect(drawn).toEqual(["first"]);
  // Its shapes carry the number of its box.
  const { words, count } = desk.shapesIn(part, OWN) ?? { words: [], count: 0 };
  expect([count, (words[5] ?? 0) >>> 20]).toEqual([1, OWN]);
  // Another size, other colors, or less motion.
  part.w[OWN] = 101;
  see(first, 6000);
  see(first, 6016, { paper: { ...bones.paper } });
  see(first, 6032, { isCalm: true });
  expect(drawn).toHaveLength(4);
});

it("goes on with another one that code gives, and wants a picture for that at once", () => {
  const { desk, part, drawn, make, see } = newPage();
  see(make("one"), 0);
  const two = make("two");
  expect(desk.follow(part, OWN, two)).toBe(true);
  expect(desk.wait(10)).toBe(0);
  expect(see(two, 16)).toBeUndefined();
  expect(drawn).toEqual(["one", "two"]);
  // Nobody has seen this box yet, so there is nothing to draw again.
  expect(desk.follow(part, OTHER, make("elsewhere"))).toBe(false);
  expect(desk.wait(20)).toBeUndefined();
});

it("leaves one alone whose key is the same", () => {
  const { desk, part, drawn, make, see } = newPage();
  see(make("half", { key: 0.5 }), 0);
  expect(desk.follow(part, OWN, make("still half", { key: 0.5 }))).toBe(false);
  expect(desk.wait(10)).toBeUndefined();
  expect(desk.follow(part, OWN, make("more", { key: 0.6 }))).toBe(true);
  // One without a key is another one each time.
  expect(desk.follow(part, OWN, make("without"))).toBe(true);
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
  const { desk, part, drawn, make, see } = newPage();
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
  part.h[OWN] = 21;
  see(own, 1001);
  expect(drawn).toHaveLength(before + 1);
});

it("lets one draw by itself for as long as it wants", () => {
  const { desk, see } = newPage();
  const times: number[] = [];
  const live: Live = {
    take: () => false,
    html: () => "",
    draw: (_: Lights, { time }) => {
      times.push(time);
      return time < 40 ? 0 : time < 100 ? 50 : undefined;
    },
  };
  const own = closed({ says: "", kit: KIT, of: {}, open: () => live });
  const waits = [0, 16, 32, 48, 64, 80, 98, 114, 130].map((time) => see(own, time));
  expect(times).toEqual([0, 16, 32, 48, 98, 148].filter((time) => time <= 130));
  expect(waits).toEqual([0, 0, 0, 50, 34, 18, 50, 34, 18]);
  // Once it's out of sight, it asks for nothing any more.
  desk.begin();
  expect(desk.wait(500)).toBeUndefined();
});

it("leaves only its own box empty when the code of a sketch fails, and says why", () => {
  const { desk, part, errors, see } = newPage();
  const wrong = sketch("wrong", (pen) => {
    pen.box({ x: 0, y: 0, wide: 5, high: 5 }, { fill: 1 });
    throw new Error("no numbers yet");
  });
  see(wrong, 0);
  see(wrong, 16);
  expect(desk.shapesIn(part, OWN)?.count).toBe(0);
  expect(desk.htmlIn(part, OWN, { wide: 100, high: 20, ...moment(32) })).toBe("");
  // Once for each time that it was to be drawn.
  expect(errors).toEqual([new Error("no numbers yet"), new Error("no numbers yet")]);
});

it("hands a sketch of another kind to somebody else", () => {
  const { desk, part, drawn, make, see } = newPage();
  see(make("mine"), 0);
  const other = closed({
    ...{ says: "", kit: KIT, of: {} },
    open: () => ({
      take: () => undefined,
      html: () => "",
      draw: () => {
        drawn.push("other");
        return undefined;
      },
    }),
  });
  expect(desk.follow(part, OWN, other)).toBe(true);
  see(other, 16);
  desk.follow(part, OWN, make("mine again"));
  see(make("mine again"), 32);
  expect(drawn).toEqual(["mine", "other", "mine again"]);
});

it("hears where the mouse is, also when it's gone", () => {
  const { desk, part, make, see } = newPage();
  const heard: unknown[] = [];
  see(make("own", { onPoint: (at) => heard.push(at) }), 0);
  desk.hear(part, OWN, { does: "point", at: [4, 5] });
  desk.hear(part, OWN, { does: "point", at: undefined });
  desk.hear(part, OTHER, { does: "point", at: [1, 1] });
  expect(heard).toEqual([[4, 5], undefined]);
});

it("draws one that calls by itself, and asks for a picture for that", () => {
  const { desk, drawn, see } = newPage();
  let [call, count] = [(): void => undefined, 0];
  const own = closed({
    ...{ says: "", kit: KIT, of: {} },
    open: (wake) => {
      call = wake ?? call;
      return {
        take: () => false,
        html: () => "",
        draw: () => {
          count += 1;
          return undefined;
        },
      };
    },
  });
  see(own, 0);
  expect([count, see(own, 16), count]).toEqual([1, undefined, 1]);
  call();
  // Whoever runs the page hears of it, and then it's drawn with the next picture.
  expect([drawn, desk.wait(20)]).toEqual([["again"], 0]);
  see(own, 32);
  expect([count, desk.wait(40)]).toEqual([2, undefined]);
});

it("draws one only once for each picture, however often somebody asks for it there", () => {
  const { desk, part } = newPage();
  const times: number[] = [];
  const own = closed({
    ...{ says: "", kit: KIT, of: {} },
    open: () => ({
      take: () => false,
      html: () => "",
      draw: (_, { time }) => {
        times.push(time);
        // As soon as there's another one.
        return 0;
      },
    }),
  });
  part.given[OWN] = own;
  for (const time of [0, 16, 32]) {
    desk.begin(moment(time), STILL);
    desk.shapesIn(part, OWN);
    desk.shapesIn(part, OWN);
  }
  expect(times).toEqual([0, 16, 32]);
});

it("keeps the list of one that begins it by itself, and says whether a hand has done something", () => {
  const { desk, part, see } = newPage();
  let isOther = true;
  const own = closed({
    ...{ says: "", kit: KIT, of: {} },
    open: () => ({
      ...{ keeps: true, take: () => false, html: () => "" },
      draw: (shapes: Lights) => {
        if (isOther) {
          shapes.clear();
          shapes.box({ x: 0, y: 0, wide: 5, high: 5 }, { fill: 1 });
        }
        return undefined;
      },
      hear: ({ does }) => does === "key",
    }),
  });
  see(own, 0);
  const { turn } = desk.shapesIn(part, OWN) ?? {};
  isOther = false;
  desk.redraw();
  see(own, 16);
  expect(desk.shapesIn(part, OWN)).toMatchObject({ turn, count: 1 });
  expect(desk.hear(part, OWN, { does: "point", at: [1, 1] })).toBe(false);
  expect(desk.hear(part, OWN, { does: "key", key: "f", isShift: false, isAlt: false })).toBe(true);
  // Now there's another picture of it.
  expect(desk.wait(20)).toBe(0);
});

it("says where any other box lies, and draws again only when that is somewhere else", () => {
  const { part, see } = newPage();
  const found: unknown[] = [];
  const beside = sketch(
    "",
    (_, { rectOf }) => {
      found.push(rectOf("Other")?.y, rectOf("Nobody"));
    },
    { key: "beside" },
  );
  see(beside, 0);
  const [first] = found;
  // It counts from the corner of its own box. What isn't there has no place.
  expect(found).toEqual([(part.y[OTHER] ?? 0) - (part.y[OWN] ?? 0), undefined]);
  see(beside, 16);
  expect(found).toHaveLength(2);
  part.y[OTHER] = (part.y[OTHER] ?? 0) + 30;
  see(beside, 32);
  expect(found.slice(2)).toEqual([Number(first) + 30, undefined]);
  // One that hasn't asked doesn't mind.
  part.isThere[OTHER] = false;
  see(beside, 48);
  expect(found.slice(4)).toEqual([undefined, undefined]);
});

it("keeps where somebody is in what lies behind the page, and brings them back there", () => {
  const { desk, part } = newPage();
  const went: unknown[] = [];
  const own = closed({
    ...{ says: "", kit: KIT, of: {} },
    open: () => ({
      ...{ take: () => false, draw: () => undefined, html: () => "" },
      ...{ place: () => ({ around: 5 }), goTo: (place: unknown) => went.push(place) },
    }),
  });
  expect(desk.place()).toBeUndefined();
  desk.goTo({ around: 1 });
  desk.lie(own);
  desk.begin(moment(0), STILL);
  desk.shapesIn(part, 0);
  expect(desk.place()).toEqual({ around: 5 });
  desk.goTo({ around: 2 });
  expect(went).toEqual([{ around: 2 }]);
  desk.lie(undefined);
  desk.begin(moment(16), STILL);
  desk.shapesIn(part, 0);
  expect(desk.place()).toBeUndefined();
});

it("gives boxes their places again when the engine is back, also after paper", () => {
  const { desk, part } = newPage();
  let places = 0;
  const own = sketch("", (_, { place }) => {
    places += 1;
    place("Other", [5, 6]);
  });
  part.given[OWN] = own;
  const seated = (time: number): boolean => {
    desk.begin(moment(time), STILL);
    desk.shapesIn(part, OWN);
    return desk.seatOf(part, OTHER) !== null;
  };
  expect([seated(0), seated(16), places]).toEqual([true, true, 1]);
  const size = { wide: 100, high: 20, ...moment(32) };
  // On paper, nobody brings a box anywhere.
  desk.htmlIn(part, OWN, size, false);
  expect(desk.seatOf(part, OTHER)).toBeNull();
  expect(seated(48)).toBe(true);
});

it("says whether one sees something else behind the page", () => {
  const { desk, part, make } = newPage();
  const [sand, also, sky] = [
    ...[make("sand", { key: 1 }), make("sand", { key: 1 })],
    make("sky", { key: 2 }),
  ] as [OwnSketch, OwnSketch, OwnSketch];
  expect([desk.lie(undefined), desk.lie(sand)]).toEqual([false, true]);
  desk.begin(moment(0), STILL);
  desk.shapesIn(part, 0);
  expect([desk.lie(also), desk.lie(sky), desk.lie(undefined)]).toEqual([false, true, true]);
  // It was gone, so one sees it again.
  expect([desk.lie(undefined), desk.lie(sky)]).toEqual([false, true]);
});

it("lets only what one sees right now fly to the next one, and never what was there a while ago", () => {
  const { desk, part, drawn } = newPage();
  /** Something with depth. Each is of another kind, so none goes on with another one. */
  const deep = (name: string, turn: number): OwnSketch => {
    const of = {};
    return closed({
      ...{ says: "", kit: KIT, of },
      open: () => ({
        take: (next) => (next.of === of ? false : undefined),
        draw: () => void drawn.push(name),
        html: () => "",
        stand: () => ({ turn, above: 20, middle: [50, 50], scale: 1 }),
      }),
    });
  };
  /** Says how much one sees of the page after each picture. */
  const see = (behind: OwnSketch | undefined, time: number): number => {
    desk.lie(behind);
    desk.begin(moment(time), STILL);
    desk.shapesIn(part, 0);
    return desk.much();
  };
  const [harbour, power, town] = [deep("harbour", -30), deep("power", 20), deep("town", 0)];
  see(harbour, 0);
  // The next page is there at once, and what lies behind it only comes when its server has answered.
  for (const time of [16, 32, 300]) {
    expect(see(undefined, time)).toBe(1);
  }
  expect([see(power, 316), see(power, 332)]).toEqual([1, 1]);
  expect(drawn).toEqual(["harbour", "power"]);
  // But from one that somebody sees, they fly.
  expect(see(town, 348)).toBeLessThan(1);
  expect(drawn.at(-1)).toBe("power");
});

it("knows the sketch of a row that is a picture itself, also while the first page is still being written", () => {
  const { part, make } = newPage();
  const desk = new Desk({
    ...{ page: () => undefined, listAt: () => undefined },
    ...{ report: () => undefined, refresh: () => undefined },
  });
  desk.goTo({ around: 1 });
  expect([desk.lie(make("behind")), desk.follow(part, 0, make("row"))]).toEqual([true, false]);
});
