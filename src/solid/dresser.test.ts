// How far a box comes toward the hand, and when. All of that glides by the same clock as its colors.
import { expect, it } from "vitest";
import { button, column, drawing, picture, row, screen, text, toggle } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import type { Raised, Shot, Spot } from "#engine/flesh";
import type { Part } from "#engine/given";
import { Places } from "#engine/places";
import { type Rect, Shapes } from "#engine/shape";
import { WAY, Way } from "#flesh/change";
import { asLook, dress as dressFlat } from "#flesh/dress";
import { Tailor } from "#flesh/dresser";
import { type Numbers, read, THICK } from "#flesh/numbers";
import { bones } from "#skin/bones";
import { dress } from "#solid/dress";
import { Carpenter } from "#solid/dresser";

const Page = drawing({
  Home: screen({
    Save: button("Save"),
    Loud: toggle("Loud"),
    Face: picture.wide(40).high(40).to("Home"),
    List: column({ Card: row.many({ Name: text }) }),
  }),
});
const [WHITE, GRAY, BLACK] = [0xffffffff, 0x808080ff, 0x000000ff];
const { paper, words } = asLook(bones);
const skin = dress(Page, {
  ...{ name: "x", words, paper: { ...paper, shadow: BLACK, depths: [0] }, behind: { fill: WHITE } },
  kinds: {
    button: {
      ...{ fill: WHITE, thick: 5, shadow: { far: 2, soft: 10, strong: 1 } },
      hover: { fill: GRAY, rises: 4, leans: 3, ms: 100 },
      press: { rises: -3, leans: 8 },
      off: { rises: -2 },
    },
    toggle: { fill: WHITE, edge: GRAY, thick: 3, hover: { rises: 1 }, press: { rises: -2 } },
    picture: { fill: WHITE, thick: 4, press: { rises: -6 } },
  },
  many: { fill: WHITE, thick: 6, hover: { rises: 5, leans: 3 } },
});
const flat = dressFlat(Page, {
  ...{ name: "y", words, paper: { ...paper, depths: [0] }, behind: { fill: WHITE } },
  kinds: { button: { fill: BLACK } },
});
const nothing = (): void => undefined;
const newPage = (own = skin): Fixture =>
  layPage(
    Page,
    "Home",
    { wide: 400, high: 800 },
    {
      skin: own,
      values: {
        ...{ Save: nothing, Loud: { on: false, onToggle: nothing }, Face: { src: "x", says: "x" } },
        Card: {
          items: [1, 2, 3],
          row: () => ({ Name: "Ada", onPress: nothing }),
          shared: undefined,
        },
      },
    },
  );
const RECT: Rect = { x: 0, y: 0, wide: 100, high: 44 };
interface Asked {
  readonly time: number;
  readonly isCalm?: boolean;
  readonly isCovered?: boolean;
}
/** Draws one box at this time. Says what one sees of it, and what comes toward the hand. */
function draw(
  carpenter: Carpenter,
  part: Part,
  at: number,
  { time, isCalm = false, isCovered = false }: Asked,
): { readonly all: Numbers; readonly count: number; readonly raised: Raised | undefined } {
  const [shapes, places] = [new Shapes(), new Places()];
  carpenter.begin(time, false, isCalm);
  carpenter.open(part);
  const cell = part.list.cells[at] as Part["list"]["cells"][number];
  carpenter.box(part, cell, RECT, shapes, isCovered);
  for (let place = 0; place <= part.list.scrollers.length; place++) {
    places.add(0, 0, 1, { left: 0, top: 0, right: 400, bottom: 800, round: 0 });
  }
  const shot: Shot = { shapes, places, parts: [{ part, first: 0 }] };
  const [raised] = carpenter.raise(shot, { mouse: [300, 5], much: 1, isMoving: false });
  return { all: read(shapes, 0), count: shapes.count, raised };
}
/** How many pixels it is above its place, and how much one side of it is nearer than the other one. */
const upBy = (raised: Raised | undefined): number =>
  Math.round(-(raised?.now.there[5] ?? 0) * 10) / 10 + 0;
const turnOf = (raised: Raised | undefined): number => Math.abs(raised?.now.there[6] ?? 0);

