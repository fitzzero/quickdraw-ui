// What a panel looks like that stands at an angle: which side is nearer, and what it is on the way to another look.
import { expect, it } from "vitest";
import { column, drawing, row, screen, text } from "#draw/index";
import type { Pose } from "#engine/flesh";
import { type Cells, prepare } from "#engine/page";
import { asLook } from "#flesh/dress";
import { bones } from "#skin/bones";
import type { Skin } from "#skin/skin";
import { dress } from "#solid/dress";
import { carriesWords, turnedBetween, turnedPose, turnedRule, turnOf } from "#solid/turned";

const Page = drawing({
  Home: screen({ Left: column({ Name: text("Ada") }), Right: column({ Row: row.many }) }),
});
const { paper, words } = asLook(bones);
const LOOK = {
  ...{ name: "x", words, paper: { ...paper, depths: [0] } },
  ...{ behind: { fill: 0xff }, kinds: {} },
} as const;
const listOf = (skin: Skin): Cells => prepare(Page, "Home", skin);
const flat = listOf(dress(Page, { ...LOOK, boxes: { Left: { round: 4 } } }));
const turned = listOf(dress(Page, { ...LOOK, boxes: { Left: { turned: { right: 9 } } } }));
const at = flat.cells.findIndex(({ box }) => box.name === "Left");

/** Where a point is, when it's counted from the middle. */
const seen = (
  [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]: Pose,
  point: Point,
): Point => {
  const [x, y] = point;
  const by = g * x + h * y + i;
  return [(a * x + b * y + c) / by, (d * x + e * y + f) / by];
};
type Point = readonly [x: number, y: number];
/** How long each edge of a panel of 400 x 600 is. */
function edgesOf(pose: Pose): Readonly<Record<"left" | "right" | "top" | "bottom", number>> {
  const between = (one: Point, other: Point): number => {
    const [[x, y], [toX, toY]] = [seen(pose, one), seen(pose, other)];
    return Math.hypot(toX - x, toY - y);
  };
  const [topLeft, topRight, bottomLeft, bottomRight] = [
    ...[[-200, -300] as const, [200, -300] as const],
    ...[[-200, 300] as const, [200, 300] as const],
  ] as [Point, Point, Point, Point];
  return {
    left: between(topLeft, bottomLeft),
    right: between(topRight, bottomRight),
    top: between(topLeft, topRight),
    bottom: between(bottomLeft, bottomRight),
  };
}

it("is larger on the side that is nearer, and that's the one that it looks away from", () => {
  const right = edgesOf(turnedPose(turnOf({ right: 9 })));
  expect(right.left).toBeGreaterThan(600);
  expect(right.right).toBeLessThan(600);
  expect(right.top).toBeCloseTo(right.bottom, 6);
  // To the other side, it's the same in a mirror.
  const left = edgesOf(turnedPose(turnOf({ left: 9 })));
  expect([left.left, left.right].map(Math.round)).toEqual(
    [right.right, right.left].map(Math.round),
  );
  const up = edgesOf(turnedPose(turnOf({ up: 9 })));
  expect(up.bottom).toBeGreaterThan(400);
  expect(up.top).toBeLessThan(400);
  const down = edgesOf(turnedPose(turnOf({ down: 9 })));
  expect([down.top, down.bottom].map(Math.round)).toEqual([up.bottom, up.top].map(Math.round));
});

it("stays where it is with its middle, and at rest with all of it", () => {
  for (const sides of [{ right: 20 }, { left: 7, up: 3 }, { down: 12 }]) {
    const middle = seen(turnedPose(turnOf(sides)), [0, 0]);
    expect(middle.map((one) => one + 0)).toEqual([0, 0]);
  }
  expect(turnedPose(turnOf({})).map((one) => one + 0)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
});

it("turns each row of a list, and never the list as well", () => {
  const { cells } = listOf(dress(Page, { ...LOOK, boxes: { Row: { turned: { left: 5 } } } }));
  const list = cells.find(({ box }) => box.name === "Row");
  expect(list?.look.turned).toBeUndefined();
  expect(list?.rows?.cells[0]?.look.turned).toEqual({ left: 5 });
});

it("goes from the angle in one look to that in another, step by step", () => {
  const atPart = (before: Cells | undefined, list: Cells, part: number): readonly number[] =>
    turnedBetween(before, list, part).get(at) ?? [];
  expect(atPart(undefined, turned, 1)).toEqual([9, 0]);
  expect(atPart(flat, turned, 0.25)).toEqual([2.25, 0]);
  expect(atPart(turned, flat, 0.25)).toEqual([6.75, 0]);
  expect(atPart(turned, turned, 0.5)).toEqual([9, 0]);
  // Where nothing stands turned in either of them, there is nothing to do.
  expect(turnedBetween(flat, flat, 0.5).size).toBe(0);
  expect(turnedBetween(undefined, flat, 1)).toBe(turnedBetween(flat, flat, 0.5));
});

it("goes on from the angle that one sees when a wave comes before the last look has arrived", () => {
  const [plain, other] = [{}, { round: 9 }].map((Left) =>
    listOf(dress(Page, { ...LOOK, boxes: { Left } })),
  ) as [Cells, Cells];
  /** Right after somebody has pressed. */
  const startsAt = (before: Cells, list: Cells, isWave: boolean): number =>
    turnedBetween(before, list, 0, isWave).get(at)?.[0] ?? 0;
  turnedBetween(turned, plain, 1 / 3);
  expect(startsAt(plain, other, true)).toBeCloseTo(6);
  // Today's glide begins as if that look had arrived.
  expect(startsAt(plain, other, false)).toBe(0);
  // Once it has, nothing of the one before it is left.
  turnedBetween(undefined, plain, 1);
  expect(startsAt(plain, other, true)).toBe(0);
});

it("carries its words from four degrees on, whichever way it looks", () => {
  expect(carriesWords(turnOf({ right: 3, up: 3 }))).toBe(false);
  expect(
    [{ left: 4 }, { right: 4 }, { up: 4 }, { down: 4 }].map((one) => carriesWords(turnOf(one))),
  ).toEqual(Array.from({ length: 4 }, () => true));
});

it("says in the style sheet where it doesn't stand turned: on a narrow screen, on paper, and for whoever wants less motion", () => {
  const [cell, other] = [turned.cells[at], flat.cells[at]];
  const rule = cell ? turnedRule(".b7", cell) : "";
  expect(rule).toMatch(
    /^@media screen and \(min-width:600px\) and \(prefers-reduced-motion:no-preference\)\{\.qd:not\(\.flat\) \.b7\{transform:matrix3d\([^)]*\)\}\}$/,
  );
  // The same numbers as in the picture, with one row and one column more.
  const [a = 0, , , , e = 0, , g = 0] = turnedPose(turnOf({ right: 9 }));
  const numbers = /matrix3d\(([^)]*)\)/.exec(rule)?.[1]?.split(",").map(Number) ?? [];
  expect([numbers[0], numbers[5], numbers[3], numbers[15]]).toEqual([a, e, g, 1]);
  expect(other && turnedRule(".b7", other)).toBe("");
});
