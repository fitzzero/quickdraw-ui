import { expect, it } from "vitest";
import type { Rect, Spot } from "#engine/shape";
import { cameraOf, type Eye, seenAt, standsAt } from "#scene/eye";
import { eyeFor, FRONT, Gaze, HOME } from "#scene/gaze";
import { DEEP, TALL, WIDE } from "#scene/plots";

const ROOM: Rect = { x: 290, y: 60, wide: 760, high: 700 };
const CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].map((z): Spot => [(x * WIDE) / 2, 0, (z * DEEP) / 2]),
);
/** From where to where the floor is on the page. */
function floorIn(eye: Eye): Rect {
  const camera = cameraOf(eye);
  const all = CORNERS.map((spot) => seenAt(camera, spot));
  const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, wide: Math.max(...xs) - x, high: Math.max(...ys) - y };
}
function isIn(one: Rect, room: Rect): boolean {
  return (
    one.x >= room.x - 0.01 &&
    one.y >= room.y - 0.01 &&
    one.x + one.wide <= room.x + room.wide + 0.01 &&
    one.y + one.high <= room.y + room.high + 0.01
  );
}

it("has all of the floor in the room that there is, from every side and height", () => {
  for (const room of [
    ROOM,
    { x: 0, y: 0, wide: 1900, high: 500 },
    { x: 5, y: 90, wide: 380, high: 300 },
  ]) {
    for (let around = -180; around < 180; around += 30) {
      for (const above of [18, 37, 60, 78, 90]) {
        for (const isTurned of [false, true]) {
          expect(isIn(floorIn(eyeFor({ around, above }, room, isTurned)), room)).toBe(true);
        }
      }
    }
  }
});

it("stays as large while somebody goes around it", () => {
  const sizes = [0, 45, 90, 200].map((around) => {
    const { lens = 0, far, middle } = eyeFor({ around, above: 37 }, ROOM, true);
    return [lens / far, ...middle];
  });
  for (const size of sizes) {
    expect(size).toEqual((sizes[0] ?? []).map((one) => expect.closeTo(one, 6)));
  }
});

it("is a flat plan from right above", () => {
  const eye = eyeFor(FRONT, ROOM, false);
  const camera = cameraOf(eye);
  const [low, high] = [0, TALL].map((y) => seenAt(camera, [WIDE / 2, y, DEEP / 2]));
  expect(
    Math.hypot((high?.[0] ?? 0) - (low?.[0] ?? 0), (high?.[1] ?? 0) - (low?.[1] ?? 0)),
  ).toBeLessThan(2);
  const { wide, high: deep } = floorIn(eye);
  expect(wide / deep).toBeCloseTo(WIDE / DEEP, 2);
});

it("leaves more room around the floor for larger names", () => {
  const low = { x: 0, y: 0, wide: 900, high: 300 };
  const roomWith = (name: number): readonly [above: number, below: number] => {
    const gaze = new Gaze(FRONT);
    gaze.move(low, true, name);
    const { y, high } = floorIn(gaze.eye(false));
    return [y, low.high - y - high];
  };
  const [above, below] = roomWith(0);
  expect(roomWith(22)).toEqual([above, below]);
  const large = roomWith(44);
  expect(large[0] / above).toBeCloseTo(2, 1);
  expect(large[1] / below).toBeCloseTo(2, 1);
});

it("never gets so low that a roof is above the eye", () => {
  const gaze = new Gaze({ around: 10, above: 2 });
  gaze.move(ROOM, true);
  gaze.pull([0, -4000]);
  gaze.advance(1e6, [1, 1]);
  expect(standsAt(gaze.eye(true))[1]).toBeGreaterThan(TALL);
});

it("flies from where it is, also when somebody turns it around halfway, three times", () => {
  const gaze = new Gaze(HOME);
  gaze.move(ROOM, true);
  const there = { around: 120, above: 50 };
  let last = gaze.now;
  let most = 0;
  const step = (): boolean => {
    const isMoving = gaze.advance(16, [0, 0]);
    const { now } = gaze;
    most = Math.max(most, Math.abs(now.around - last.around), Math.abs(now.above - last.above));
    last = now;
    return isMoving;
  };
  for (const to of [there, HOME, there]) {
    gaze.fly(to);
    for (let k = 0; k < 30; k++) {
      step();
    }
    expect(gaze.now.around).not.toBe(to.around);
  }
  gaze.fly(HOME);
  let pictures = 0;
  while (step()) {
    pictures += 1;
  }
  expect(pictures).toBeLessThan(80);
  expect(gaze.now).toEqual(HOME);
  // Nothing ever jumps.
  expect(most).toBeLessThan(8);
});

it("takes the shorter way around", () => {
  const gaze = new Gaze({ around: 170, above: 40 });
  gaze.fly({ around: -170, above: 40 });
  gaze.advance(550, [0, 0]);
  expect(Math.abs(gaze.now.around)).toBeCloseTo(180, 6);
  gaze.advance(1000, [0, 0]);
  expect(gaze.now.around).toBe(-170);
});

it("goes to another room within the same window, and is there at once in another window", () => {
  const gaze = new Gaze(HOME);
  gaze.move(ROOM, false);
  const [first] = [gaze.eye(false)];
  gaze.move({ ...ROOM, x: 0 }, false);
  expect(gaze.eye(false).middle[0]).toBeCloseTo(first.middle[0], 6);
  expect(gaze.advance(300, [0, 0])).toBe(true);
  expect(gaze.eye(false).middle[0]).toBeLessThan(first.middle[0]);
  gaze.advance(2000, [0, 0]);
  expect(gaze.eye(false).middle[0]).toBeCloseTo(first.middle[0] - 290, 6);
  gaze.move(ROOM, true);
  expect(gaze.eye(false).middle[0]).toBeCloseTo(first.middle[0], 6);
});

it("leans toward the mouse, and rests when it's gone", () => {
  const gaze = new Gaze(HOME);
  gaze.move(ROOM, true);
  while (gaze.advance(16, [1, -1])) {
    // It takes a moment.
  }
  expect(gaze.eye(false)).toMatchObject({ turn: HOME.around + 6, above: HOME.above + 4 });
  while (gaze.advance(16, [0, 0])) {
    // And back.
  }
  expect(gaze.eye(false)).toMatchObject({ turn: HOME.around, above: HOME.above });
});
