// The pieces of a body, and the light on them. `browser/bodies-picture.spec.ts` lays all of it onto the engine's picture.
import { expect, it } from "vitest";
import type { Point } from "#engine/shape";
import { cornersOf, lightOn, piecesOf } from "#sketch/body";

const INK = 0x808080ff;
const always = (): number => INK;
/** How bright each step of a gradient is, by its red. */
const redsOf = (...light: Parameters<typeof lightOn>): readonly number[] =>
  lightOn(...light)[2].map(([, ink]) => ink >>> 24);

it("has no more pieces than bends that one sees, and none without a length", () => {
  const straight = Array.from({ length: 50 }, (_, k): Point => [k, 5]);
  expect(piecesOf(straight, always)).toEqual([{ from: [0, 5], to: [49, 5], ink: INK }]);
  const bent: readonly Point[] = [
    [0, 0],
    [30, 0],
    [30, 0],
    [30, 40],
  ];
  expect(piecesOf(bent, always).map(({ from, to }) => [from, to])).toEqual([
    [
      [0, 0],
      [30, 0],
    ],
    [
      [30, 0],
      [30, 40],
    ],
  ]);
  // A point that stands alone is a ball.
  for (const run of [bent.slice(0, 1), [[7, 7] as const, [7, 7] as const]]) {
    expect(piecesOf(run, always)).toHaveLength(1);
  }
});

it("goes from one color to the next in steps that nobody sees", () => {
  const ends: readonly Point[] = [
    [0, 0],
    [100, 0],
  ];
  const pieces = piecesOf(ends, (k) => (k === 0 ? 0x000000ff : 0xa00000ff));
  const reds = pieces.map(({ ink }) => ink >>> 24);
  expect(reds.length).toBe(20);
  expect(Math.max(...reds.slice(1).map((red, k) => red - (reds[k] ?? 0)))).toBeLessThanOrEqual(8);
  expect([pieces[0]?.from, pieces.at(-1)?.to]).toEqual(ends);
});

it("lets two pieces share their corners, on the line that halves their angle", () => {
  const run: readonly Point[] = [
    [0, 0],
    [30, 0],
    [30, 40],
  ];
  const [first = [], second = []] = cornersOf(piecesOf(run, always), 5);
  // The first one begins as far before its start as a round end goes.
  expect(first).toEqual([
    [-5, 5],
    [25, 5],
    [35, -5],
    [-5, -5],
  ]);
  expect(second).toEqual([
    [25, 5],
    [25, 45],
    [35, 45],
    [35, -5],
  ]);
  // However sharp a bend is, no corner is far away.
  const back: readonly Point[] = [
    [0, 0],
    [30, 0],
    [0, 0.5],
  ];
  const far = cornersOf(piecesOf(back, always), 5).flat();
  expect(Math.max(...far.map(([x, y]) => Math.hypot(x, y)))).toBeLessThan(55);
});

it("lets light fall from the upper left", () => {
  const [left, right, middle]: Point[] = [
    [10, 50],
    [90, 50],
    [50, 50],
  ];
  const tube = redsOf({ from: left ?? [0, 0], to: right ?? [0, 0], ink: INK }, 10, 1);
  // Across a tube that lies: bright above its middle, and dark along its lower side.
  expect(tube.indexOf(Math.max(...tube))).toBeLessThan(6);
  expect(tube.at(-1)).toBe(Math.min(...tube));
  expect(tube.at(-1)).toBeLessThan(0x80 / 2);
  // It's the same tube, whichever end somebody begins at. The gradient only goes the other way then.
  const turned = redsOf({ from: right ?? [0, 0], to: left ?? [0, 0], ink: INK }, 10, 1);
  expect(turned).toEqual([...tube].reverse());
  // A ball gets darker the further it is from its brightest spot. Half as round, it loses half of that.
  const ballOf = (deep: number): readonly number[] =>
    redsOf({ from: middle ?? [0, 0], to: middle ?? [0, 0], ink: INK }, 10, deep);
  const [ball, half] = [ballOf(1), ballOf(0.5)];
  expect(ball).toEqual([...ball].sort((one, other) => other - one));
  for (const [k, red] of half.entries()) {
    expect(Math.abs(red - (0x80 + (ball[k] ?? 0)) / 2)).toBeLessThanOrEqual(1);
  }
});
