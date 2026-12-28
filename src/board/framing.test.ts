// What the view shows of the things that a step is about, in windows of all sizes.
import { describe, expect, it } from "vitest";
import { frame, isEnough, isInSight, isReadable, type Thing } from "#board/framing";
import { common, type Rect } from "#board/rect";
import { clearIn, type Pane, rectOnPane, type View } from "#board/view";

/** Each with what its words take below: about two lines on a desk, and four in the narrowest one. */
const WINDOWS: Readonly<Record<string, Pane>> = {
  desk: { wide: 1280, high: 800, top: 46, bottom: 144, side: 24 },
  "large desk": { wide: 1920, high: 1080, top: 46, bottom: 144, side: 24 },
  "small desk": { wide: 900, high: 600, top: 46, bottom: 144, side: 24 },
  phone: { wide: 390, high: 844, top: 38, bottom: 152, side: 10 },
  "small phone": { wide: 360, high: 640, top: 38, bottom: 176, side: 10 },
  "narrow phone": { wide: 320, high: 568, top: 38, bottom: 200, side: 10 },
  "phone on its side": { wide: 844, high: 390, top: 46, bottom: 78, side: 24 },
};
const PAGE: Rect = { x: 1000, y: 200, wide: 390, high: 844 };
const DESK: Rect = { x: 0, y: 0, wide: 1280, high: 800 };
const on = (page: Rect, x: number, y: number, wide: number, high: number): Thing => ({
  rect: { x: page.x + x, y: page.y + y, wide, high },
  page,
});
const things: Readonly<Record<string, readonly Thing[]>> = {
  "a page": [{ rect: PAGE }],
  "a page of a desk": [{ rect: DESK }],
  "a button": [on(PAGE, 290, 780, 80, 40)],
  "a list": [on(PAGE, 0, 64, 390, 716)],
  "a line at the edge": [on(DESK, 1100, 760, 170, 30)],
  "two pages": [{ rect: PAGE }, { rect: DESK }],
  "boxes on two pages": [on(PAGE, 0, 0, 390, 64), on(DESK, 40, 40, 200, 60)],
};
const seen = (pane: Pane, view: View, all: readonly Thing[]): readonly Rect[] =>
  all.map(({ rect }) => rectOnPane(view, pane, rect));

describe.each(Object.entries(WINDOWS))("in the window of a %s", (_, pane) => {
  it.each(Object.entries(things))("all of %s is in sight", (_name, all) => {
    const view = frame(pane, all) as View;
    const { x, y, wide, high } = clearIn(pane);
    for (const one of seen(pane, view, all)) {
      expect(one.x).toBeGreaterThanOrEqual(x);
      expect(one.y).toBeGreaterThanOrEqual(y);
      expect(one.x + one.wide).toBeLessThanOrEqual(x + wide);
      expect(one.y + one.high).toBeLessThanOrEqual(y + high);
    }
    expect(isInSight(pane, view, all)).toBe(true);
  });
  it("a box is as large as it can be, and never larger than its page has room beside", () => {
    const [button] = things["a button"] as [Thing];
    const { zoom } = frame(pane, [button]) as View;
    expect(zoom).toBeGreaterThanOrEqual(0.7 * 0.3);
    expect(zoom).toBeLessThanOrEqual(1.4);
    // On a phone, one never comes nearer than it is there.
    if (pane.wide < 400) {
      expect(zoom).toBeLessThanOrEqual(1);
    }
  });
});

describe("around what a step is about", () => {
  const desk = WINDOWS["desk"] as Pane;
  it("one sees the page as a whole when it nearly fits", () => {
    // Nine tenths of the page, so it's cut off for nothing otherwise.
    const all = [on(PAGE, 0, 64, 390, 716)];
    const view = frame(desk, all) as View;
    expect(isInSight(desk, view, [{ rect: PAGE }])).toBe(true);
    // A small box in the middle of a page is worth more than all of that.
    const small = [on(DESK, 500, 380, 200, 60)];
    const near = frame(desk, small) as View;
    expect(isInSight(desk, near, [{ rect: DESK }])).toBe(false);
  });
  it("no empty board shows beside a page that is larger than the window", () => {
    const pane = WINDOWS["small desk"] as Pane;
    const all = [on(DESK, 1100, 700, 170, 80)];
    const { zoom, x, y } = frame(pane, all) as View;
    const { wide, high } = clearIn(pane);
    if (DESK.wide * zoom > wide) {
      const right = rectOnPane({ x, y, zoom }, pane, DESK);
      // There is a bit of room around the box, and no more than that.
      expect(right.x + right.wide).toBeGreaterThan(pane.wide - pane.side - high * 0.13);
    }
  });
  it("a page in the middle of the window stands in the middle", () => {
    const view = frame(desk, [{ rect: PAGE }]) as View;
    const [rect] = seen(desk, view, [{ rect: PAGE }]) as [Rect];
    expect(rect.x + rect.wide / 2).toBeCloseTo(desk.wide / 2);
  });
  it("there is nothing to see when there is nothing", () => {
    expect(frame(desk, [])).toBeUndefined();
  });
});

describe("the die", () => {
  const pane = WINDOWS["desk"] as Pane;
  const die: Rect = { x: 1154, y: 640, wide: 112, high: 146 };
  it("lies over nothing that a step is about, as long as that gets no smaller than a bit", () => {
    for (const all of Object.values(things)) {
      const view = frame(pane, all, die) as View;
      for (const rect of seen(pane, view, all)) {
        expect(common(rect, die)).toBe(0);
      }
    }
  });
  it("has the view move when what one is about to see is below it", () => {
    const view: View = { x: 640, y: 400, zoom: 1 };
    const all: readonly Thing[] = [{ rect: { x: 1160, y: 600, wide: 40, high: 50 } }];
    const free = { ...pane, bottom: 20 };
    expect([isInSight(free, view, all), isInSight(free, view, all, die)]).toEqual([true, false]);
    expect(isEnough(free, view, view, all, { ...die, x: 0 })).toBe(true);
    const own: View = { ...view, x: 700 };
    expect(isEnough(free, view, own, all, die)).toBe(false);
    // Nothing would be better there.
    expect(isEnough(free, view, view, all, die)).toBe(true);
  });
});

describe("the view stays", () => {
  const pane = WINDOWS["desk"] as Pane;
  const all: readonly Thing[] = [{ rect: PAGE }];
  const own = frame(pane, all) as View;
  it("when all of it is in sight, and about as large", () => {
    expect(isEnough(pane, own, own, all)).toBe(true);
    expect(isEnough(pane, { ...own, zoom: own.zoom * 0.9 }, own, all)).toBe(true);
    expect(isEnough(pane, { ...own, zoom: own.zoom * 0.7 }, own, all)).toBe(false);
    expect(isEnough(pane, { ...own, x: own.x + 1200 }, own, all)).toBe(false);
  });
  it("only where one can read what has come", () => {
    expect([isReadable({ x: 0, y: 0, zoom: 0.6 }), isReadable({ x: 0, y: 0, zoom: 0.5 })]).toEqual([
      true,
      false,
    ]);
  });
});
