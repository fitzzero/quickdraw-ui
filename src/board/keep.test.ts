import { expect, it } from "vitest";
import { clipped, cornersOf, keepIn, type Level, outerOf } from "#board/keep";
import { end, type Point, type Rect, spanOf } from "#board/rect";
import { Dice } from "#board/robot";
import { type Camera, cameraFor, FRONT, type Turn, turned, TURNS, within } from "#board/turn";
import { clearIn, onBoard, onPane, type Pane, type View } from "#board/view";

const DESK: Pane = { wide: 1910, high: 956, top: 46, bottom: 78, side: 24 };
const PHONE: Pane = { wide: 390, high: 844, top: 38, bottom: 72, side: 10 };
const anyTurn = (dice: Dice): Turn => within([dice.from(-60, 60), dice.from(-60, 60)]);

/**
 * A few pages somewhere in the window, with layers and names, and the part of the window that they take up. A page can begin
 * at any of these heights.
 */
function anything(
  dice: Dice,
  view: View,
  pane: Pane,
  floors: readonly number[] = [0],
): { levels: readonly Level[]; room: Rect } {
  const clear = clearIn(pane);
  const levels: Level[] = [];
  for (let page = 0; page < 1 + dice.below(4); page++) {
    const [ax, ay, bx, by] = [
      ...[dice.from(clear.x, end(clear, 0)), dice.from(clear.y + 24, end(clear, 1))],
      ...[dice.from(clear.x, end(clear, 0)), dice.from(clear.y + 24, end(clear, 1))],
    ] as const;
    const [one, two] = [onBoard(view, pane, [ax, ay]), onBoard(view, pane, [bx, by])];
    const [x, y] = [Math.min(one[0], two[0]), Math.min(one[1], two[1])];
    const rect = { x, y, wide: Math.abs(one[0] - two[0]), high: Math.abs(one[1] - two[1]) };
    const floor = dice.pick(floors);
    for (const height of [0, 8, 30, 52]) {
      levels.push({ height: floor + height, up: 0, points: cornersOf(rect) });
    }
    levels.push({ height: 0, up: 24, points: cornersOf(rect).slice(0, 2) });
  }
  return { levels, room: clear };
}
/** The part of the window that all of this takes up. */
const takesUp = (levels: readonly Level[], view: View, pane: Pane, camera: Camera): Rect =>
  spanOf(
    levels.flatMap(({ height, up, points }) =>
      points.map((point) => {
        const [left, top] = onPane(view, pane, point);
        const lifted = height * view.zoom * camera.rise;
        const [x, y] = turned(camera, pane, [left, top - up], lifted);
        return { x, y, wide: 0, high: 0 };
      }),
    ),
  );
const isIn = (one: Rect, room: Rect): boolean =>
  one.x > room.x - 0.1 &&
  one.y > room.y - 0.1 &&
  end(one, 0) < end(room, 0) + 0.1 &&
  end(one, 1) < end(room, 1) + 0.1;

it("has everything in the window from each side, and is never nearer than before", () => {
  const dice = new Dice(21);
  let [same, touching] = [0, 0];
  for (let k = 0; k < 2000; k++) {
    const pane = k % 3 === 0 ? PHONE : DESK;
    const view = { x: dice.from(-900, 900), y: dice.from(-900, 900), zoom: dice.from(0.1, 2) };
    // Some float so high that they are behind the eye at first, and some lie far below the board.
    const { levels, room } = anything(dice, view, pane, k % 4 < 2 ? [0] : [0, 90, 900, -90, -2500]);
    const turn = k % 2 === 0 ? (TURNS[k % TURNS.length] as Turn) : anyTurn(dice);
    const camera = cameraFor(turn, pane);
    const found = keepIn([{ room, levels }], view, pane, camera);
    const seen = takesUp(levels, found, pane, camera);
    expect(isIn(seen, room), `from ${turn.join()} it's ${JSON.stringify(seen)}`).toBe(true);
    expect(found.zoom).toBeLessThanOrEqual(view.zoom);
    if (found.zoom === view.zoom) {
      same++;
    } else {
      // It only goes away until it fits.
      const spare = [room.wide - seen.wide, room.high - seen.high];
      expect(Math.min(...spare)).toBeLessThan(0.2);
      touching++;
    }
  }
  expect(Math.min(same, touching)).toBeGreaterThan(200);
});

it("changes nothing from the front, and only a little with each small turn", () => {
  const dice = new Dice(22);
  for (let k = 0; k < 60; k++) {
    const pane = k % 3 === 0 ? PHONE : DESK;
    const view = { x: dice.from(-900, 900), y: dice.from(-900, 900), zoom: dice.from(0.1, 2) };
    const { levels, room } = anything(dice, view, pane);
    const from = keepIn([{ room, levels }], view, pane, cameraFor(FRONT, pane));
    expect(Math.hypot(from.x - view.x, from.y - view.y) * view.zoom).toBeLessThan(0.02);
    expect(from.zoom).toBe(view.zoom);
    const [above, left] = anyTurn(dice);
    let before = from;
    for (let step = 1; step <= 100; step++) {
      const turn: Turn = [(above * step) / 100, (left * step) / 100];
      const next = keepIn([{ room, levels }], view, pane, cameraFor(turn, pane));
      const moved = Math.hypot(next.x - before.x, next.y - before.y) * view.zoom;
      expect(moved, `on the way to ${above}, ${left}`).toBeLessThan(pane.wide / 25);
      expect(Math.abs(next.zoom / before.zoom - 1)).toBeLessThan(0.03);
      before = next;
    }
  }
});

it("leaves the middle of the window where it is as long as everything has room", () => {
  const view = { x: 100, y: 50, zoom: 1 };
  const points = cornersOf({ x: 0, y: 0, wide: 200, high: 100 });
  for (const turn of TURNS) {
    const camera = cameraFor(turn, DESK);
    const held = { room: clearIn(DESK), levels: [{ height: 30, up: 0, points }] };
    const found = keepIn([held], view, DESK, camera);
    expect(found).toEqual(view);
  }
});

it("cuts off what isn't in sight, and keeps only the outer points", () => {
  const shape: readonly Point[] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ];
  const rect = { x: 50, y: 50, wide: 100, high: 20 };
  const cut = clipped(rect, shape);
  expect(new Set(cut.map(([x, y]) => `${x} ${y}`))).toEqual(
    new Set(["50 50", "100 50", "100 70", "50 70"]),
  );
  expect(clipped({ ...rect, x: 200 }, shape)).toEqual([]);
  expect(clipped({ x: 10, y: 10, wide: 5, high: 5 }, shape)).toHaveLength(4);
  const all = [...cut, ...shape, [40, 40], [60, 1]] as const;
  expect(outerOf(all)).toHaveLength(4);
});
