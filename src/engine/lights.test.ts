// What a beam, a sheet and a line are made of. `browser/light.spec.ts` shows how they look.
import { expect, it } from "vitest";
import { Lights } from "#engine/lights";
import {
  BEAM,
  BOX,
  GLOW,
  LINK,
  MORE,
  type Point,
  runAt,
  SHAPE,
  type Shapes,
  SHEET,
} from "#engine/shape";

const [INK, OTHER] = [0x336699ff, 0x99663380];
const kindsOf = ({ words, count }: Shapes): readonly number[] =>
  Array.from({ length: count }, (_, k) => ((words[k * SHAPE + 5] ?? 0) >>> 16) & 15);
const pointsOf = ({ floats }: Shapes, shape: number): readonly number[] => [
  ...floats.subarray(shape * SHAPE, shape * SHAPE + 4),
];
const inksOf = ({ words }: Shapes, shape: number): readonly number[] => [
  ...words.subarray(shape * SHAPE + 7, shape * SHAPE + 9),
];
const halvesOf = ({ words }: Shapes, shape: number): readonly number[] => {
  const word = words[shape * SHAPE + 6] ?? 0;
  return [word & 0xffff, word >>> 16];
};
const LINE: readonly Point[] = [
  [0, 10],
  [10, 30],
  [20, 5],
  [30, 5],
];

it("draws the light of a beam first, and then the beam itself", () => {
  const shapes = new Lights(1);
  shapes.beam([1, 2], [30, 40], { ink: INK, until: OTHER, thick: 1.5, glow: 9 });
  expect(kindsOf(shapes)).toEqual([GLOW, BEAM]);
  for (const shape of [0, 1]) {
    expect(pointsOf(shapes, shape)).toEqual([1, 2, 30, 40]);
  }
  // Light is half as bright as its color, and has no thickness.
  expect([halvesOf(shapes, 0), halvesOf(shapes, 1)]).toEqual([
    [0, 9 * 16],
    [24, 0],
  ]);
  expect([inksOf(shapes, 0), inksOf(shapes, 1)]).toEqual([
    [0x33669980, 0x99663340],
    [INK, OTHER],
  ]);

  const [bare, onlyLight] = [new Lights(), new Lights()];
  bare.beam([1, 2], [1, 2], { ink: INK });
  onlyLight.beam([1, 2], [1, 2], { ink: INK, thick: 0, glow: 5000, shine: 1 });
  expect([kindsOf(bare), halvesOf(bare, 0)]).toEqual([[BEAM], [16, 0]]);
  // It can't shine further than there is room for in its number.
  expect([kindsOf(onlyLight), halvesOf(onlyLight, 0)]).toEqual([[GLOW], [0, 0x7fff]]);
});

it("says beside how thick a beam or a line is how round that is, and never of its light", () => {
  const shapes = new Lights();
  shapes.beam([1, 2], [30, 40], { ink: INK, thick: 8, glow: 9, deep: 1 });
  shapes.line(LINE.slice(0, 2), { ink: INK, thick: 8, deep: 0.5 });
  expect(kindsOf(shapes)).toEqual([GLOW, BEAM, LINK, MORE]);
  expect([0, 1, 2, 3].map((k) => halvesOf(shapes, k))).toEqual([
    [0, 9 * 16],
    [8 * 16, 255],
    [8 * 16, 128],
    [8 * 16, 128],
  ]);
  // Whatever somebody writes there, it's flat or round.
  const odd = new Lights();
  for (const deep of [undefined, 0, -3, 7]) {
    odd.beam([1, 2], [1, 2], { ink: INK, thick: 8, ...(deep !== undefined && { deep }) });
  }
  expect([0, 1, 2, 3].map((k) => halvesOf(odd, k)[1])).toEqual([0, 0, 0, 255]);
  // Nobody sees something so thin, however round it is.
  odd.clear();
  odd.beam([1, 2], [30, 40], { ink: INK, thick: 0.01, deep: 1 });
  expect(odd.count).toBe(0);
});

it("says of a shadow how much it covers, beside how far it goes", () => {
  const shapes = new Lights();
  const shade = { ink: INK, thick: 0, glow: 9 };
  for (const covers of [1, 0.5, 0, -2, 40]) {
    shapes.beam([1, 2], [30, 40], { ...shade, covers });
  }
  expect(kindsOf(shapes)).toEqual([GLOW, GLOW, GLOW, GLOW, GLOW]);
  expect([0, 1, 2, 3, 4].map((k) => halvesOf(shapes, k))).toEqual(
    [255, 128, 0, 0, 255].map((covers) => [covers, 9 * 16]),
  );
  // Each piece of a line says so, and nothing of what throws the shadow does.
  shapes.clear();
  shapes.line(LINE.slice(0, 3), { ink: INK, thick: 2, glow: 9, covers: 1 });
  expect(kindsOf(shapes)).toEqual([GLOW, GLOW, LINK, LINK, MORE]);
  expect([0, 1, 2].map((k) => halvesOf(shapes, k))).toEqual([
    [255, 9 * 16 + 0x8000],
    [255, 9 * 16 + 0x8000],
    [32, 0],
  ]);
});

it("tells each piece of a line the points before and after it", () => {
  const shapes = new Lights(1);
  shapes.line(LINE, { ink: INK, thick: 2 });
  expect(kindsOf(shapes)).toEqual([LINK, LINK, LINK, MORE]);
  for (const k of [0, 1, 2]) {
    const [[bx, by, ex, ey], [sx, sy, ax, ay]] = [pointsOf(shapes, k), pointsOf(shapes, k + 1)];
    const at = (n: number): Point => LINE[Math.max(0, Math.min(3, n))] as Point;
    expect([
      [bx, by],
      [sx, sy],
      [ex, ey],
      [ax, ay],
    ]).toEqual([at(k - 1), at(k), at(k + 1), at(k + 2)]);
  }
});

