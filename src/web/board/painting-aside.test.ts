// From the side, everything is laid out in a flat window first. Whatever isn't in that isn't drawn.
import { expect, it } from "vitest";
import { holds, type Point } from "#board/rect";
import { Dice } from "#board/robot";
import { heightsOn } from "#board/stands-out";
import { type Camera, paneFrom, within } from "#board/turn";
import { onPane, type Pane } from "#board/view";
import { STEP } from "#engine/heights";
import { Places } from "#engine/places";
import { Shapes } from "#engine/shape";
import { surfaceWith } from "#web/board/fixture";
import { floorOf } from "#web/board/floors";
import { flatPane, PaintingAside } from "#web/board/painting-aside";
import { rectOn, type Sheet } from "#web/board/sheets";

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

it("draws what an arrow says over all layers, but below a page that floats above that", () => {
  const surface = surfaceWith(
    `Base: 300 x 300
Tip: 300 x 300, 400 in front of Base
  In: 90 high
Other: 300 x 300, 700 in front of Base
Deep: 300 x 300, 100 behind Base
`,
    { Base: [0, 0], Tip: [0, -900], Other: [400, -900], Deep: [0, 400] },
  );
  const parts = {
    spread: { composer: { shapes: new Shapes(), places: new Places() } },
    dots: { layFlat: () => ({ x: 0, y: 0 }) },
    layPages: () => [],
    /** Only what a pen draws in, and how high. */
    over: (shapes: Shapes, _: unknown, height: number) => ({ shapes, height }),
  } as unknown as ConstructorParameters<typeof PaintingAside>[0];
  const look = { density: 1, tint: { dots: 0 }, sides: { side: 0, shades: [0, 0, 0, 0] } } as const;
  const painting = new PaintingAside(parts);
  const { all } = surface.sheets;
  const [, tip = 0, other = 0] = all.map((sheet) => floorOf(all, sheet));
  expect(other).toBeGreaterThan(tip);
  const dice = new Dice(43);
  /** Anywhere on a page or beside it, and mostly near one of its edges. */
  const anywhere = (): number =>
    dice.pick([dice.from(-60, 360), dice.from(-9, 9), dice.from(291, 309)]);
  const count = { below: 0, over: 0, near: 0 };
  for (let k = 0; k < 1200; k++) {
    surface.turnTo(within([dice.from(-60, 60), dice.from(-60, 60)]), true);
    surface.view = { x: dice.from(-300, 900), y: dice.from(-900, 0), zoom: dice.from(0.3, 1) };
    const { view, pane } = surface;
    const camera = surface.camera as Camera;
    const front = { view, pane, sheets: all, isZooming: false };
    // One sees this point of a page there. As high as the arrows lie, that's another point of the board.
    const one = dice.pick(all);
    const from = [one.at[0] + anywhere(), one.at[1] + anywhere()] as const;
    const at = surface.seen(from, floorOf(all, one) + heightsOn(one.laid).top);
    const point = surface.pointAt(at, STEP);
    /** Whether one sees a page that floats there: its face, or its sides down to where it begins. */
    const isBelow = all.some((sheet) => {
      const [floor, { top }] = [floorOf(all, sheet), heightsOn(sheet.laid)];
      return [0, 0.25, 0.5, 0.75, 1].some(
        (share) => floor > 0 && holds(rectOn(sheet), surface.pointAt(at, floor + top * share), 0),
      );
    });
    const pens: { readonly shapes: Shapes; readonly height: number }[] = [];
    const { layers = [] } = painting.layOut(front, camera, look, (beside, flat) => {
      const [x, y] = onPane(view, flat, point);
      const said = beside.lettersAt({ x, y, wide: 1e-6, high: 1e-6 });
      pens.push(...([said, beside.between, beside.onBoard] as unknown as typeof pens));
      pens.forEach(({ shapes }) => shapes.box({ x, y, wide: 1, high: 1 }, { place: 0, fill: 0 }));
    });
    // From wherever one looks, the words lie as high as the lines.
    expect(pens.map(({ height }) => height)).toEqual([STEP, STEP, 0]);
    const [layer, ...others] = pens.map((pen) =>
      layers.find(({ shapes }) => shapes === pen.shapes),
    );
    // Each picture begins anew. And whatever is in no layer comes last of all.
    expect(others.map((list) => list?.shapes.count)).toEqual([1, 1]);
    expect(layer?.shapes.count ?? 1).toBe(1);
    if (isBelow) {
      expect(layer?.height, `${k}`).toBe(tip);
    }
    count[isBelow ? "below" : layer ? "near" : "over"]++;
  }
  expect(Math.min(count.below, count.over)).toBeGreaterThan(200);
  // Only right beside its corners, a page hides a bit less than that.
  expect(count.near).toBeLessThan(20);
});