it("comes, leans and goes back with the colors, and is at rest after that", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const { at } = find("Save");
  const see = (time: number): readonly [number, boolean] => {
    const { raised } = draw(carpenter, part, at, { time });
    return [upBy(raised), turnOf(raised) > 0];
  };
  expect(see(1000)).toEqual([0, false]);
  expect(carpenter.isLeaning()).toBe(false);
  carpenter.touch([{ part, at }], undefined);
  // Each move of the mouse counts from now on, also before it has begun to lean.
  expect(carpenter.isLeaning()).toBe(true);
  expect(see(2000)).toEqual([0, false]);
  // Halfway in time, it has three quarters behind it.
  expect(see(2050)).toEqual([3, true]);
  expect(see(2100)).toEqual([4, true]);
  carpenter.touch([], undefined);
  expect(see(3000)).toEqual([4, true]);
  expect(see(3050)).toEqual([1, true]);
  expect(see(3100)).toEqual([0, false]);
  expect(draw(carpenter, part, at, { time: 3200 }).raised).toBeUndefined();
});

it("leaves its shadow on the page as it comes, and shows less of its side as it goes in", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const { at } = find("Save");
  const spot: Spot = { part, at };
  /** How far its shadow falls, how soft that is, and how much one sees of its side. */
  const see = (hovered: readonly Spot[], held?: Spot): readonly (number | undefined)[] => {
    carpenter.touch(hovered, held);
    draw(carpenter, part, at, { time: 1000 });
    const { all } = draw(carpenter, part, at, { time: 5000 });
    // The next one begins at rest.
    carpenter.touch([], undefined);
    draw(carpenter, part, at, { time: 6000 });
    draw(carpenter, part, at, { time: 9000 });
    return [all[12], all[13], all[THICK]];
  };
  expect(see([])).toEqual([2, 10, 5]);
  expect(see([spot])).toEqual([6, 16, 5]);
  expect(see([], spot)).toEqual([-1, 10, 2]);
});

it("leans to no finger, also when the look says so for a press", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const { at } = find("Save");
  carpenter.touch([], { part, at });
  draw(carpenter, part, at, { time: 1000 });
  const { raised } = draw(carpenter, part, at, { time: 2000 });
  expect([upBy(raised), turnOf(raised)]).toEqual([-3, 0]);
  // With the mouse on it, it goes in where that is.
  carpenter.touch([{ part, at }], { part, at });
  draw(carpenter, part, at, { time: 3000 });
  expect(turnOf(draw(carpenter, part, at, { time: 4000 }).raised)).toBeGreaterThan(0);
});

it("moves nothing for whoever wants less motion, but a press goes in, and at once", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const { at } = find("Save");
  const spot: Spot = { part, at };
  const see = (time: number): readonly [raised: number, side: number | undefined] => {
    const { all, raised } = draw(carpenter, part, at, { time, isCalm: true });
    expect(turnOf(raised)).toBe(0);
    return [upBy(raised), all[THICK]];
  };
  expect(see(0)).toEqual([0, 5]);
  carpenter.touch([spot], undefined);
  expect([see(1000), see(1050), see(1500)]).toEqual(Array(3).fill([0, 5]));
  // So its moves aren't worth a picture.
  expect(carpenter.isLeaning()).toBe(false);
  carpenter.touch([spot], spot);
  expect(see(2000)).toEqual([-3, 2]);
  carpenter.touch([spot], undefined);
  expect(see(2001)).toEqual([0, 5]);
});

it("lets what nobody can use lie lower, and brings it up as soon as one can", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const { at } = find("Save");
  const see = (time: number, isCalm = false): readonly [up: number, side: number | undefined] => {
    const { all, raised } = draw(carpenter, part, at, { time, isCalm });
    expect(turnOf(raised)).toBe(0);
    return [upBy(raised), all[THICK]];
  };
  const turn = (isOn: boolean): void => {
    part.given[at] = isOn ? nothing : null;
  };
  // So it is from the beginning, and nothing moves for that.
  turn(false);
  expect(see(0)).toEqual([-2, 3]);
  expect(carpenter.isMoving(part)).toBe(false);
  // A mouse that rests on it is no hand, and it leans to none.
  carpenter.touch([{ part, at }], undefined);
  expect(see(500)).toEqual([-2, 3]);
  expect(carpenter.isLeaning()).toBe(false);
  carpenter.touch([], undefined);
  // It takes as long as back from a press.
  turn(true);
  expect(see(1000)).toEqual([-2, 3]);
  expect(see(1050)).toEqual([-0.5, 4.5]);
  expect(see(1100)).toEqual([0, 5]);
  expect(draw(carpenter, part, at, { time: 1200 }).raised).toBeUndefined();
  // And whoever wants less motion sees it there at once, both ways.
  turn(false);
  expect(see(2000, true)).toEqual([-2, 3]);
  turn(true);
  expect(see(3000, true)).toEqual([0, 5]);
});

