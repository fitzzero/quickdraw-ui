// Where one sees what stands in space, and the way back from there. All of it has to be the same for the engine, which works
// with twelve numbers, and for whoever asks what is below the mouse.
import { expect, it } from "vitest";
import type { Point, Spot } from "#engine/shape";
import {
  cameraOf,
  crossAt,
  type Eye,
  eyeBetween,
  floorAt,
  LENS,
  seenAt,
  sizeAt,
  standsAt,
} from "#scene/eye";

const FRONT: Eye = { turn: 0, above: 0, far: LENS, at: [0, 0, 0], middle: [400, 300] };
const ABOVE: Eye = { turn: 32, above: 37, far: 1520, at: [-20, 74, -10], middle: [500, 320] };
const near = ([x, y]: Point): readonly [number, number] => [
  Math.round(x * 1000) / 1000 + 0,
  Math.round(y * 1000) / 1000 + 0,
];

it("sees everything in its own size from right in front, with up going up", () => {
  const camera = cameraOf(FRONT);
  expect(near(seenAt(camera, [0, 0, 0]))).toEqual([400, 300]);
  expect(near(seenAt(camera, [120, 50, 0]))).toEqual([520, 250]);
  // What is further away is smaller, and closer to the middle.
  const [x, y] = seenAt(camera, [120, 50, 400]);
  expect([x < 520, x > 400, y > 250, y < 300]).toEqual([true, true, true, true]);
  expect(sizeAt(camera, [0, 0, 0])).toBeCloseTo(1, 6);
  expect(sizeAt(camera, [0, 0, LENS])).toBeCloseTo(0.5, 6);
});

it("goes around to the right side, and looks down from above", () => {
  const right = cameraOf({ ...FRONT, turn: 30 });
  const sizes = ([-200, 200] as const).map((x) => sizeAt(right, [x, 0, 0]));
  // Whoever stands on the right has the right end next to them.
  expect(sizes[1]).toBeGreaterThan(sizes[0] ?? 0);
  const above = cameraOf({ ...FRONT, above: 30 });
  const [, back] = seenAt(above, [0, 0, 200]);
  const [, front] = seenAt(above, [0, 0, -200]);
  expect(back).toBeLessThan(front);
  // It looks at the same point all the time.
  for (const eye of [FRONT, ABOVE, { ...ABOVE, turn: -140 }]) {
    expect(near(seenAt(cameraOf(eye), eye.at))).toEqual(near(eye.middle));
  }
});

it("finds the way back from the page to the floor", () => {
  for (const spot of [
    [0, 0, 0],
    [-310, 0, 150],
    [222, 0, -333],
  ] as readonly Spot[]) {
    const back = floorAt(ABOVE, seenAt(cameraOf(ABOVE), spot));
    back?.forEach((one, k) => expect(one).toBeCloseTo(spot[k] ?? 0, 4));
  }
  const roof = floorAt(ABOVE, seenAt(cameraOf(ABOVE), [80, 120, 40]), 120);
  roof?.forEach((one, k) => expect(one).toBeCloseTo([80, 120, 40][k] ?? 0, 4));
  // Above the horizon there's no floor.
  expect(floorAt({ ...ABOVE, above: 5 }, [500, -2000])).toBeUndefined();
});

it("knows where the eye itself is, and what is between two of them", () => {
  const [x, y, z] = standsAt(ABOVE);
  const [atX, atY, atZ] = ABOVE.at;
  expect(Math.hypot(x - atX, y - atY, z - atZ)).toBeCloseTo(ABOVE.far, 6);
  expect(y).toBeGreaterThan(0);
  expect(eyeBetween(FRONT, ABOVE, 0)).toEqual({ ...FRONT, lens: LENS });
  expect(eyeBetween(FRONT, ABOVE, 1)).toEqual({ ...ABOVE, lens: LENS });
  expect(eyeBetween(FRONT, { ...ABOVE, lens: 700 }, 0.5)).toMatchObject({ turn: 16, lens: 900 });
});

it("sees twice as much of everything through twice the lens, and finds the way back to any plane", () => {
  const larger = { ...ABOVE, lens: LENS * 2 };
  const spot: Spot = [130, 90, -210];
  const [once, twice] = [seenAt(cameraOf(ABOVE), spot), seenAt(cameraOf(larger), spot)];
  for (const way of [0, 1] as const) {
    const from = ABOVE.middle[way];
    expect(twice[way] - from).toBeCloseTo(2 * (once[way] - from), 6);
  }
  for (const eye of [ABOVE, larger]) {
    for (const axis of [0, 1, 2] as const) {
      const back = crossAt(eye, seenAt(cameraOf(eye), spot), [axis, spot[axis]]);
      back?.forEach((one, k) => expect(one).toBeCloseTo(spot[k] ?? 0, 4));
      expect(back).toHaveLength(3);
    }
  }
});

it("says some place for what lies behind the eye as well, so nobody has to ask first", () => {
  const [x, y] = seenAt(cameraOf(FRONT), [10, 0, -5000]);
  expect([Number.isFinite(x), Number.isFinite(y)]).toEqual([true, true]);
});
