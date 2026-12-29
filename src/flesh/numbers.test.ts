import { expect, it } from "vitest";
import { MORE, Shapes } from "#engine/shape";
import {
  canSee,
  farAt,
  flatOf,
  GROUND,
  groundOf,
  kindOf,
  mix,
  type Numbers,
  numbersOf,
  put,
  read,
  RICH,
  SHADE,
  THICK,
} from "#flesh/numbers";
import { mixColor } from "#skin/mix";
import type { Settled } from "#skin/skin";

const NOTHING = { far: 0, soft: 0, ink: 0 };
const PLAIN: Settled = { fill: 0, edge: 0, ink: 0xff, shadow: NOTHING, glow: NOTHING };
const GLASS: Settled = {
  ...PLAIN,
  fill: { from: 0x20304050, to: 0x40506070, goes: "right" },
  edge: { from: 0xff0000ff, via: 0x00ff00ff, to: 0x0000ffff, goes: "up right" },
  shadow: { far: -6, soft: 14.5, ink: 0x00000080 },
  glow: { far: 2, soft: 30, ink: 0x7c4dff99 },
};
const LINE = { line: 1.5, round: 14 };
const RECT = { x: 10, y: 20.5, wide: 300, high: 72 };

it("keeps everything that a box has in a few shapes, and finds it there again", () => {
  const shapes = new Shapes(1);
  shapes.tag = 4095;
  const [all, isLit, isShaded] = [
    GLASS,
    { ...GLASS, shadow: NOTHING },
    { ...GLASS, glow: NOTHING },
  ].map((state) => numbersOf(state, LINE)) as [Numbers, Numbers, Numbers];
  // A shape has room for a shadow or for light. With both, the shadow comes first.
  for (const one of [all, isLit, isShaded]) {
    put(shapes, RECT, 7, one);
  }
  const ground = groundOf({ fill: 0x111111ff, dots: { every: 28, size: 1.5, ink: 0xff } });
  put(shapes, RECT, 7, ground, GROUND);
  const kinds = Array.from({ length: shapes.count }, (_, shape) => kindOf(shapes, shape));
  expect(kinds).toEqual([SHADE, MORE, RICH, MORE, RICH, MORE, RICH, MORE, GROUND, MORE]);
  expect([2, 4, 6, 8].map((shape) => read(shapes, shape))).toEqual([all, isLit, isShaded, ground]);
  // The number of the box stands beside its kind, and its place is as before.
  expect([(shapes.words[5] ?? 0) & 0xffff, (shapes.words[5] ?? 0) >>> 20]).toEqual([7, 4095]);
});

it("keeps how thick a box is, to a sixteenth of a pixel, and also when one only sees its side", () => {
  const shapes = new Shapes();
  const thicks = [0, 6, 2.0625, -4];
  for (const thick of thicks) {
    put(shapes, RECT, 7, numbersOf(GLASS, { ...LINE, thick }));
  }
  // Each has its shadow before it, and that says it as well: it falls from all of the thing.
  const read18 = Array.from({ length: shapes.count / 2 }, (_, k) => read(shapes, k * 2)[THICK]);
  expect(read18).toEqual(thicks.flatMap((thick) => [thick, thick]));
  // What nobody has said is nothing, and a look without any thickness has the same shapes as before.
  expect(numbersOf(GLASS, LINE)[THICK]).toBe(0);
});

it("reads a flat box as one with flesh", () => {
  const shapes = new Shapes();
  shapes.box(RECT, { place: 0, fill: 0x123456ff, edge: 0x654321ff, line: 1, round: 7 });
  // A dotted edge is as thick as any other.
  const dotted = { line: 1, round: 7, isDotted: true };
  shapes.box(RECT, { place: 0, fill: 0x123456ff, edge: 0x654321ff, ...dotted });
  const flat = numbersOf({ ...PLAIN, fill: 0x123456ff, edge: 0x654321ff }, { line: 1, round: 7 });
  expect([read(shapes, 0), read(shapes, 1)]).toEqual([flat, flat]);
});

