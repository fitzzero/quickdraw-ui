// What a hand does with a chart: with the mouse, with the keys and with fingers, one gets to the same places.
import { beforeEach, expect, it } from "vitest";
import type { ChartView } from "#chart/given";
import { closer, Hands, type Reach } from "#chart/hands";
import type { Window } from "#chart/series";
import type { Point } from "#engine/shape";

const [HOUR, DAY] = [3600, 86_400];
const ALL: Window = [0, DAY];
let [view, opened, wentBack, canOpen]: [ChartView, unknown[], number, boolean] = [{}, [], 0, true];
const windowNow = (): Window => view.window ?? [DAY - (view.last ?? DAY), DAY];
const reach: Reach = {
  ...{ view: () => view, all: () => ALL, window: windowNow, step: () => 300 },
  ...{ lanes: () => ["a", "b", "c"], isFront: () => view.isFront === true },
  // The page is as wide as the time that one sees, from 0 to 1000.
  partAt: ([x]) => x / 1000,
  laneAt: ([, y]) => (y < 100 ? "c" : y < 200 ? "b" : y < 300 ? "a" : undefined),
  change: (next) => {
    view = next;
  },
  open: (id) => canOpen && opened.push(id) > 0,
  back: () => ++wentBack > 0,
};
/** What stands there once the page has a picture of that. */
const momentAt = (x: number): number =>
  windowNow()[0] + (x / 1000) * (windowNow()[1] - windowNow()[0]);
let hands = new Hands(reach);
beforeEach(() => {
  [view, opened, wentBack, canOpen, hands] = [{}, [], 0, true, new Hands(reach)];
});
const key = (name: string, more: { isShift?: boolean; isAlt?: boolean } = {}): boolean =>
  hands.hear({ does: "key", key: name, isShift: false, isAlt: false, ...more });
const finger = (
  does: "down" | "move" | "up" | "gone",
  at: Point,
  id = 1,
  isMouse = false,
): boolean => hands.hear({ does, at, id, isMouse });
const mouse = (does: "down" | "move" | "up", at: Point): boolean => finger(does, at, 1, true);
const hours = (): readonly number[] => windowNow().map((at) => Math.round((at / HOUR) * 100) / 100);

it("goes from moment to moment with the arrows, and with Shift by an hour", () => {
  key("ArrowLeft");
  // Nobody has read anything yet. So it begins at the end.
  expect(view.at).toBe(DAY);
  key("ArrowLeft");
  expect(view.at).toBe(DAY - 300);
  key("ArrowLeft", { isShift: true });
  expect(view.at).toBe(DAY - 300 - HOUR);
  key("ArrowRight", { isShift: true });
  key("ArrowRight");
  key("ArrowRight");
  expect(view.at).toBe(DAY);
  view = { at: 1000 };
  key("ArrowRight");
  expect(view.at).toBe(1200);
});

it("looks closer around the plane, and takes along what one sees", () => {
  view = { at: 6 * HOUR };
  key("+");
  expect(hours()).toEqual([1.2, 20.4]);
  for (let n = 0; n < 40; n++) {
    key("=");
  }
  // At least twelve values one always sees.
  const [from, to] = windowNow();
  expect(to - from).toBeCloseTo(12 * 300, 6);
  expect(from).toBeLessThan(6 * HOUR);
  expect(to).toBeGreaterThan(6 * HOUR);
  key("ArrowRight", { isShift: true });
  expect(windowNow()[1]).toBeCloseTo(view.at ?? 0, 6);
  for (let n = 0; n < 40; n++) {
    key("-");
  }
  // The whole of it needs no numbers. So it goes on when more comes in.
  expect(view.window).toBeUndefined();
});

it("goes along the time with Alt, and never beyond its ends", () => {
  view = { window: [8 * HOUR, 16 * HOUR], at: 9 * HOUR };
  key("ArrowRight", { isAlt: true });
  expect(hours()).toEqual([9, 17]);
  for (let n = 0; n < 20; n++) {
    key("ArrowRight", { isAlt: true });
  }
  expect(hours()).toEqual([16, 24]);
  expect(view.at).toBe(9 * HOUR);
});

it("chooses the next lane with the arrows, goes in with Enter, and out with Escape", () => {
  expect(key("Enter")).toBe(false);
  key("ArrowUp");
  expect(view.chosen).toBe("a");
  key("ArrowUp");
  key("ArrowUp");
  key("ArrowUp");
  expect(view.chosen).toBe("c");
  key("ArrowDown");
  expect(view.chosen).toBe("b");
  expect(key("Enter")).toBe(true);
  expect(opened).toEqual(["b"]);
  expect(key("Escape")).toBe(true);
  expect([view.chosen, wentBack]).toEqual([undefined, 0]);
  key("Escape");
  expect(wentBack).toBe(1);
  key("ArrowDown");
  expect(view.chosen).toBe("c");
});

it("turns to the front with F, and leaves alone all keys that aren't its own", () => {
  key("f");
  expect(view.isFront).toBe(true);
  key("F");
  expect(view.isFront).toBe(false);
  expect(["Tab", "a", " ", "PageDown"].map((name) => key(name))).toEqual([
    false,
    false,
    false,
    false,
  ]);
});

