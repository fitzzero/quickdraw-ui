// Whatever somebody talks about, or opens the editor for, comes into sight, from wherever one looks.
import { expect, it } from "vitest";
import { area, common, end, holds, type Point, type Rect, spanOf } from "#board/rect";
import { TURNS } from "#board/turn";
import { clearIn, reveal, type View } from "#board/view";
import { surfaceWith } from "#web/board/fixture";
import { rectOn, type Sheet } from "#web/board/sheets";
import { bringIntoSight, keepInSight, lookAtAny, lookAtBox } from "#web/board/sight";
import type { Surface } from "#web/board/surface";
import { cornerSeen, whereSeen } from "#web/board/where-seen";

const TEXT = `Page: screen, 390 x 844
  Head: 64 high
  Card: 300 high
    Save: button "Save"
  Foot: rest
Other: screen, 390 x 844
  Last: 90 high
Askew: screen, 390 x 844, turned 40 left
  First: 90 high
  Inner: 200 x 200, turned 60 right
    Go: button "Go"
`;
const PLACES = { Page: [0, 0], Other: [460, 0], Askew: [920, 0] } as const;
const FLAT = ["Page.Head", "Page.Card.Save", "Page.Foot", "Other.Last"];
/** These are on a page that stands turned. */
const TURNED = ["Askew.First", "Askew.Inner", "Askew.Inner.Go"];
/** On a phone, a sheet covers the lower half. */
const PHONE = { wide: 390, high: 780, top: 78, bottom: 420, side: 10 };
/** So much room a pin at the corner of a box needs. */
const PIN = 18;

/** All of a box is in the part of the window that nothing covers, with so much room around it. */
function expectClear(surface: Surface, path: string, around = 0): void {
  const [seen, room] = [whereSeen(surface, path) as Rect, clearIn(surface.pane)];
  const beside = [seen.x - room.x, seen.y - room.y, end(room, 0) - end(seen, 0)];
  expect(Math.min(...beside, end(room, 1) - end(seen, 1)), path).toBeGreaterThan(around - 0.1);
}
/** The view has got to where it goes. */
function arrive(surface: Surface): void {
  [surface.view, surface.goal] = [surface.goal ?? surface.view, undefined];
}

it("brings all of a box into sight from each side, and moves nothing for one that is", () => {
  for (const turn of TURNS) {
    for (const path of [...FLAT, ...TURNED]) {
      const surface = surfaceWith(TEXT, PLACES);
      surface.turnTo(turn, true);
      surface.pane = PHONE;
      const view: View = { x: 420, y: 420, zoom: 0.4 };
      surface.view = view;
      keepInSight(surface, path);
      arrive(surface);
      expectClear(surface, path, PIN);
      const { view: there } = surface;
      keepInSight(surface, path);
      arrive(surface);
      const { x, y, zoom } = surface.view;
      const far = Math.hypot(x - there.x, y - there.y);
      expect(Math.max(far, Math.abs(zoom / there.zoom - 1)), path).toBeLessThan(0.01);
      // Whoever goes to it comes near enough to read it, and something can cover the window from 500 pixels down.
      surface.view = { ...view, zoom: 0.1 };
      bringIntoSight(surface, path, 500);
      arrive(surface);
      expect(surface.picked).toBe(path);
      expect(surface.view.zoom).toBeGreaterThan(0.15);
      surface.pane = { ...PHONE, bottom: PHONE.high - 500 };
      expectClear(surface, path);
      surface.view = view;
      lookAtBox(surface, path);
      arrive(surface);
      expectClear(surface, path, PIN);
    }
  }
});

