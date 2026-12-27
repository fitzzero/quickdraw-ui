// The editor opens at the left, and what it's about comes clear of that, from wherever one looks.
import { expect, it } from "vitest";
import { type Turn, TURNS } from "#board/turn";
import { Aside } from "#web/board/aside";
import { surfaceWith } from "#web/board/fixture";
import type { Surface } from "#web/board/surface";
import { whereSeen } from "#web/board/where-seen";

const TEXT = `Page: screen, 390 x 844
  Head: 64 high
  Card: 300 high
    Save: button "Save"
`;
/** So far from the left a box is clear of the editor: that covers so much, and there is some room beside it. */
const [COVERED, CLEAR] = [290, 290 + 24];
/** One looks from there, and the page begins near the left edge of the window. */
function lookFrom(turn: Turn): Surface {
  const surface = surfaceWith(TEXT);
  surface.turnTo(turn, true);
  surface.pane = { ...surface.pane, left: COVERED };
  surface.view = { x: 620, y: 430, zoom: 1 };
  return surface;
}
/** How far to the left one sees it, once the view has got to where it goes. */
function leftOf(surface: Surface, path: string): number {
  [surface.view, surface.goal] = [surface.goal ?? surface.view, undefined];
  return whereSeen(surface, path)?.x ?? Number.NaN;
}

it("brings a box out from below the editor, and no further, from each side", () => {
  for (const turn of TURNS) {
    for (const path of ["Page", "Page.Card", "Page.Card.Save"]) {
      const surface = lookFrom(turn);
      const { view } = surface;
      expect(leftOf(surface, path), `${path} from ${turn.join()}`).toBeLessThan(COVERED);
      new Aside(surface).go(path, false);
      expect(surface.goal).toBeDefined();
      expect(leftOf(surface, path)).toBeCloseTo(CLEAR, 6);
      expect(surface.view.zoom).toBe(view.zoom);
      // Once it's clear, it stays where it is.
      const { view: there } = surface;
      surface.view = { ...there, x: there.x - 20 };
      new Aside(surface).go(path, false);
      expect(surface.goal).toBeUndefined();
    }
  }
});
