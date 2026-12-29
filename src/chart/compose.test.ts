// Where everything in a chart is in one picture: the plane right below the mouse, parts that look like the lane they come from,
// and the lane that somebody means.
import { expect, it } from "vitest";
import { compose, type Composed, type Now } from "#chart/compose";
import { heightAt } from "#chart/draw";
import { addedUp, diceWith, givenOf, lanesWith, seriesWith } from "#chart/fixture";
import { rangeOf } from "#chart/given";
import { TURN } from "#chart/pose";
import { Sides } from "#chart/side";
import { type Around, topOf } from "#chart/stage";
import { laneAt, momentAt } from "#chart/under";
import type { Point, Spot } from "#engine/shape";
import { seenAt } from "#scene/eye";
import { bones } from "#skin/bones";

const EDGES: Around = {
  ...{ left: 50, right: 90, top: 34, bottom: 28, wall: 72, half: 22 },
  ...{ named: new Set(), hasScale: true },
};
const nowWith = (now: Partial<Now> & Pick<Now, "given">): Now => ({
  ...{ view: {}, window: rangeOf(now.given), size: { wide: 900, high: 460 }, edges: EDGES },
  ...{ paper: bones.paper, front: 0, lean: [0, 0], hand: undefined },
  ...{ into: undefined, fade: undefined },
  ...now,
});
/** Where the bright edge of the plane is at this height of the page. */
function edgeAt({ scene, camera }: Composed, y: number): number {
  const { plane = Number.NaN, stage, pose, high } = scene;
  const near = -stage.edge * (1 - pose.front);
  const [low, top] = [0, topOf(high, pose.front)].map((up) => seenAt(camera, [plane, up, near]));
  const [[a, b], [c, d]] = [low, top] as [Point, Point];
  return a + ((c - a) * (y - b)) / (d - b);
}

it("holds the plane right below the mouse, from wherever one looks", () => {
  const dice = diceWith(21);
  const given = givenOf(lanesWith(4, dice));
  const sides = new Sides();
  let count = 0;
  for (let round = 0; round < 400 && count < 100; round++) {
    const hand: Point = [60 + dice() * 700, 60 + dice() * 340];
    const [front, lean] = [
      [0, 1, dice()][round % 3] ?? 0,
      [dice() * 2 - 1, dice() * 2 - 1] as const,
    ];
    const composed = compose(nowWith({ given, hand, front, lean }), sides);
    const [first, last] = rangeOf(given);
    // Beside the chart, it stays at its end.
    if (composed.at !== undefined && composed.at > first && composed.at < last) {
      count += 1;
      expect(Math.abs(edgeAt(composed, hand[1]) - hand[0])).toBeLessThan(0.01);
      expect(momentAt(composed, hand)).toBeCloseTo(composed.at, 6);
    }
  }
  expect(count).toBe(100);
});

it("stays at the first and at the last moment for a hand beside the chart", () => {
  const given = givenOf(lanesWith(3, diceWith(2)), { from: 7000 });
  const at = (x: number): number | undefined =>
    compose(nowWith({ given, hand: [x, 300], front: 1 }), new Sides()).at;
  expect([at(2), at(898)]).toEqual([...rangeOf(given)]);
});

it("shows the parts of a lane exactly as high as the lane was, when they come", () => {
  const dice = diceWith(5);
  for (let round = 0; round < 12; round++) {
    const parts = lanesWith(2 + (round % 4), dice, "part").map((lane, n) => ({
      ...lane,
      // Some have a gap, and some have nothing at all.
      of: round % 3 === 1 && n === 1 ? lane.of.map(() => 0) : lane.of,
    }));
    const lane = { id: "it", name: "It", of: addedUp(parts.map(({ of }) => of)) };
    const others = lanesWith(2, dice, "other");
    const outer = givenOf([others[0], lane, others[1]].filter((one) => one !== undefined));
    const inner = givenOf(parts, { path: ["it"] });
    const front = [0, 0.5, 1][round % 3] ?? 0;
    const sides = new Sides();
    const at = (part: number): Composed =>
      compose(nowWith({ given: inner, front, into: { outer, inner, lane: 1, at: part } }), sides);
    const [before, after] = [at(TURN - 1e-6), at(TURN)];
    const [was, now] = [before.scene.laid.lanes[1], after.scene.laid.lanes.at(-1)];
    const moments = after.scene.side.lines.moments;
    expect(moments).toEqual(before.scene.side.lines.moments);
    moments.forEach((_, k) => {
      const [one, other] = [was?.top[k], now?.top[k]];
      expect(one === undefined).toBe(other === undefined);
      expect(Math.abs((one ?? 0) - (other ?? 0))).toBeLessThan(0.05);
    });
    // One looks at both from the same place, and the lane itself still lies on its parts.
    before.camera.forEach((one, k) => expect(after.camera[k]).toBeCloseTo(one, 3));
    expect(after.scene.lane?.much).toBe(1);
    // In the end, each part has its own height.
    const end = at(1).scene;
    expect(end.laid).toEqual(compose(nowWith({ given: inner, front }), sides).scene.laid);
    expect(end.lane?.much ?? 0).toBe(0);
  }
});