it("knows whether there is anything to see", () => {
  const seen = (state: Partial<Settled>, line = 1): boolean =>
    canSee(numbersOf({ ...PLAIN, ...state }, { line, round: 0 }));
  expect(seen({})).toBe(false);
  expect(seen({ fill: 0xffffff00 })).toBe(false);
  expect(seen({ fill: { from: 0, to: 0x01 } })).toBe(true);
  expect([seen({ edge: 0xff }), seen({ edge: 0xff }, 0)]).toEqual([true, false]);
  expect(seen({ glow: { far: 0, soft: 9, ink: 0x01 } })).toBe(true);
});

it("has one color for a run, where nobody can draw more", () => {
  expect(flatOf(0x123456ff)).toBe(0x123456ff);
  expect(flatOf({ from: 0x000000ff, to: 0xffffffff })).toBe(0x808080ff);
  expect(flatOf({ from: 0x000000ff, via: 0xff0000ff, to: 0xffffffff })).toBe(0xff0000ff);
});

it("mixes colors as a browser does: of what one sees less, less comes through", () => {
  expect(mixColor(0x000000ff, 0xffffffff, 0.5)).toBe(0x808080ff);
  // White that nobody sees doesn't make red any lighter.
  expect(mixColor(0xffffff00, 0xff0000ff, 0.5)).toBe(0xff000080);
  expect(mixColor(0xffffff80, 0xff0000ff, 0.5)).toBe(0xff5555c0);
  expect(mixColor(0xffffff00, 0x00000000, 0.5)).toBe(0);
});

const at = (all: Numbers, ...places: readonly number[]): readonly number[] =>
  places.map((place) => all[place] ?? Number.NaN);
it("starts as the one and ends as the other", () => {
  const [from, to] = [numbersOf(PLAIN, { line: 0, round: 0 }), numbersOf(GLASS, LINE)];
  expect(mix(from, to, 1)).toBe(to);
  // Nothing is to see of it at first. But its shadow doesn't grow: it has its own size from the start.
  const start = mix(from, to, 0);
  expect(canSee(start)).toBe(false);
  expect(at(start, 12, 13, 14, 15)).toEqual([-6, 14.5, 2, 30]);
  const half = mix(from, to, 0.5);
  expect(at(half, 6, 7)).toEqual([0x00000040, 0x7c4dff4d]);
  expect(at(half, 17)).toEqual([7]);
});

it("lets colors that only one of them has come and go in turn", () => {
  const box = (fill: number): Numbers => numbersOf({ ...PLAIN, fill }, { line: 0, round: 0 });
  const seen = (from: number, to: number, part: number): number =>
    (mix(box(from), box(to), part, true)[0] ?? 0) & 255;
  const PARTS = [0, 0.25, 0.5, 0.75];
  expect(PARTS.map((part) => seen(0xffffffff, 0, part))).toEqual([255, 128, 0, 0]);
  expect(PARTS.map((part) => seen(0, 0xffffffff, part))).toEqual([0, 0, 0, 128]);
  expect(PARTS.map((part) => seen(0xff, 0xffffffff, part))).toEqual([255, 255, 255, 255]);
});

it("keeps the two lights far behind a page, and lets them come and go with that", () => {
  const [from, to] = [0x5f8df52e, 0xb04cc824];
  const [bare, lit] = [
    groundOf({ fill: 0x111111ff }),
    groundOf({ fill: 0x111111ff, far: { from, to } }),
  ];
  const shapes = new Shapes(1);
  put(shapes, RECT, 0, lit, GROUND);
  // The colors of an edge, which the ground doesn't have, and a line that says that they are there.
  expect(read(shapes, 0).slice(3, 6)).toEqual([from, 0, to]);
  const half = mix(bare, lit, 0.5);
  expect([half[3], half[5]]).toEqual([0x5f8df517, 0xb04cc812]);
  expect(mix(lit, bare, 1)).toEqual(bare);
  // Each of them ends where nothing is left of it, and begins with all of it.
  expect([farAt(0), farAt(0.5), farAt(1)]).toEqual([1, 0.5625, 0]);
});