it("gives a line gaps, and leaves a dot where a point stands alone", () => {
  const shapes = new Lights();
  const [a, b, c, d] = LINE as [Point, Point, Point, Point];
  shapes.line([a, b, undefined, c, undefined, d, d, d], { ink: INK });
  expect(kindsOf(shapes)).toEqual([LINK, MORE, BEAM, BEAM]);
  expect(pointsOf(shapes, 2)).toEqual([...c, ...c]);
  expect(pointsOf(shapes, 3)).toEqual([...d, ...d]);
  // Where it stands still for a while, it's as if that point were there once.
  const [slow, quick] = [new Lights(), new Lights()];
  slow.line([a, b, b, b, c, d, d], { ink: INK });
  quick.line([a, b, c, d], { ink: INK });
  expect(slow.floats.slice(0, 4 * SHAPE)).toEqual(quick.floats.slice(0, 4 * SHAPE));
  shapes.clear();
  shapes.line([], { ink: INK });
  shapes.line([undefined], { ink: INK, glow: 5 });
  expect(shapes.count).toBe(0);
});

it("lets the color of a line go from one end to the other, also over a gap", () => {
  const shapes = new Lights();
  const points = Array.from({ length: 11 }, (_, k): Point | undefined =>
    k === 5 ? undefined : [k, 0],
  );
  shapes.line(points, { ink: 0x000000ff, until: 0xc80000ff, thick: 1 });
  const reds = kindsOf(shapes).flatMap((kind, k) =>
    kind === LINK ? inksOf(shapes, k).map((ink) => ink >>> 24) : [],
  );
  expect(reds).toEqual([0, 20, 20, 40, 40, 60, 60, 80, 120, 140, 140, 160, 160, 180, 180, 200]);
});

it("takes only as many pieces of light as one sees, and ends them where the line goes on", () => {
  const shapes = new Lights();
  const straight = Array.from({ length: 100 }, (_, k): Point => [k, 5]);
  shapes.line(straight, { ink: INK, glow: 10 });
  const kinds = kindsOf(shapes);
  expect(kinds.filter((kind) => kind === GLOW)).toHaveLength(1);
  expect(kinds.filter((kind) => kind === LINK)).toHaveLength(99);
  const onlyLight = new Lights();
  onlyLight.line(straight, { ink: INK, thick: 0, glow: 10 });
  expect(kindsOf(onlyLight)).toEqual([GLOW]);
  // The top bit says that it's a piece of a longer one.
  expect([pointsOf(shapes, 0), halvesOf(shapes, 0)]).toEqual([
    [0, 5, 99, 5],
    [0, 160 + 0x8000],
  ]);
});

it("lets neighbors in a sheet share their corners, and says where it ends", () => {
  const shapes = new Lights(1);
  const lower = LINE.map(([x]): Point => [x, 50]);
  shapes.sheet(LINE, lower, { ink: INK, until: OTHER, covers: 0.5, edge: 1 });
  expect(kindsOf(shapes)).toEqual([SHEET, SHEET, SHEET, MORE]);
  expect([0, 1, 2, 3].map((k) => pointsOf(shapes, k))).toEqual(
    LINE.map((point, k) => [...point, ...(lower[k] ?? [])]),
  );
  // It has a side on the left of its first piece, and on the right of its last one.
  expect([0, 1, 2].map((k) => halvesOf(shapes, k)[0])).toEqual(
    [1, 0, 2].map((ends) => ends | (128 << 8)),
  );
  expect(halvesOf(shapes, 0)[1]).toBe(255);
  const one = new Lights();
  one.sheet(LINE.slice(0, 2), lower.slice(0, 2), { ink: INK });
  expect([kindsOf(one), halvesOf(one, 0)]).toEqual([
    [SHEET, MORE],
    [3 | (255 << 8), 0],
  ]);
  // Without one of its two points, there is nothing between them.
  const parted = new Lights();
  parted.sheet(LINE, [lower[0], lower[1], undefined, lower[3]], { ink: INK });
  expect(kindsOf(parted)).toEqual([SHEET, MORE, MORE]);
});

it("says of a sheet that somebody only sees it from the front", () => {
  const [lower, sheets] = [LINE.map(([x]): Point => [x, 50]), new Lights(1)];
  sheets.sheet(LINE.slice(0, 2), lower.slice(0, 2), { ink: INK, hasBack: true });
  sheets.sheet(LINE.slice(0, 2), lower.slice(0, 2), { ink: INK });
  // That's one bit beside its ends, and everything else is the same.
  expect(halvesOf(sheets, 0)[0]).toBe((halvesOf(sheets, 2)[0] ?? 0) | 4);
  expect(halvesOf(sheets, 0)[1]).toBe(halvesOf(sheets, 2)[1]);
});

it("knows which shapes one program draws in one go", () => {
  const shapes = new Lights();
  const box = (): void => shapes.box({ x: 0, y: 0, wide: 9, high: 9 }, { place: 0, fill: INK });
  box();
  // The shape behind a box with flesh belongs to that.
  shapes.next(0, 0, 0, 0, 0, MORE);
  box();
  shapes.line(LINE, { ink: INK, glow: 3 });
  shapes.beam([0, 0], [9, 9], { ink: INK });
  const light = shapes.count;
  box();
  expect(runAt(shapes, 0)).toEqual([3, false]);
  expect(runAt(shapes, 3)).toEqual([light, true]);
  expect(runAt(shapes, light)).toEqual([light + 1, false]);
  expect(kindsOf(shapes)[light]).toBe(BOX);
});
