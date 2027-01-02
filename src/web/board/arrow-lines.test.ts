// How much of an arrow is drawn, and where its head stands.
import { expect, it } from "vitest";
import { type Point, type Rect, spanOf } from "#board/rect";
import type { Path } from "#board/route";
import { drawArrow } from "#web/board/arrow-lines";
import type { Over } from "#web/board/over";

/** 300 to the right, 200 down, and 100 to the right again. */
const PATH: Path = [
  ...([
    [0, 0],
    [300, 0],
  ] as const),
  ...([
    [300, 200],
    [400, 200],
  ] as const),
];
/** What is drawn of it in a window where the board lies as it is: all of the line, and where the head points. */
function drawn(look: Parameters<typeof drawArrow>[2]): {
  readonly line: Rect;
  readonly tip: Point;
} {
  const lines: Rect[] = [];
  let tip: Point = [Number.NaN, Number.NaN];
  const over = {
    ...{ view: { x: 500, y: 500, zoom: 1 }, pane: { wide: 1000, high: 1000 } },
    tint: { hand: 0x000000ff },
    part: (seen: Rect, { x, y, wide, high }: Rect, { isCrossed }: { isCrossed?: boolean }) => {
      if (isCrossed) {
        tip = [x + wide / 2, y + high / 2];
      } else {
        lines.push(seen);
      }
    },
  };
  drawArrow(over as unknown as Over, PATH, look);
  return { line: spanOf(lines), tip };
}
const near = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

it("goes all the way, and its head stands at the end", () => {
  const { line, tip } = drawn({});
  expect(near(tip)).toEqual([400, 200]);
  // It's 2 thick, so it goes 1 beyond its middle at both sides.
  expect([Math.round(line.wide), Math.round(line.high)]).toEqual([400, 202]);
});
it("is drawn up to a part of its way, and its head goes along", () => {
  const at = (share: number): Point => near(drawn({ drawn: share }).tip);
  // All of it is 600 long.
  expect([at(0.25), at(0.5), at(2 / 3), at(1)]).toEqual([
    ...[
      [150, 0],
      [300, 0],
      [300, 100],
      [400, 200],
    ],
  ]);
  expect(Math.round(drawn({ drawn: 0.25 }).line.wide)).toBe(151);
  expect(drawn({ drawn: 0 }).tip).toEqual([Number.NaN, Number.NaN]);
});
it("begins and ends where there is a ring around its boxes", () => {
  const { line, tip } = drawn({ apart: [10, 6] });
  expect(near(tip)).toEqual([394, 200]);
  expect(Math.round(line.x)).toBe(10);
  expect(near(drawn({ apart: [10, 6], drawn: 0.5 }).tip)).toEqual([300, 2]);
});
