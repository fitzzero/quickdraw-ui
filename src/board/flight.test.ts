import { expect, it } from "vitest";
import { type Flight, flightOf } from "#board/flight";
import type { Pane, View } from "#board/view";

const PANE: Pane = { wide: 1400, high: 900, top: 46, bottom: 70, side: 24 };
const HERE: View = { x: 0, y: 0, zoom: 0.8 };
const stepsOf = ({ at, long }: Flight, count = 60): readonly View[] =>
  Array.from({ length: count + 1 }, (_, k) => at((long * k) / count));
/** How far something in the middle of the window goes from one picture to the next, in its pixels. */
const jumpsOf = (views: readonly View[]): readonly number[] =>
  views.slice(1).map((view, k) => {
    const before = views[k] as View;
    return Math.hypot(view.x - before.x, view.y - before.y) * view.zoom;
  });

it("begins here, ends exactly there, and goes away from the board in between", () => {
  for (const to of [
    { x: 1400, y: 0, zoom: 0.8 },
    { x: 12_000, y: 9000, zoom: 0.3 },
    { x: -300, y: 40, zoom: 2 },
    { x: 0, y: 0, zoom: 0.1 },
  ]) {
    const flight = flightOf(HERE, to, PANE);
    const [first, last] = [flight.at(0), flight.at(flight.long)];
    for (const key of ["x", "y", "zoom"] as const) {
      expect(first[key]).toBeCloseTo(HERE[key], 6);
      expect(flight.at(flight.long - 0.001)[key]).toBeCloseTo(to[key], 2);
    }
    expect(last).toBe(to);
    expect(flight.at(flight.long + 50)).toBe(to);
  }
  const zooms = (far: number): number =>
    Math.min(...stepsOf(flightOf(HERE, { ...HERE, x: far }, PANE)).map(({ zoom }) => zoom));
  // To the next page it hardly does so, and further away it does more.
  expect(zooms(600)).toBeGreaterThan(0.7);
  expect(zooms(20_000)).toBeLessThan(0.2);
});

it("takes longer for a long way, but never long", () => {
  const long = (x: number): number => flightOf(HERE, { ...HERE, x }, PANE).long;
  expect(long(480)).toBeGreaterThan(400);
  expect(long(480)).toBeLessThan(600);
  expect(long(3000)).toBeGreaterThan(long(480));
  expect(long(1_000_000)).toBeLessThanOrEqual(1600);
});

it("begins and ends softly, and never goes back on its way", () => {
  const views = stepsOf(flightOf(HERE, { x: 5000, y: 3000, zoom: 0.6 }, PANE));
  const jumps = jumpsOf(views);
  const most = Math.max(...jumps);
  expect(jumps[0]).toBeLessThan(most / 8);
  expect(jumps.at(-1)).toBeLessThan(most / 8);
  for (const [k, view] of views.slice(1).entries()) {
    expect(view.x).toBeGreaterThanOrEqual(views[k]?.x ?? 0);
  }
});

it("goes on to something new without stopping, and as fast as it was", () => {
  const first = flightOf(HERE, { ...HERE, x: 4000 }, PANE);
  for (const part of [0.2, 0.5, 0.8]) {
    const time = first.long * part;
    const speed = first.speedAt(time);
    const next = flightOf(first.at(time), { ...HERE, x: 9000 }, PANE, speed);
    expect(next.speedAt(0)).toBeCloseTo(speed, 6);
    const views = stepsOf(next);
    // A third of a second later it's still on its way, and it never goes back.
    expect(next.speedAt(330)).toBeGreaterThan(speed / 4);
    for (const [k, view] of views.slice(1).entries()) {
      expect(view.x).toBeGreaterThanOrEqual(views[k]?.x ?? 0);
    }
  }
});

it("stays where it is when there is nowhere to go", () => {
  const { at, long } = flightOf(HERE, { ...HERE }, PANE, 0.01);
  expect(at(long / 2)).toEqual(HERE);
});
