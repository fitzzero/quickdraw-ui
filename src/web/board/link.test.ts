import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Start, Wire } from "#board/wire";
import { surfaceWith } from "#web/board/fixture";
import { Link } from "#web/board/link";
import type { Panel } from "#web/board/panel";
import { Surface } from "#web/board/surface";

type Line = Parameters<Parameters<NonNullable<Wire["line"]>>[0]>[0];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("waits until the board has arrived before saying there is no connection", () => {
  let hearLine: ((line: Line) => void) | undefined;
  let hearStart: ((start: Start) => void) | undefined;
  const wire: Wire = {
    page: "ada",
    follow: (onItem) => {
      hearStart = onItem;
      return () => undefined;
    },
    send: async () => ({ n: 1, wrong: [] }),
    hand: () => undefined,
    hands: () => () => undefined,
    line: (onLine) => {
      hearLine = onLine;
      return () => undefined;
    },
  };
  const kept: string[] = [];
  const said: string[] = [];
  let link: Link | undefined;
  const surface = new Surface(wire, surfaceWith("").looks, {
    wake: () => undefined,
    refresh: () => link?.check(),
    follow: () => undefined,
    say: () => undefined,
  });
  const panel = {
    keep: (what = "") => kept.push(what),
    say: (what: string) => said.push(what),
  } as unknown as Panel;
  let backs = 0;
  link = new Link(wire, surface, panel, {
    onLevel: () => undefined,
    onBack: () => backs++,
  });
  surface.strokes.open();
  expect(surface.strokes.hasCome).toBe(false);

  // While the board is still opening over a slow line (> 1.5 s), it says nothing.
  hearLine?.({ isUp: false, canDraw: true });
  vi.advanceTimersByTime(2500);
  expect(kept).toEqual([]);

  // The board arrives after 2.5 s with the line up: still no stale "No connection" flash.
  hearLine?.({ isUp: true, canDraw: true });
  hearStart?.({ n: 0, text: "Home: screen, 390 x 844\n", beside: { places: {}, notes: [] } });
  link.check();
  expect(surface.strokes.hasCome).toBe(true);
  expect(kept).toEqual([]);

  // Once the board is there, a real disconnect shows after 1.5 s and clears when back.
  hearLine?.({ isUp: false, canDraw: true });
  vi.advanceTimersByTime(1499);
  expect(kept).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(kept).toEqual(["No connection. What you draw is kept here."]);
  hearLine?.({ isUp: true, canDraw: true });
  expect(kept.at(-1)).toBe("");
  expect(backs).toBe(1);
  expect(said).toEqual([]);
  link.close();
});
