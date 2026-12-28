// The view on its way to somewhere: in a glide or in a flight, from the front and from the side.
import { describe, expect, it } from "vitest";
import { flightOf } from "#board/flight";
import { FRONT, TURNS } from "#board/turn";
import { lookAt, type View } from "#board/view";
import { surfaceWith } from "#web/board/fixture";
import { look } from "#web/board/look";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

const TEXT = Array.from(
  { length: 12 },
  (_, k) => `P${k}: screen, 390 x 844\n  Card: 200 high\n    Save: button`,
).join("\n");
const PLACES = Object.fromEntries(
  Array.from({ length: 12 }, (_, k) => [`P${k}`, [k * 900, 0] as const]),
);
const board = (): Surface => surfaceWith(TEXT, PLACES);
const viewOf = (surface: Surface, name: string): View => {
  const sheet = surface.sheetNamed(name);
  return lookAt(surface.pane, sheet ? rectOn(sheet) : { x: 0, y: 0, wide: 1, high: 1 });
};
/** Pictures until everything rests, and the view in each of them. */
function rest(surface: Surface, most = 400): readonly View[] {
  const seen: View[] = [];
  for (let k = 0; k < most; k++) {
    const isMoving = [surface.move(16), surface.angle.step(16)].includes(true);
    seen.push(surface.view);
    if (!isMoving) {
      return seen;
    }
  }
  throw new Error("it never rests");
}
/** Flies there, and goes on as fast as it was when it's on its way already. */
function fly(
  surface: Surface,
  view: View,
  before?: { readonly speed: number },
): ReturnType<typeof flightOf> {
  const to = surface.angle.viewFor(view);
  const flight = flightOf(surface.view, to, surface.pane, before?.speed);
  surface.goTo(to, flight);
  return flight;
}
const speeds = (views: readonly View[]): readonly number[] =>
  views.slice(1).map((view, k) => {
    const before = views[k] as View;
    return Math.hypot(view.x - before.x, view.y - before.y) * view.zoom;
  });

describe("from the front", () => {
  it("flies to a step, goes a bit away on its way, and ends exactly there", () => {
    const surface = board();
    surface.view = viewOf(surface, "P0");
    const goal = viewOf(surface, "P9");
    fly(surface, goal);
    const seen = rest(surface);
    expect(surface.view).toBe(goal);
    expect(surface.goal).toBeUndefined();
    expect(seen.length).toBeGreaterThan(50);
    expect(seen.length).toBeLessThan(105);
    expect(Math.min(...seen.map(({ zoom }) => zoom))).toBeLessThan(goal.zoom / 2);
  });
  it("goes on at the same speed when somebody presses again meanwhile", () => {
    const surface = board();
    surface.view = viewOf(surface, "P0");
    let [flight, since] = [fly(surface, viewOf(surface, "P1")), 0];
    const seen = [surface.view];
    for (let k = 0; k < 60; k++) {
      if (k === 12 || k === 20) {
        const speed = flight.speedAt((k - since) * 16);
        [flight, since] = [fly(surface, viewOf(surface, k === 12 ? "P2" : "P3"), { speed }), k];
      }
      surface.move(16);
      seen.push(surface.view);
    }
    const all = speeds(seen);
    const jumps = all.slice(1).map((one, k) => Math.abs(one - (all[k] ?? 0)));
    expect(Math.max(...jumps)).toBeLessThan(Math.max(...all) / 4);
  });
  it("stops where a hand takes the board, and glides as before without a flight", () => {
    const surface = board();
    surface.view = viewOf(surface, "P0");
    fly(surface, viewOf(surface, "P5"));
    surface.move(16);
    surface.move(160);
    const { view } = surface;
    surface.goal = undefined;
    expect(surface.move(16)).toBe(false);
    expect(surface.view).toBe(view);
    surface.goTo(viewOf(surface, "P5"));
    const seen = rest(surface);
    expect(seen.every(({ zoom }) => zoom > 0.5)).toBe(true);
  });
  it("is there at once for whoever wants no motion", () => {
    const surface = board();
    surface.view = viewOf(surface, "P0");
    const goal = viewOf(surface, "P9");
    fly(surface, goal);
    expect(surface.move(Number.POSITIVE_INFINITY)).toBe(false);
    expect(surface.view).toBe(goal);
  });
});

describe("from the side", () => {
  it("flies to the view that shows the same from there, and the way back to the front is that of the step", () => {
    for (const turn of TURNS.slice(1)) {
      const surface = board();
      surface.view = viewOf(surface, "P0");
      surface.turnTo(turn);
      rest(surface);
      expect(surface.camera).toBeDefined();
      const front = viewOf(surface, "P9");
      fly(surface, front);
      const { goal } = surface;
      const seen = rest(surface);
      expect(seen.length).toBeGreaterThan(50);
      expect(surface.view).toBe(goal);
      expect(surface.angle.isStill).toBe(true);
      expect(surface.angle.at).toEqual(turn);
      // One sees the whole page from there.
      const { x, y, wide, high } = rectOn(surface.sheetNamed("P9") as never);
      for (const at of [
        [x, y],
        [x + wide, y],
        [x, y + high],
        [x + wide, y + high],
      ] as const) {
        const [left, top] = surface.seen(at);
        expect(left > 0 && left < surface.pane.wide && top > 0 && top < surface.pane.high).toBe(
          true,
        );
      }
      surface.turnTo(FRONT);
      rest(surface);
      expect(surface.view).toEqual(front);
    }
  });
  it("turns in the middle of a flight, and still ends at the step", () => {
    const surface = board();
    surface.view = viewOf(surface, "P0");
    const front = viewOf(surface, "P9");
    fly(surface, front);
    for (let k = 0; k < 20; k++) {
      surface.move(16);
      surface.angle.step(16);
    }
    surface.turnTo(TURNS[1] ?? FRONT);
    rest(surface);
    expect(surface.angle.at).toEqual(TURNS[1]);
    const { x, y, wide, high } = rectOn(surface.sheetNamed("P9") as never);
    for (const at of [
      [x, y],
      [x + wide, y],
      [x, y + high],
      [x + wide, y + high],
    ] as const) {
      const [left, top] = surface.seen(at);
      expect(left > 0 && left < surface.pane.wide && top > 0 && top < surface.pane.high).toBe(true);
    }
    surface.turnTo(FRONT);
    rest(surface);
    expect(surface.view).toEqual(front);
  });
});
it("still finds the whole board", () => {
  const surface = board();
  look(surface, "all");
  const { goal } = surface;
  rest(surface);
  expect(surface.view).toBe(goal);
});
