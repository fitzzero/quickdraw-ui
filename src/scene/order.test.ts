import { expect, it } from "vitest";
import { aimAt } from "#scene/aim";
import { cameraOf, crossAt, type Eye, seenAt, standsAt } from "#scene/eye";
import { type Block, inOrder } from "#scene/order";
import type { Point, Spot } from "#engine/shape";

/** The same numbers in every run. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}
/** Blocks of any size on a floor, none of which touches another one. Some can hover above the others. */
function townFrom(roll: () => number, count: number, hovers = 0): readonly Block[] {
  const all: Block[] = [];
  for (let tries = 0; tries < count * 12 && all.length < count; tries++) {
    const [wide, deep] = [8 + roll() * 150, 8 + roll() * 150];
    const [left, near] = [roll() * 700 - 350, roll() * 440 - 220];
    const low = roll() < hovers ? 40 + roll() * 200 : 0;
    const high = low + 4 + roll() ** 2 * (hovers > 0 ? 60 : 300);
    const one = { left, right: left + wide, near, far: near + deep, low, high };
    const isFree = all.every(
      (other) =>
        one.right < other.left ||
        other.right < one.left ||
        one.far < other.near ||
        other.far < one.near ||
        one.high < (other.low ?? 0) ||
        other.high < one.low,
    );
    if (isFree) {
      all.push(one);
    }
  }
  return all;
}
/** From any side, from low down to right above, and from far away to right over a roof. */
const eyeFrom = (roll: () => number, least: number): Eye => ({
  turn: roll() * 360 - 180,
  above: least + roll() * (90 - least),
  far: 420 + roll() * 1400,
  at: [roll() * 200 - 100, roll() * 60, roll() * 200 - 100],
  middle: [500, 400],
});

/** The outline of some points, turning one way. */
function outlineOf(points: readonly Point[]): readonly Point[] {
  const some = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: readonly Point[]): readonly Point[] => {
    const line: Point[] = [];
    for (const point of from) {
      while (line.length > 1 && turnAt(line.at(-2) as Point, line.at(-1) as Point, point) <= 0) {
        line.pop();
      }
      line.push(point);
    }
    return line.slice(0, -1);
  };
  return [...half(some), ...half([...some].reverse())];
}
const turnAt = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point): number =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
/** How far inside of an outline a point is, at least. */
const insideBy = (outline: readonly Point[], point: Point): number =>
  Math.min(
    ...outline.map((a, k) => {
      const b = outline[(k + 1) % outline.length] as Point;
      return turnAt(a, b, point) / Math.max(1e-9, Math.hypot(b[0] - a[0], b[1] - a[1]));
    }),
  );

it.each([
  ["from all sides", { seed: 4711, least: 12, hovers: 0 }],
  ["from right above", { seed: 12, least: 72, hovers: 0 }],
  ["also when some of them hover", { seed: 99, least: 25, hovers: 0.3 }],
])("draws last whatever a ray from the eye hits first, %s", (_, { seed, least, hovers }) => {
  const roll = dice(seed);
  let looked = 0;
  const wrong: string[] = [];
  for (let town = 0; town < 300; town++) {
    const eye = eyeFrom(roll, least);
    const camera = cameraOf(eye);
    const [ex, ey, ez] = standsAt(eye);
    const all = townFrom(roll, 4 + Math.floor(roll() * 30), hovers).filter(
      // Whoever is inside of a block sees none of this.
      ({ left, right, near, far, high }) =>
        ex < left - 1 || ex > right + 1 || ez < near - 1 || ez > far + 1 || ey > high + 1,
    );
    const isAhead = (one: Block): boolean =>
      cornersOf(one).every((spot) => {
        const [a = 0, b = 0, c = 0, d = 0] = camera.slice(8);
        return a * spot[0] + b * spot[1] + c * spot[2] + d > 0.05;
      });
    const shown = all.filter(isAhead);
    const order = inOrder(shown, standsAt(eye));
    expect(new Set(order).size).toBe(shown.length);
    const outlines = new Map(
      order.map((one) => [one, outlineOf(cornersOf(one).map((spot) => seenAt(camera, spot)))]),
    );
    for (let tries = 0; tries < 100; tries++) {
      const point: Point = [roll() * 1000, roll() * 800];
      const deep = order.map((one) => insideBy(outlines.get(one) ?? [], point));
      if (deep.some((far) => Math.abs(far) < 0.05)) {
        // Right on an edge, both answers are fine.
        continue;
      }
      const top = deep.reduce((found, far, n) => (far > 0 ? n : found), -1);
      const hit = aimAt(eye, point, order);
      looked += top >= 0 ? 1 : 0;
      if ((hit ?? -1) !== top) {
        wrong.push(`town ${town} at ${point}: ${hit}, and not ${top}`);
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(looked).toBeGreaterThan(5000);
});
const cornersOf = ({ left, right, near, far, low = 0, high }: Block): readonly Spot[] =>
  [left, right].flatMap((x) => [near, far].flatMap((z) => [low, high].map((y): Spot => [x, y, z])));

it("knows an order between two from above, and doesn't care which one comes first", () => {
  const eye: Eye = { turn: 0, above: 40, far: 900, at: [0, 0, 0], middle: [400, 300] };
  const [front, back] = [
    { left: -50, right: 50, near: -100, far: -20, high: 60 },
    { left: -50, right: 50, near: 20, far: 100, high: 60 },
  ];
  expect(inOrder([front, back], standsAt(eye))).toEqual([back, front]);
  expect(inOrder([back, front], standsAt(eye))).toEqual([back, front]);
  // From the other side, it's the other way around.
  const behind = standsAt({ ...eye, turn: 180 });
  expect(inOrder([back, front], behind)).toEqual([front, back]);
});

it("finds nothing beside all of them, and nothing at the sky", () => {
  const eye: Eye = { turn: 30, above: 20, far: 900, at: [0, 0, 0], middle: [400, 300] };
  const one = { left: -50, right: 50, near: -50, far: 50, high: 80 };
  const [x, y] = seenAt(cameraOf(eye), [0, 80, 0]);
  expect(aimAt(eye, [x, y + 3], [one])).toBe(0);
  expect(aimAt(eye, [x + 400, y], [one])).toBeUndefined();
  expect(aimAt(eye, [x, -5000], [one])).toBeUndefined();
  expect(crossAt(eye, [x, -5000], [1, 0])).toBeUndefined();
});