it("shows the side of a box below its picture, and nothing else of that box", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const { at } = find("Face");
  const { all } = draw(carpenter, part, at, { time: 0, isCovered: true });
  // Its colors are still there, because its side has them. Below zero, nobody sees them in its face.
  expect([all[0], all[THICK]]).toEqual([WHITE, -4]);
  carpenter.touch([], { part, at });
  draw(carpenter, part, at, { time: 1000 });
  // Now it's all the way in, and nothing is left of it below its picture.
  expect(draw(carpenter, part, at, { time: 2000, isCovered: true }).count).toBe(0);
  const shapes = new Shapes();
  carpenter.edge(part, find("Face"), RECT, shapes);
  expect(shapes.count).toBe(0);
});

it("lets the knob of a switch stand on its track, and go in while somebody presses", () => {
  const [{ part, find }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const cell = find("Loud");
  const see = (time: number): readonly [y: number | undefined, side: number | undefined] => {
    const shapes = new Shapes();
    carpenter.begin(time, false);
    carpenter.open(part);
    const track = { x: 0, y: 7, wide: 36, high: 20 };
    carpenter.toggle(part, cell, { track, knob: { x: 3, y: 10, wide: 14, high: 14 } }, shapes);
    // The track comes first, and has no side. A box takes two shapes.
    expect(read(shapes, 0)[THICK]).toBe(0);
    const shape = 2;
    return [shapes.floats[shape * 10 + 1], read(shapes, shape)[THICK]];
  };
  expect(see(0)).toEqual([9, 3]);
  carpenter.touch([{ part, at: cell.at }], { part, at: cell.at });
  see(1000);
  expect(see(2000)).toEqual([11, 1]);
  // Only its knob does that. The switch and its words stay where they are.
  const shot = { shapes: new Shapes(), places: new Places(), parts: [{ part, first: 0 }] };
  expect(carpenter.raise(shot, { mouse: undefined, much: 1, isMoving: true })).toEqual([]);
});

it("lets a side grow on the way from a flat look, and shrink on the way back", () => {
  const { part } = newPage();
  /** The same page in this look. */
  const shotOf = ({ part: { list }, find }: Fixture, tailor: Tailor): Shot => {
    const [shapes, places] = [new Shapes(), new Places()];
    part.list = list;
    tailor.begin(0, true);
    tailor.open(part);
    tailor.box(part, find("Save"), RECT, shapes);
    places.add(0, 0, 1, { left: 0, top: 0, right: 400, bottom: 800, round: 0 });
    return { shapes, places, parts: [{ part, first: 0 }] };
  };
  const without = shotOf(newPage(flat), new Tailor(flat.paper));
  const thick = shotOf(newPage(), new Carpenter(skin.paper));
  const thickOn = (from: Shot, to: Shot): readonly (number | undefined)[] => {
    const way = new Way(from);
    return [0, WAY / 2, WAY * 0.9999].map((time) => {
      const { shapes } = way.on(to, time) as Shot;
      // The first one is its shadow, which falls from all of the thing.
      return read(shapes, 0)[THICK];
    });
  };
  expect(thickOn(without, thick)).toEqual([0, 2.5, 5]);
  expect(thickOn(thick, without)).toEqual([5, 2.5, 0]);
});

it("puts a row that comes over all others", () => {
  const [{ part, find, rowsAt }, carpenter] = [newPage(), new Carpenter(skin.paper)];
  const [one, two, three] = rowsAt(part, find("List").at + 1) as [Part, Part, Part];
  const rows = [one, two, three];
  const all = (time: number): void =>
    rows.forEach((each) => void draw(carpenter, each, 0, { time }));
  all(0);
  expect(carpenter.inOrder(rows)).toBe(rows);
  carpenter.touch([{ part: one, at: 0 }], undefined);
  all(1000);
  all(1050);
  expect(carpenter.inOrder(rows)).toEqual([two, three, one]);
  // Whatever glides over the others also does that here. So the last one still says how high all of them lie.
  three.glide = { x: 0, y: 9, much: 1, level: 1 };
  expect(carpenter.inOrder(rows)).toEqual([two, one, three]);
  three.glide = undefined;
  carpenter.touch([{ part: two, at: 0 }], undefined);
  all(2000);
  all(2140);
  expect(carpenter.inOrder(rows)).toEqual([one, three, two]);
});
