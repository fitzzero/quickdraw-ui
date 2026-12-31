// What lies over a box, for whoever looks from the side.
import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { TURNS } from "#board/turn";
import { Places } from "#engine/places";
import { Shapes } from "#engine/shape";
import { surfaceWith } from "#web/board/fixture";
import type { Ink } from "#web/board/ink";
import { Over } from "#web/board/over";
import type { Paint } from "#web/board/paint";
import type { Letters } from "#web/letters/letters";

it("draws a ring as near to the eye as its box is, and none once that has gone past the eye", () => {
  const surface = surfaceWith("Page: 300 x 200\n");
  const [paint, view] = [
    { density: 1, tint: {}, skin: MEANS.skin },
    { x: 0, y: 0, zoom: 0.5 },
  ];
  for (const turn of TURNS.slice(1)) {
    surface.turnTo(turn, true);
    const { pane, camera } = surface;
    /** How much larger it is than on the board, and how much of it one sees. */
    const drawnAt = (height: number): readonly [size: number, much: number] => {
      const composer = { shapes: new Shapes(), places: new Places() };
      const seen = { view, pane, isZooming: false, ...(camera && { camera }) };
      const [own, letters, ink] = [paint as unknown as Paint, {} as Letters, {} as Ink];
      const over = new Over(composer, own, letters, ink, seen, height);
      over.box({ x: 0, y: 0, wide: 10, high: 10 }, { edge: 0x000000ff });
      // Its edges stand between two pixels, so its size is below zero there.
      const [, , , size = 0, , , , , much = 0] = composer.places.data;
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
