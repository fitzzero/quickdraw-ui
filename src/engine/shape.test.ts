import { expect, it } from "vitest";
import {
  BOX,
  CROSSED,
  DOTS,
  DOTTED,
  LABEL,
  PICTURE,
  putDots,
  SHAPE,
  Shapes,
  SOFT,
} from "#engine/shape";

const rect = { x: 1.5, y: 2, wide: 3, high: 4 };
/** The numbers of a shape, as the painter reads them. */
function read({ floats, words }: Shapes, shape: number): object {
  const at = shape * SHAPE;
  const halves = (k: number): number[] => {
    const word = words[at + k] ?? 0;
    return [word & 0xffff, word >>> 16];
  };
  return {
    rect: [...floats.subarray(at, at + 4)],
    ...{ from: halves(4), kind: halves(5), more: halves(6) },
    colors: [words[at + 7], words[at + 8]],
    stands: halves(9),
  };
}

it("keeps every color, also the ones that a float would change", () => {
  const shapes = new Shapes();
  shapes.box(rect, { place: 2, fill: 0x7f8080ff, edge: 0xffffffff, line: 1.5, round: 7 });
  expect(read(shapes, 0)).toEqual({
    rect: [1.5, 2, 3, 4],
    ...{ from: [0, 0], kind: [2, BOX], more: [7 * 16, 24] },
    ...{ colors: [0x7f8080ff, 0xffffffff], stands: [0, 0] },
  });
});

it("keeps the kind and the thickness of a box with a dotted edge", () => {
  const shapes = new Shapes();
  const paint = { place: 0, fill: 1, edge: 2, line: 1.5, round: 7, isDotted: true };
  shapes.box(rect, paint);
  shapes.box(rect, { ...paint, isCrossed: true });
  shapes.box(rect, { ...paint, isCrossed: true, isDotted: false });
  const more = [7 * 16, 24 + DOTTED];
  expect([0, 1, 2].map((shape) => read(shapes, shape))).toMatchObject([
    { kind: [0, BOX], more },
    { kind: [0, CROSSED], more },
    { kind: [0, CROSSED], more: [7 * 16, 24] },
  ]);
  // The kinds have four bits for themselves.
  expect(Math.max(BOX, PICTURE, CROSSED, SOFT, DOTS)).toBeLessThan(16);
});

it("keeps how high it stands and how thick it is, and none of its numbers touches another", () => {
  const shapes = new Shapes();
  [shapes.tag, shapes.height, shapes.isLabel] = [4095, 0xffff, true];
  shapes.box(rect, { place: 0xffff, fill: 1, isCrossed: true, thick: LABEL - 1 });
  shapes.isLabel = false;
  shapes.box(rect, { place: 0, fill: 1, thick: 14 });
  [shapes.tag, shapes.height] = [0, 26];
  shapes.picture(rect, { u: 4000, v: 900, wide: 90, high: 22 }, 1);
  expect([0, 1, 2].map((shape) => read(shapes, shape))).toMatchObject([
    { from: [0, 0], kind: [0xffff, CROSSED + 4095 * 16], stands: [0xffff, 0xffff] },
    { from: [0, 0], kind: [0, BOX + 4095 * 16], stands: [0xffff, 14] },
    { from: [4000, 900], kind: [1, PICTURE], stands: [26, 0] },
  ]);
  // A copy stands as high, and a list that begins anew lies flat on the board.
  const copy = new Shapes();
  copy.copy(shapes, 1, 3, 5);
  expect(read(copy, 1)).toMatchObject({ kind: [6, PICTURE], stands: [26, 0] });
  shapes.clear();
  shapes.box(rect, { place: 0, fill: 1 });
  expect(read(shapes, 0)).toMatchObject({ kind: [0, BOX], stands: [0, 0] });
});

it("knows where a picture is in the store, and how big it is there", () => {
  const shapes = new Shapes();
  shapes.picture(rect, { u: 4000, v: 900, wide: 90, high: 22 }, 1);
  expect(read(shapes, 0)).toMatchObject({
    from: [4000, 900],
    kind: [1, PICTURE],
    more: [90, 22],
    colors: [0, 0],
  });
  shapes.picture(rect, { u: 12, v: 34, wide: 56, high: 18 }, 2, {
    ink: 0x1b2440ff,
    isOnWhite: true,
  });
  shapes.picture(rect, { u: 12, v: 34, wide: 56, high: 18 }, 3, { ink: 0xe3def4ff });
  expect(read(shapes, 1)).toMatchObject({ kind: [2, PICTURE], colors: [0x1b2440ff, 255] });
  expect(read(shapes, 2)).toMatchObject({ kind: [3, PICTURE], colors: [0xe3def4ff, 128] });
});

it("keeps how far dots are from each other as it is, because a mistake would add up", () => {
  const shapes = new Shapes();
  putDots(shapes, rect, { place: 3, fill: 0x2a2c32ff, size: 1.2, step: 17.3 });
  putDots(shapes, rect, { place: 3, fill: 0xeceae3e6, size: 1.2, step: 17.3, isLight: true });
  expect(read(shapes, 0)).toMatchObject({ kind: [3, DOTS], colors: [0x2a2c32ff, 0] });
  expect(read(shapes, 1)).toMatchObject({ kind: [3, DOTS], colors: [0xeceae3e6, 1] });
  expect([shapes.floats[4], shapes.floats[6]]).toEqual([17.3, 1.2].map(Math.fround));
});

it("grows, copies, and gives the copies places of their own", () => {
  const row = new Shapes(1);
  row.box(rect, { place: 0, fill: 1 });
  row.box({ ...rect, x: 9 }, { place: 1, fill: 2, isCrossed: true });
  const all = new Shapes(1);
  all.box(rect, { place: 0, fill: 3 });
  all.copy(row, 0, 2, 5);
  all.copy(row, 1, 2, 7);
  expect(all.count).toBe(4);
  expect([0, 1, 2, 3].map((shape) => read(all, shape))).toMatchObject([
    { kind: [0, BOX], colors: [3, 0] },
    { kind: [5, BOX], colors: [1, 0] },
    { rect: [9, 2, 3, 4], kind: [6, CROSSED], colors: [2, 0] },
    { kind: [8, CROSSED] },
  ]);
  // What it was copied from is still the same.
  expect(read(row, 1)).toMatchObject({ kind: [1, CROSSED] });
  all.clear();
  all.box(rect, { place: 0, fill: 4 });
  expect(read(all, 0)).toMatchObject({ from: [0, 0], more: [0, 0], colors: [4, 0] });
});

it("says how far a soft box ends, where another one has its edge", () => {
  const shapes = new Shapes();
  shapes.box(rect, { place: 1, fill: 0x00000080, line: 26, round: 34, isSoft: true });
  expect(read(shapes, 0)).toMatchObject({
    ...{ kind: [1, SOFT], more: [34 * 16, 26 * 16] },
    colors: [0x80, 0],
  });
});

it("says whether it's still the same list", () => {
  const shapes = new Shapes();
  const versions = new Set<string>();
  const note = (): number => versions.add(`${shapes.turn} ${shapes.count}`).size;
  expect(note()).toBe(1);
  shapes.box(rect, { place: 0, fill: 1 });
  expect(note()).toBe(2);
  // Begun anew with as many as before, it's another one.
  shapes.clear();
  shapes.box(rect, { place: 0, fill: 2 });
  expect(note()).toBe(3);
  expect(note()).toBe(3);
});
