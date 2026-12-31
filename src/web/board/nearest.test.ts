// The nearest point of a box that somebody looks at from the side. That's no rectangle any more, but it still has no dents.
import { expect, it } from "vitest";
import { cornersOf } from "#board/keep";
import type { Point } from "#board/rect";
import { Dice } from "#board/robot";
import { cameraFor, turned, type Turn, within } from "#board/turn";
import { nearestIn, nearestOn } from "#web/board/nearest";

const PANE = { wide: 1000, high: 700 };
const farFrom = ([x, y]: Point, [toX, toY]: Point): number => Math.hypot(x - toX, y - toY);

it("is the end of a line, or the point right beside one", () => {
  expect(nearestOn([0, 0], [10, 0], [4, 7])).toEqual([4, 0]);
  expect(nearestOn([0, 0], [10, 0], [-3, 7])).toEqual([0, 0]);
  expect(nearestOn([0, 0], [10, 0], [30, 7])).toEqual([10, 0]);
  expect(nearestOn([5, 5], [5, 5], [30, 7])).toEqual([5, 5]);
});

it("finds no point of a box that is nearer, from wherever one looks", () => {
  const dice = new Dice(5);
  for (let k = 0; k < 300; k++) {
    const turn: Turn = within([dice.from(-56, 56), dice.from(-56, 56)]);
    const [camera, box] = [
      cameraFor(turn, PANE),
      {
        x: dice.from(0, 800),
        y: dice.from(0, 500),
        wide: dice.from(1, 200),
        high: dice.from(1, 200),
      },
    ];
    const corners = cornersOf(box).map((at) => turned(camera, PANE, at));
    const at: Point = [dice.from(0, 1000), dice.from(0, 700)];
    const found = nearestIn(corners, at);
    let nearest = Number.POSITIVE_INFINITY;
    // Points all over the box, as one sees them from there.
    for (let across = 0; across <= 20; across++) {
      for (let down = 0; down <= 20; down++) {
        const flat: Point = [box.x + (box.wide * across) / 20, box.y + (box.high * down) / 20];
        nearest = Math.min(nearest, farFrom(turned(camera, PANE, flat), at));
      }
    }
    expect(farFrom(found, at)).toBeLessThanOrEqual(nearest + 1e-6);
    // And it's one of the box: no further away than the nearest of those by half a step between two of them.
    const step = Math.max(...corners.map((one) => farFrom(one, corners[0] ?? one))) / 20;
    expect(farFrom(found, at)).toBeGreaterThan(nearest - step);
  }
});
