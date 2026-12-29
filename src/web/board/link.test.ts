import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KNOWS } from "#board/stored";
import { LOAD_AGAIN } from "#board/sync";
import type { Start, Wire } from "#board/wire";
import { surfaceWith } from "#web/board/fixture";
import { Link } from "#web/board/link";
import type { Panel } from "#web/board/panel";
import { Surface } from "#web/board/surface";

type Line = Parameters<Parameters<NonNullable<Wire["line"]>>[0]>[0];
type Heard = Parameters<Wire["follow"]>[0];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const BOARD: Start = { n: 0, text: "Home: screen, 390 x 844\n", beside: { places: {}, notes: [] } };
/** A board on a line where the test says what comes, and all that somebody can read there. */
function begin() {
  let hearLine: (line: Line) => void = () => undefined;
  let hear: Heard = () => undefined;
  const wire: Wire = {
    page: "ada",
    follow: (heard) => {
      hear = heard;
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
  const [kept, said]: [string[], string[]] = [[], []];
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
  return {
    ...{ kept, said, link, surface, backs: () => backs },
    line: (isUp: boolean, canDraw = true) => hearLine({ isUp, canDraw }),
    hear: (item: Parameters<Heard>[0]) => {
      hear(item);
      link?.check();
    },
  };
}

it("waits until the board has arrived before saying there is no connection", () => {
  const { kept, said, link, surface, backs, line, hear } = begin();
  expect(surface.strokes.hasCome).toBe(false);

  // While the board is still opening over a slow line (> 1.5 s), it says nothing.
  line(false);
  vi.advanceTimersByTime(2500);
  expect(kept).toEqual([]);

  // The board arrives after 2.5 s with the line up: still no stale "No connection" flash.
  line(true);
  hear(BOARD);
  expect(surface.strokes.hasCome).toBe(true);
  expect(kept).toEqual([]);

  // Once the board is there, a real disconnect shows after 1.5 s and clears when back.
  line(false);
  vi.advanceTimersByTime(1499);
  expect(kept).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(kept).toEqual(["No connection. What you draw is kept here."]);
  line(true);
  expect(kept.at(-1)).toBe("");
  expect(backs()).toBe(1);
  expect(said).toEqual([]);
  link.close();
});

it("says for good that the page is too old for the board, and then one only looks", () => {
  const { kept, said, link, surface, line, hear } = begin();
  line(true);
  hear({ ...BOARD, words: KNOWS + 1 });
  expect(kept).toEqual([LOAD_AGAIN]);
  expect(surface.mayDraw).toBe(false);
  // Nobody can draw here again because the app or the line says something else.
  line(false);
  vi.advanceTimersByTime(2500);
  line(true, false);
  line(true);
  expect(surface.mayDraw).toBe(false);
  expect(kept).toEqual([LOAD_AGAIN]);
  expect(said).toEqual([]);
  link.close();
});

it("goes on by itself when a server comes that can read the board", () => {
  const { kept, said, link, surface, backs, line, hear } = begin();
  line(true);
  // The very first thing that this page hears can be that.
  hear({ isNewer: true });
  expect(kept).toEqual([LOAD_AGAIN]);
  expect(surface.mayDraw).toBe(false);
  hear(BOARD);
  expect(kept).toEqual([LOAD_AGAIN, ""]);
  expect([surface.mayDraw, backs()]).toEqual([true, 1]);

  // It can also happen when the line has just broken, and that isn't what somebody has to read then.
  line(false);
  hear({ isNewer: true });
  vi.advanceTimersByTime(2500);
  expect(kept.slice(2)).toEqual([LOAD_AGAIN]);
  line(true);
  hear(BOARD);
  expect(kept.slice(2)).toEqual([LOAD_AGAIN, ""]);
  expect([surface.mayDraw, backs()]).toEqual([true, 2]);
  expect(said).toEqual(Array.from({ length: 2 }, () => "You can draw on this board now."));
  link.close();
});
