import { expect, it } from "vitest";
import type { Pose } from "#engine/flesh";
import { backFrom, onto, placed, stanceOf, type Thing } from "#solid/lean";

const ROW: Thing = { wide: 360, high: 68, thick: 6, rises: 5, leans: 3 };
const BUTTON: Thing = { wide: 80, high: 44, thick: 5, rises: 4, leans: 3 };
/** Where a point is, once all of this has happened to it. */
function move(
  [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]: Pose,
  x: number,
  y: number,
): readonly [x: number, y: number, near: number] {
  const by = g * x + h * y + i;
  // Whoever looks at the page is 900 pixels away.
  return [(a * x + b * y + c) / by, (d * x + e * y + f) / by, (1 - by) * 900];
}
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
/** How far above its place each corner of a thing is. */
const nearIn = (thing: Thing, mouse?: readonly [number, number]): readonly number[] =>
  CORNERS.map(
    ([x, y]) =>
      move(stanceOf(thing, mouse).pose, (x * thing.wide) / 2, (y * thing.high) / 2)[2] as number,
  );

it("does nothing to a thing at rest, wherever the mouse is", () => {
  const { pose, light } = stanceOf({ ...ROW, rises: 0, leans: 0 }, [100, 20]);
  expect(pose.map((one) => one + 0)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  expect(light + 0).toBe(0);
});

it("knows the way back from anywhere", () => {
  for (const thing of [ROW, BUTTON, { ...ROW, rises: -3 }]) {
    const { pose } = stanceOf(thing, [thing.wide / 3, -9]);
    for (const [x, y] of [
      [0, 0],
      [-thing.wide / 2, thing.high / 2],
      [12, -7],
    ] as const) {
      // Both ways, because an element first goes there, and what is on it goes back from that.
      for (const both of [onto(pose, backFrom(pose)), onto(backFrom(pose), pose)]) {
        const [toX, toY] = move(both, x, y);
        expect(Math.max(Math.abs(toX - x), Math.abs(toY - y))).toBeLessThan(1e-9);
      }
    }
  }
});

it("brings a thing nearer without a mouse: it goes up, and gets a little larger", () => {
  const { pose } = stanceOf(ROW);
  const [x, y, near] = move(pose, 0, 0);
  expect([x, y]).toEqual([0, -5]);
  expect(near).toBeCloseTo(5);
  const [right, below] = move(pose, 180, 34);
  expect(right).toBeCloseTo(180 / (1 - 5 / 900));
  expect(below).toBeCloseTo(34 / (1 - 5 / 900) - 5);
  expect(new Set(nearIn(ROW).map((one) => one.toFixed(6))).size).toBe(1);
});

it("comes toward the mouse with the corner next to it, and stops at its edge", () => {
  const [topLeft = 0, topRight = 0, bottomLeft = 0, bottomRight = 0] = nearIn(ROW, [170, 30]);
  expect(bottomRight).toBeGreaterThan(topRight);
  expect(topRight).toBeGreaterThan(bottomLeft);
  expect(bottomLeft).toBeGreaterThan(topLeft);
  expect(nearIn(ROW, [5000, 5000])).toEqual(nearIn(ROW, [180, 34]));
});

it("never lets a corner of its face go below the page", () => {
  const things = [20, 44, 90, 360, 1400].flatMap((wide) =>
    [20, 44, 68, 300].flatMap((high) =>
      [-6, -3, 0, 2, 5, 20].flatMap((rises) =>
        [0, 1, 3, 12].map((leans): Thing => ({ wide, high, thick: 6, rises, leans })),
      ),
    ),
  );
  for (const thing of things) {
    const near = CORNERS.flatMap(([x, y]) => nearIn(thing, [x * thing.wide, y * thing.high]));
    expect(Math.min(...near), JSON.stringify(thing)).toBeGreaterThanOrEqual(-6 - 1e-9);
  }
});

it("leans a wide thing less than a small one, and no thing further than it's told", () => {
  /** In degrees, from its left end to its right one. */
  const turnOf = (thing: Thing): number => {
    const [left = 0, right = 0] = nearIn(thing, [thing.wide, 0]);
    return (Math.atan((right - left) / thing.wide) * 180) / Math.PI;
  };
  expect(turnOf(BUTTON)).toBeCloseTo(3);
  expect(turnOf(ROW)).toBeLessThan(turnOf(BUTTON));
  expect(turnOf(ROW)).toBeGreaterThan(1);
});

it("goes into the page with the side that somebody presses", () => {
  const [left = 0, right = 0] = nearIn({ ...BUTTON, rises: -3 }, [30, 0]);
  expect(right).toBeLessThan(-3);
  expect(left).toBeGreaterThan(-3);
});

it("gets lighter when it turns to the light, which falls from the left and from above", () => {
  const lightAt = (x: number, y: number): number => stanceOf(BUTTON, [x, y]).light;
  // The side next to the mouse comes nearer, so the face turns away from there.
  expect(lightAt(40, 0)).toBeGreaterThan(0);
  expect(lightAt(-40, 0)).toBeLessThan(0);
  expect(lightAt(0, 22)).toBeGreaterThan(0);
  expect(lightAt(0, -22)).toBeLessThan(0);
});

it("says the same from the corner of the window, and lets a button go along with its row", () => {
  const [row, button] = [stanceOf(ROW, [100, 10]).pose, stanceOf(BUTTON, [-20, 5]).pose];
  // On a screen with two pixels for each one of the page.
  const [rowThere, buttonThere] = [placed(row, [500, 300], 2), placed(button, [760, 310], 2)];
  const [x, y] = move(row, 60, -12);
  const [left, top] = move(rowThere, 500 + 120, 300 - 24);
  expect(left).toBeCloseTo(500 + x * 2);
  expect(top).toBeCloseTo(300 + y * 2);
  // First the button on its row, and then the row with all that is on it.
  const [ownX, ownY] = move(buttonThere, 790, 300);
  const goal = move(rowThere, ownX, ownY);
  const both = move(onto(rowThere, buttonThere), 790, 300);
  expect(both[0]).toBeCloseTo(goal[0]);
  expect(both[1]).toBeCloseTo(goal[1]);
});
