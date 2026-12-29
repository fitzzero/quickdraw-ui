// How a chart stands on each of its ways: nothing may jump, wherever somebody turns around.
import { expect, it } from "vitest";
import { poseAt, poseInto, TURN } from "#chart/pose";
import { eased, Way } from "#sketch/way";

const STEPS = 2000;
const all = Array.from({ length: STEPS + 1 }, (_, k) => k / STEPS);

it("goes from one end to the other without a jump, and stands still at both", () => {
  expect([eased(0), eased(0.5), eased(1)]).toEqual([0, 0.5, 1]);
  for (const [k, at] of all.entries()) {
    expect(Math.abs(eased(at) - eased(all[k - 1] ?? 0))).toBeLessThan(4 / STEPS);
  }
});

it("begins and ends a way into a lane exactly where a chart stands", () => {
  for (const front of [0, 0.4, 1]) {
    for (const isSum of [true, false]) {
      const [first, last] = [poseInto(0, front, isSum), poseInto(1, front, isSum)];
      expect(first).toEqual({ isOuter: true, pose: poseAt(front, true), lane: 1, like: 1 });
      expect(last).toEqual({ isOuter: false, pose: poseAt(front, isSum), lane: 0, like: 0 });
    }
  }
});

it("has the lane alone at the front when its parts come, and they stand on each other there", () => {
  const [before, after] = [poseInto(TURN - 1e-9, 0, true), poseInto(TURN, 0, true)];
  expect(before.pose.apart).toBeCloseTo(0, 6);
  expect(before.pose.others).toBeCloseTo(0, 6);
  expect(after).toMatchObject({ isOuter: false, lane: 1, pose: { apart: 0, stacked: 1 } });
  // From the front, the lane has stood on others. It's on the floor by then.
  expect(poseInto(TURN - 1e-9, 1, true).pose.stacked).toBeCloseTo(0, 6);
  expect(poseInto(TURN, 1, true).pose.stacked).toBe(1);
  // While one still sees the lane, its parts hardly move.
  const still = all
    .map((at) => poseInto(at, 0, true))
    .filter(({ isOuter, lane }) => !isOuter && lane > 0.1);
  expect(Math.min(...still.map(({ pose }) => pose.stacked))).toBeGreaterThan(0.98);
});

it("never jumps on the way into a lane, on both sides of the turn", () => {
  for (const front of [0, 0.5, 1]) {
    for (const [k, at] of all.entries()) {
      const [last, now] = [poseInto(all[k - 1] ?? 0, front, true), poseInto(at, front, true)];
      if (last.isOuter === now.isOuter) {
        for (const name of ["apart", "stacked", "others"] as const) {
          expect(Math.abs(now.pose[name] - last.pose[name])).toBeLessThan(8 / STEPS);
        }
      }
    }
  }
});

it("takes about a second, and can turn around anywhere", () => {
  const way = new Way(0, 1);
  let [time, isOn] = [0, true];
  while (isOn) {
    isOn = way.go(16);
    time += 16;
  }
  expect(way.at).toBe(1);
  expect(time).toBeGreaterThan(900);
  expect(time).toBeLessThan(1300);
  way.to = 0;
  way.go(300);
  const half = way.at;
  way.to = 1;
  way.go(16);
  expect(way.at).toBeGreaterThan(half);
  expect(way.at - half).toBeLessThan(0.02);
  way.settle();
  expect([way.at, way.go(16)]).toEqual([1, false]);
});
