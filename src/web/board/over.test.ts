// What lies over a box, for whoever looks from the side.
import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { cornersOf } from "#board/keep";
import type { Rect } from "#board/rect";
import { type Camera, cameraOn, type High, type Turn, turned, TURNS } from "#board/turn";
import { onPane } from "#board/view";
import { Places } from "#engine/places";
import { Shapes } from "#engine/shape";
import { surfaceWith } from "#web/board/fixture";
import type { Ink } from "#web/board/ink";
import { faceOf } from "#web/board/lifted";
import { Over } from "#web/board/over";
import type { Paint } from "#web/board/paint";
import type { Seen } from "#web/board/seen";
import { seenRect } from "#web/board/where-seen";
import type { Letters } from "#web/letters/letters";

/** A pen so high above the board, or above a box that stands turned, and all that it writes down. */
function penAt(
  { view, pane, camera }: Pick<Seen, "view" | "pane" | "camera">,
  height: number,
): { readonly over: Over; readonly places: Places } {
  const paint = { density: 1, tint: {}, skin: MEANS.skin } as unknown as Paint;
  const composer = { shapes: new Shapes(), places: new Places() };
  const seen = { view, pane, isZooming: false, ...(camera && { camera }) };
  const [letters, ink] = [{} as Letters, {} as Ink];
  const over = new Over(composer, paint, letters, ink, seen, height);
  return { over, places: composer.places };
}

it("draws a ring as near to the eye as its box is, and none once that has gone past the eye", () => {
  const surface = surfaceWith("Page: 300 x 200\n");
  const view = { x: 0, y: 0, zoom: 0.5 };
  for (const turn of TURNS.slice(1)) {
    surface.turnTo(turn, true);
    const { pane, camera } = surface;
    /** How much larger it is than on the board, and how much of it one sees. */
    const drawnAt = (height: number): readonly [size: number, much: number] => {
      const { over, places } = penAt({ view, pane, camera }, height);
      over.box({ x: 0, y: 0, wide: 10, high: 10 }, { edge: 0x000000ff });
      // Its edges stand between two pixels, so its size is below zero there.
      const [, , , size = 0, , , , , much = 0] = places.data;
      return [-size, much];
    };
    const most = (camera?.most ?? 0) / (camera?.rise ?? 1) / view.zoom;
    const sizes = [-most, 0, most / 2, most * 0.999].map((height) => drawnAt(height));
    expect(sizes.map(([, much]) => much)).toEqual([1, 1, 1, 1]);
    expect(sizes.map(([size]) => size)).toEqual(
      [...sizes.map(([size]) => size)].sort((a, b) => a - b),
    );
    expect(sizes[1]?.[0]).toBe(1);
    // Behind the eye, it would be there once more, upside down.
    for (const height of [most * 1.001, most * 1.1, most * 9]) {
      expect(drawnAt(height)[1]).toBe(0);
    }
  }
});

it("draws on a box that stands turned right where one sees that, and nothing past the eye", () => {
  const surface = surfaceWith(`Page: 300 x 200, turned 40 left
  Card: 100 x 100, turned 30 right
Back: 300 x 200, turned 130 right
`);
  const [sides, between]: [readonly Turn[], Turn] = [TURNS.slice(1), [12, -9]];
  for (const turn of [...sides, between]) {
    surface.turnTo(turn, true);
    const { pane, view } = surface;
    for (const path of ["Page", "Page.Card", "Back"]) {
      const { on, height } = faceOf(surface, path) as Exclude<High, number>;
      const camera = cameraOn(surface.camera as Camera, view, on);
      const [x = 0, y = 0, , size = 0] = penAt({ view, pane, camera }, height).places.data;
      for (const corner of cornersOf(seenRect(surface, path) as Rect)) {
        const [left, top] = onPane(view, pane, corner);
        // The painter turns what lies there on the flat window of that box.
        const drawn = turned(camera, pane, [x - left * size, y - top * size]);
        const seen = surface.seen(corner, { on, height });
        const far = Math.hypot(drawn[0] - seen[0], drawn[1] - seen[1]);
        expect(far, `${path} from ${turn.join()}`).toBeLessThan(0.01);
      }
      const most = camera.most / camera.rise / view.zoom;
      const [near = 0, gone = 1] = [most * 0.999, most * 1.001].map(
        (high) => penAt({ view, pane, camera }, high).places.data[8],
      );
      expect([near, gone], `${path} from ${turn.join()}`).toEqual([1, 0]);
    }
  }
});
