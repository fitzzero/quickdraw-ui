import { expect, it } from "vitest";
import type { Point, Spot } from "#engine/shape";
import { cameraOf, type Eye, eyeFrom, seenAt, stanceOf } from "#scene/eye";
import { movedBy } from "#scene/within";

const EYE: Eye = { turn: 21, above: 17, far: 900, at: [10, 60, 80], middle: [410, 260], lens: 700 };
const SPOTS: readonly Spot[] = [
  [0, 0, 0],
  [120, 40, -90],
  [-300, 200, 150],
];

it("moves all that a camera sees by as much, near and far away", () => {
  const camera = cameraOf(EYE);
  for (const spot of SPOTS) {
    const [[x, y], [u, v]] = [
      seenAt(camera, spot),
      seenAt(movedBy(camera, { x: 290, y: 60 }), spot),
    ];
    expect([u - x, v - y]).toEqual([expect.closeTo(290, 6), expect.closeTo(60, 6)]);
  }
});

it("is the same eye when it looks from its own place", () => {
  expect(eyeFrom(EYE, stanceOf(EYE))).toEqual({ ...EYE, lens: expect.closeTo(700, 9) });
  // From another one, its middle is where that says, and as large.
  const middle: Point = [100, 90];
  const other = eyeFrom(EYE, { turn: -34, above: 37, middle, scale: 0.5 });
  const camera = cameraOf(other);
  expect(seenAt(camera, EYE.at)).toEqual([expect.closeTo(100, 6), expect.closeTo(90, 6)]);
  expect((other.lens ?? 0) / other.far).toBeCloseTo(0.5, 9);
});