it("lets the lanes stand on each other at the front, up to where they reach together", () => {
  const given = givenOf(lanesWith(4, diceWith(9)));
  const { laid } = compose(nowWith({ given, front: 1 }), new Sides()).scene;
  const top = laid.lanes.at(-1)?.top ?? [];
  top.forEach((one, k) => expect(one).toBeCloseTo(laid.sum[k] ?? -1, 6));
  laid.lanes
    .slice(1)
    .forEach(({ foot }, n) =>
      foot.forEach((one, k) => expect(one).toBeCloseTo(laid.lanes[n]?.top[k] ?? -1, 6)),
    );
  // Days don't add up to anything. So each of them stands on the floor.
  const days = compose(
    nowWith({ given: { ...given, depth: "days" }, front: 1 }),
    new Sides(),
  ).scene;
  expect(days.laid.lanes.every(({ foot }) => foot.every((one) => one === 0))).toBe(true);
  expect(days.laid.sum.every((one) => one === undefined)).toBe(true);
});

it("goes on a bit above the most that there can be, and no further", () => {
  const given = givenOf([{ id: 1, name: "All", of: [10, 41, 90, 10, 0] }]);
  const { laid, high } = compose(nowWith({ given, front: 1 }), new Sides()).scene;
  expect(Math.max(...(laid.lanes[0]?.top.map((one) => one ?? 0) ?? []))).toBeCloseTo(high * 1.1, 6);
});

it("has a gap in all that stands on a lane with a gap, and nowhere else", () => {
  const dice = diceWith(4);
  const [low, middle, top] = [0, 1, 2].map(() => seriesWith(dice));
  const gap = (middle ?? []).map((value, k) => (k > 100 && k < 140 ? null : value));
  const given = givenOf([
    { id: 0, name: "Low", of: low ?? [] },
    { id: 1, name: "Middle", of: gap },
    { id: 2, name: "Top", of: top ?? [] },
  ]);
  const gapsAt = (front: number): readonly boolean[] => {
    const { laid, side } = compose(nowWith({ given, front }), new Sides()).scene;
    const k = side.lines.moments.findIndex((moment) => moment > 118);
    return [...laid.lanes.map((lane) => lane.top[k] === undefined), laid.sum[k] === undefined];
  };
  expect(gapsAt(0)).toEqual([false, true, false, true]);
  expect(gapsAt(1)).toEqual([false, true, true, true]);
});

it("knows which lane somebody means, in the depth and from the front", () => {
  const given = givenOf(lanesWith(4, diceWith(14)));
  for (const [front, depth] of [
    [0, "each"],
    [1, "each"],
    [0, "days"],
    [1, "days"],
  ] as const) {
    const composed = compose(nowWith({ given: { ...given, depth }, front }), new Sides());
    const { scene, camera } = composed;
    const { side, laid, stage, pose } = scene;
    let found = 0;
    for (const moment of [40, 90, 150, 200, 260]) {
      for (const [n, heights] of laid.lanes.entries()) {
        const x = (moment / 288 - 0.5) * stage.wide;
        const k = side.lines.moments.findIndex((one) => one >= moment);
        const [y = 0, foot = 0] = [heightAt(side, heights, moment), heights.foot[k]];
        const spot = (up: number): Spot => [x, up, n * stage.gap * pose.apart];
        // A bit below its line, or right on it.
        const below = depth === "each" ? y - Math.min(6, (y - foot) / 2) : y;
        const lane = laneAt(composed, seenAt(camera, spot(below)));
        found += lane === n ? 1 : 0;
        // In the depth, another one can stand in front of it.
        expect(lane ?? 9, `${front} ${depth} ${moment}`).toBeLessThanOrEqual(n);
      }
    }
    // Where hardly anything is between two lines, both are right.
    expect(found).toBeGreaterThan(11);
  }
  // Beside everything, it's none.
  expect(laneAt(compose(nowWith({ given, front: 1 }), new Sides()), [400, 5])).toBeUndefined();
  expect(laneAt(compose(nowWith({ given, front: 1 }), new Sides()), [5, 300])).toBeUndefined();
});
