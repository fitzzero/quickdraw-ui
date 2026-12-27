import { expect, it } from "vitest";
import type { Rect } from "#board/rect";
import {
  firstView,
  freePlace,
  lookAt,
  onBoard,
  onPane,
  PAGE_GAP,
  pageFrom,
  type Pane,
  pinned,
  reveal,
  type View,
} from "#board/view";

const DESK: Pane = { wide: 1440, high: 900, top: 60, bottom: 84, side: 24 };
const PHONE: Pane = { wide: 390, high: 760, top: 40, bottom: 78, side: 12 };
const page = (x: number, y: number, wide = 390, high = 844): Rect => ({ x, y, wide, high });
/** Where a page is in the window. */
const seen = (view: View, pane: Pane, { x, y, wide, high }: Rect): readonly number[] => [
  ...onPane(view, pane, [x, y]),
  ...onPane(view, pane, [x + wide, y + high]),
];
const isInSight = (view: View, pane: Pane, rect: Rect): boolean => {
  const [left = 0, top = 0, right = 0, bottom = 0] = seen(view, pane, rect);
  return (
    left >= pane.side - 0.1 &&
    top >= pane.top - 0.1 &&
    right <= pane.wide - pane.side + 0.1 &&
    bottom <= pane.high - pane.bottom + 0.1
  );
};

it("keeps what is under the hand there while somebody zooms", () => {
  const view = { x: 100, y: -40, zoom: 0.8 };
  const at = [300, 200] as const;
  const point = onBoard(view, DESK, at);
  for (const zoom of [0.2, 1.7, 4]) {
    const [x, y] = onPane(pinned(DESK, zoom, point, at), DESK, point);
    expect([Math.round(x), Math.round(y)]).toEqual([...at]);
  }
  expect(pinned(DESK, 0.0001, point, at).zoom).toBe(0.02);
  expect(pinned(DESK, 90, point, at).zoom).toBe(6);
});

it("shows all of something, and nothing larger than it is", () => {
  for (const pane of [DESK, PHONE]) {
    for (const rect of [page(0, 0), page(-300, 900, 1280, 800), page(50, 50, 4000, 900)]) {
      const view = lookAt(pane, rect);
      expect(isInSight(view, pane, rect)).toBe(true);
      expect(view.zoom).toBeLessThanOrEqual(1);
    }
  }
  expect(lookAt(DESK, page(0, 0, 100, 60)).zoom).toBe(1);
  // Whoever is far away already doesn't come nearer.
  expect(lookAt(DESK, page(0, 0, 100, 60), 0.4).zoom).toBe(0.4);
});

it("begins so near that the page of a phone fits in", () => {
  for (const pane of [DESK, PHONE]) {
    const view = firstView(pane);
    expect(view.zoom * 844).toBeLessThan(pane.high - pane.top - pane.bottom);
    expect(view.zoom * 390).toBeGreaterThan(260);
  }
});

it("moves the view only as far as it has to", () => {
  const view = { x: 0, y: 0, zoom: 0.8 };
  // In sight already.
  expect(reveal(view, DESK, page(-200, -400))).toEqual(view);
  // A bit too far to the right.
  const near = page(600, -400);
  const moved = reveal(view, DESK, near);
  expect(moved.zoom).toBe(0.8);
  expect(moved.y).toBe(0);
  expect(isInSight(moved, DESK, near)).toBe(true);
  expect(seen(moved, DESK, near)[2]).toBeCloseTo(1440 - 24);
  // Too small to draw in, or larger than the window.
  expect(reveal({ ...view, zoom: 0.3 }, DESK, near)).toEqual(lookAt(DESK, near));
  expect(reveal({ ...view, zoom: 1.4 }, DESK, near)).toEqual(lookAt(DESK, near));
});

it.each([
  [1920, 1080],
  [1280, 640],
  [820, 1100],
  [390, 664],
])("stays where it is after the first page, in a window of %i x %i", (wide, high) => {
  const pane: Pane = { wide, high, top: 46, bottom: 78, side: 12 };
  const view = firstView(pane);
  // Drawn anywhere, also over the lower edge.
  for (const [x, y] of [
    [0.1, 0.1],
    [0.4, 0.5],
    [0.8, 0.9],
  ] as const) {
    const [left, top] = onBoard(view, pane, [wide * x, high * y]);
    const drawn = freePlace(page(left, top), [], view, pane);
    expect(isInSight(view, pane, drawn)).toBe(true);
    const after = reveal(view, pane, drawn);
    expect(after.zoom).toBe(view.zoom);
    expect(Math.hypot(after.x - view.x, after.y - view.y)).toBeLessThan(0.001);
  }
});

it("makes a real screen of what somebody draws", () => {
  expect(pageFrom([300, 500], [200, 240])).toEqual(page(200, 240));
  expect(pageFrom([0, 0], [400, 260])).toEqual(page(0, 0, 1280, 800));
});

it("finds the nearest free place for a page, and one in sight if there is any", () => {
  const view = { x: 400, y: 400, zoom: 0.8 };
  const taken = (rect: Rect): Rect & { gap: typeof PAGE_GAP } => ({ ...rect, gap: PAGE_GAP });
  expect(freePlace(page(100, 0), [], view, DESK)).toEqual(page(100, 0));
  // Half on another one: beside it, on the side where it was drawn.
  const one = taken(page(0, 0));
  expect(freePlace(page(200, 10), [one], view, DESK)).toEqual(page(430, 10));
  expect(freePlace(page(-200, 10), [one], view, DESK).x).toBe(-430);
  // Beside both it would be out of sight. That is better than on top of one.
  const more = [one, taken(page(430, 0)), taken(page(860, 0))];
  const free = freePlace(page(500, 30), more, view, DESK);
  for (const { x, wide, y, high } of more) {
    const isBeside = free.x >= x + wide + 40 || free.x + free.wide <= x - 40;
    expect(isBeside || free.y >= y + high + 64 || free.y + free.high <= y - 64).toBe(true);
  }
});

it("finds a free place among many pages, however far away that is", () => {
  const view = { x: 0, y: 0, zoom: 0.2 };
  const all = Array.from({ length: 48 }, (_, k) => ({
    ...page((k % 8) * 430, Math.floor(k / 8) * 908),
    gap: PAGE_GAP,
  }));
  // In the middle of all of them, the nearest one is beside them or below.
  const free = freePlace(page(1500, 2300), all, view, DESK);
  for (const one of all) {
    const isBeside = free.x >= one.x + 430 || free.x + 430 <= one.x;
    expect(isBeside || free.y >= one.y + 908 || free.y + 908 <= one.y).toBe(true);
  }
  expect(Math.hypot(free.x - 1500, free.y - 2300)).toBeLessThan(2400);
  // With a hole among them, it goes there.
  const hole = all.filter((_, k) => k !== 19);
  expect(freePlace(page(1500, 2300), hole, view, DESK)).toEqual(page(1290, 1816));
});