it("chooses a lane with a press, and goes into it with the next one", () => {
  const press = (at: Point): void => {
    mouse("down", at);
    mouse("up", at);
  };
  press([500, 250]);
  expect(view.chosen).toBe("a");
  press([500, 250]);
  expect(opened).toEqual(["a"]);
  press([500, 150]);
  expect(view.chosen).toBe("b");
  // Where one can't go in, the second press lets go of it, and so does one beside all lanes.
  canOpen = false;
  press([500, 150]);
  expect(view.chosen).toBeUndefined();
  press([500, 150]);
  press([500, 390]);
  expect(view.chosen).toBeUndefined();
});

it("pulls the time along with the mouse, and whatever was below it stays there", () => {
  view = { window: [8 * HOUR, 16 * HOUR] };
  mouse("down", [500, 150]);
  mouse("move", [502, 150]);
  // A hand trembles a bit. That's still a press.
  expect(hours()).toEqual([8, 16]);
  for (const x of [510, 560, 625]) {
    mouse("move", [x, 150]);
    expect(momentAt(x)).toBeCloseTo(12 * HOUR, 6);
  }
  expect([hours(), hands.isBusy]).toEqual([[7, 15], true]);
  mouse("up", [625, 150]);
  expect([view.chosen, hands.isBusy]).toEqual([undefined, false]);
});

it("reads with one finger, and looks closer with two", () => {
  finger("down", [500, 150]);
  finger("move", [600, 150]);
  // One finger only points. The time stays where it is.
  expect([hours(), hands.isBusy]).toEqual([[0, 24], false]);
  finger("down", [400, 150], 2);
  expect(hands.isBusy).toBe(true);
  finger("move", [300, 150], 2);
  finger("move", [700, 150]);
  // They're twice as far apart, and what was between them still is.
  expect(windowNow()[1] - windowNow()[0]).toBeCloseTo(12 * HOUR, 3);
  expect(momentAt(500)).toBeCloseTo(12 * HOUR, 3);
  // Both go to the right, and the time goes along.
  finger("move", [800, 150]);
  finger("move", [400, 150], 2);
  expect(momentAt(600)).toBeCloseTo(12 * HOUR, 3);
  finger("up", [400, 150], 2);
  finger("up", [800, 150]);
  expect(view.chosen).toBeUndefined();
  // And a short touch is a press.
  finger("down", [500, 150], 3);
  finger("move", [506, 153], 3);
  finger("up", [506, 153], 3);
  expect(view.chosen).toBe("b");
});

it("lets go when a page takes the finger away to scroll", () => {
  finger("down", [500, 150]);
  finger("gone", [500, 170]);
  expect([view.chosen, hands.isBusy]).toEqual([undefined, false]);
});

it("looks closer at what is below the wheel", () => {
  hands.hear({ does: "wheel", at: [250, 100], by: -400 });
  expect(momentAt(250)).toBeCloseTo(6 * HOUR, 6);
  const [from, to] = windowNow();
  expect(to - from).toBeLessThan(16 * HOUR);
  hands.hear({ does: "wheel", at: [250, 100], by: 4000 });
  expect(view.window).toBeUndefined();
});

it("stays inside of the time that there is, wherever one looks closer", () => {
  const fixed = (from: number, to: number) => ({ window: [from, to], last: undefined });
  const newest = (last: number) => ({ window: undefined, last });
  expect(closer([0, 100], [0, 100], 0, 0.5, 1)).toEqual(fixed(0, 50));
  expect(closer([20, 40], [0, 100], 20, 2, 1)).toEqual(fixed(20, 60));
  // Whoever has the end in sight wants to see what comes there. The whole of it needs no numbers for that.
  expect(closer([0, 100], [0, 100], 100, 0.5, 1)).toEqual(newest(50));
  expect(closer([60, 100], [0, 100], 60, 2, 1)).toEqual(newest(80));
  expect(closer([50, 100], [0, 100], 100, 2, 1)).toEqual({ window: undefined, last: undefined });
});

it("goes along with the end while that is in sight, and stays where somebody has pulled it to", () => {
  for (let n = 0; n < 5; n++) {
    key("+");
  }
  // Nobody has read anything yet. So it looks closer at the newest value.
  expect(view.window).toBeUndefined();
  expect(view.last).toBeCloseTo(DAY * 0.8 ** 5, 6);
  mouse("down", [500, 150]);
  mouse("move", [600, 150]);
  mouse("up", [600, 150]);
  expect(view.last).toBeUndefined();
  expect(view.window?.[1]).toBeCloseTo(DAY - (DAY * 0.8 ** 5) / 10, 6);
  mouse("down", [500, 150]);
  mouse("move", [300, 150]);
  mouse("up", [300, 150]);
  expect([view.window, Math.round(view.last ?? 0)]).toEqual([
    undefined,
    Math.round(DAY * 0.8 ** 5),
  ]);
  for (let n = 0; n < 6; n++) {
    key("-");
  }
  expect([view.window, view.last]).toEqual([undefined, undefined]);
});
