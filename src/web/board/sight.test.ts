// Whatever somebody talks about, or opens the editor for, comes into sight, from wherever one looks.
import { expect, it } from "vitest";
import { end, type Rect } from "#board/rect";
import { TURNS } from "#board/turn";
import { clearIn, reveal, type View } from "#board/view";
import { surfaceWith } from "#web/board/fixture";
import { rectOn } from "#web/board/sheets";
import { bringIntoSight, keepInSight } from "#web/board/sight";
import type { Surface } from "#web/board/surface";
import { whereSeen } from "#web/board/where-seen";

const TEXT = `Page: screen, 390 x 844
  Head: 64 high
  Card: 300 high
    Save: button "Save"
  Foot: rest
Other: screen, 390 x 844
  Last: 90 high
`;
const PLACES = { Page: [0, 0], Other: [460, 0] } as const;
const BOXES = ["Page.Head", "Page.Card.Save", "Page.Foot", "Other.Last"];
/** On a phone, a sheet covers the lower half. */
const PHONE = { wide: 390, high: 780, top: 78, bottom: 420, side: 10 };

/** All of a box is in the part of the window that nothing covers. */
function expectClear(surface: Surface, path: string): void {
  const [seen, room] = [whereSeen(surface, path) as Rect, clearIn(surface.pane)];
  const beside = [seen.x - room.x, seen.y - room.y, end(room, 0) - end(seen, 0)];
  expect(Math.min(...beside, end(room, 1) - end(seen, 1)), path).toBeGreaterThan(-0.1);
}
/** The view has got to where it goes. */
function arrive(surface: Surface): void {
  [surface.view, surface.goal] = [surface.goal ?? surface.view, undefined];
}

it("brings all of a box into sight from each side, and moves nothing for one that is", () => {
  for (const turn of TURNS) {
    for (const path of BOXES) {
      const surface = surfaceWith(TEXT, PLACES);
      surface.turnTo(turn, true);
      surface.pane = PHONE;
      const view: View = { x: 420, y: 420, zoom: 0.4 };
      surface.view = view;
      keepInSight(surface, path);
      arrive(surface);
      expectClear(surface, path);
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
    }
  }
});

it("goes from the front exactly where it always did", () => {
  const surface = surfaceWith(TEXT, PLACES);
  surface.view = { x: 900, y: 1500, zoom: 1 };
  const { view, pane } = surface;
  const sheet = surface.sheetNamed("Other");
  keepInSight(surface, "Other");
  expect(surface.goal).toEqual(sheet && reveal(view, pane, rectOn(sheet), 0));
});
