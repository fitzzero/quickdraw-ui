// From the side, everything is laid out in a flat window first. Whatever isn't in that isn't drawn.
import { expect, it } from "vitest";
import { holds, type Point } from "#board/rect";
import { Dice } from "#board/robot";
import { type Camera, paneFrom, within } from "#board/turn";
import { onPane, type Pane } from "#board/view";
import { surfaceWith } from "#web/board/fixture";
import { floorOf } from "#web/board/floors";
import { flatPane } from "#web/board/painting-aside";
import type { Sheet } from "#web/board/sheets";

const isIn = (at: Point, { wide, high }: Pane): boolean =>
  holds({ x: 0, y: 0, wide, high }, at, 1e-6);

it("has room for all that one sees of a page, however high it floats and however deep it lies", () => {
  const dice = new Dice(41);
  for (const depth of ["900 behind", "2000 in front of"]) {
    const surface = surfaceWith(`Base: 300 x 300\nOther: 300 x 300, ${depth} Base\n`);
    const { sheets, pane } = surface;
    const height = floorOf(sheets.all, sheets.all[1] as Sheet);
    let further = 0;
    for (let k = 0; k < 2000; k++) {
      surface.turnTo(within([dice.from(-60, 60), dice.from(-60, 60)]), true);
      surface.view = { x: dice.from(-900, 900), y: dice.from(-900, 900), zoom: dice.from(0.3, 2) };
      const camera = surface.camera as Camera;
      const { view } = surface;
      const flat = flatPane({ view, pane, sheets: sheets.all }, camera);
      // For a board without depth, this would be large enough.
      const least = paneFrom(camera, pane, 0);
      const at: Point = [dice.from(0, pane.wide), dice.from(0, pane.high)];
      const point = surface.pointAt(at, height);
      expect(isIn(onPane(view, flat, point), flat), `${depth}, at ${at.join()}`).toBe(true);
      further += Number(!isIn(onPane(view, least, point), least));
    }
    expect(further, depth).toBeGreaterThan(20);
  }
});