it("shows all pins of a thread from each side, or the newest ones when the others are too far away", () => {
  const far = "Far: screen, 390 x 844\n  Away: 90 high\n";
  for (const turn of TURNS) {
    const surface = surfaceWith(TEXT + far, { ...PLACES, Far: [9000, 0] });
    surface.turnTo(turn, true);
    surface.pane = PHONE;
    const view: View = { x: 1400, y: 900, zoom: 0.3 };
    const [first, near, newest] = ["Far.Away", "Page.Head", "Other.Last"] as const;
    surface.view = view;
    lookAtAny(surface, [near, newest]);
    arrive(surface);
    expectClear(surface, near, PIN);
    expectClear(surface, newest, PIN);
    // Nothing moves when one sees them already.
    lookAtAny(surface, [near, newest]);
    expect(surface.goal).toBeUndefined();
    surface.view = view;
    lookAtAny(surface, [first, near, newest]);
    arrive(surface);
    expectClear(surface, near, PIN);
    expectClear(surface, newest, PIN);
    expect(surface.view.zoom).toBeGreaterThanOrEqual(view.zoom / 2);
  }
});

it("brings nothing to where the die would lie over it, and moves no further than that takes", () => {
  const die = { x: 1274, y: 742, wide: 112, high: 144 };
  for (const turn of TURNS) {
    let moved = 0;
    for (const path of [...FLAT, ...TURNED]) {
      for (const [x, y] of [-900, -500, -100, 300, 700].flatMap((k) => [
        [k, -700],
        [k, -200],
        [-900, k],
        [-300, k],
      ]) as [number, number][]) {
        const surface = surfaceWith(TEXT, PLACES);
        surface.turnTo(turn, true);
        const from: View = { x, y, zoom: 1 };
        surface.view = from;
        /** How much of the box the die would hide. All of it counts as hidden when its pin is. */
        const hides = (view: View): number => {
          surface.view = view;
          const box = whereSeen(surface, path) as Rect;
          const pin = cornerSeen(surface, path) as Point;
          surface.view = from;
          return holds(die, pin, 16.9) ? 1 : common(box, die) / area(box);
        };
        const goTo = (): View => {
          lookAtBox(surface, path);
          return surface.goal ?? from;
        };
        const without = goTo();
        surface.die = () => die;
        const to = goTo();
        expect(hides(to), `${path} from ${x}, ${y}`).toBeLessThanOrEqual(0.1);
        if (hides(without) < 0.09) {
          expect(to).toEqual(without);
        } else if (hides(without) > 0.11) {
          moved += 1;
          // It's as large as before, and goes beside the die, or above it.
          expect(to.zoom).toBeCloseTo(without.zoom, 6);
          expect(Math.hypot(to.x - without.x, to.y - without.y)).toBeLessThan(260);
          // Whoever opens a thread about it, where it's below the die, sees it as well.
          surface.view = without;
          lookAtAny(surface, [path]);
          expect(hides(surface.goal ?? without)).toBeLessThanOrEqual(0.1);
        }
      }
    }
    expect(moved, `from ${turn.join(", ")}`).toBeGreaterThan(3);
  }
});

it("goes from the front exactly where it always did", () => {
  const surface = surfaceWith(TEXT, PLACES);
  surface.view = { x: 900, y: 1500, zoom: 1 };
  const { view, pane } = surface;
  const rect = rectOn(surface.sheetNamed("Other") as Sheet);
  const { top, bottom, side } = pane;
  const room = { ...pane, top: top + PIN, bottom: bottom + PIN, side: side + PIN };
  keepInSight(surface, "Other");
  expect(surface.goal).toEqual(reveal(view, room, rect, 0));
  lookAtBox(surface, "Other");
  expect(surface.goal).toEqual(reveal(view, room, rect));
  bringIntoSight(surface, "Other", pane.high);
  expect(surface.goal).toEqual(reveal(view, pane, rect));
});

it("brings several into sight at once, and gets as much further away as that takes", () => {
  const surface = surfaceWith(TEXT, PLACES);
  surface.view = { x: 900, y: 1500, zoom: 1 };
  const { view, pane } = surface;
  const names = ["Page", "Other"];
  keepInSight(surface, ...names);
  const rects = names.map((name) => rectOn(surface.sheetNamed(name) as Sheet));
  const { top, bottom, side } = pane;
  const room = { ...pane, top: top + PIN, bottom: bottom + PIN, side: side + PIN };
  expect(surface.goal).toEqual(reveal(view, room, spanOf(rects), 0));
  expect(surface.goal?.zoom).toBeLessThan(1);
});
