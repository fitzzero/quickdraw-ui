// The painter counts in pixels of the screen, and everybody else in those of the window. Both have to see the same.
import { expect, it } from "vitest";
import { Dice } from "#board/robot";
import { type Camera, cameraFor, cameraOn, type Tilt, turned, within } from "#board/turn";
import type { Pane, View } from "#board/view";
import { eyeOn } from "#web/board/eyes";
import { softOf } from "#web/letters/aside";

const PANE = { wide: 1400, high: 900, top: 0, bottom: 0, side: 0 } as Pane;
type Eye = ReturnType<typeof eyeOn>;
/** What the shader does with a point of the flat window that is so high. All of it from the middle, in pixels of the screen. */
function drawnBy({ right, down, up, from }: Eye, x: number, y: number, height: number) {
  const [across, along, away] = ([0, 1, 2] as const).map(
    (way) => from[way] + right[way] * x + down[way] * y + up[way] * height,
  ) as [number, number, number];
  return [across / (1 + away), along / (1 + away)] as const;
}
/** A box that is turned by any angle, on another one or on none, and from where one looks at it. */
function anyBox(dice: Dice): { readonly view: View; readonly tilt: Tilt; readonly own: Camera } {
  const camera = cameraFor(within([dice.from(-56, 56), dice.from(-56, 56)]), PANE);
  const view = { x: dice.from(-300, 300), y: 0, zoom: dice.from(0.3, 1.5) };
  const tiltAt = (on?: Tilt): Tilt => ({
    ...{ middle: dice.from(-300, 300), foot: dice.from(0, 200), thick: 8 },
    ...{ degrees: dice.from(-180, 180), on },
  });
  const tilt = tiltAt(dice.next() < 0.5 ? tiltAt() : undefined);
  return { view, tilt, own: cameraOn(camera, view, tilt) };
}

it("draws a turned box on a fine screen where everybody else sees it", () => {
  const dice = new Dice(88);
  let count = 0;
  for (let k = 0; k < 600; k++) {
    const { view, tilt, own } = anyBox(dice);
    for (const density of [1, 1.5, 3]) {
      const eye = eyeOn(own, view, tilt, density);
      expect(eye.eye).toEqual(own.eye.map((one) => one * density));
      expect([eye.rise, eye.around]).toEqual([
        own.rise,
        (tilt.middle - view.x) * view.zoom * density,
      ]);
      const [x, y, height] = [dice.from(-700, 700), dice.from(-450, 450), dice.from(0, 60)];
      const [toX, toY] = turned(own, PANE, [x + PANE.wide / 2, y + PANE.high / 2], height);
      const seen = [(toX - PANE.wide / 2) * density, (toY - PANE.high / 2) * density] as const;
      const drawn = drawnBy(eye, x * density, y * density, height * density);
      const far = Math.hypot(...seen);
      // Whatever is that far out is nearly beside the eye, and there the numbers have no end.
      if (far < 1e5) {
        expect(Math.hypot(drawn[0] - seen[0], drawn[1] - seen[1])).toBeLessThan(1e-6 * (1 + far));
        count++;
      }
    }
  }
  expect(count).toBeGreaterThan(1500);
});

it("makes edges as soft as one pixel of the screen is large on that box, in the middle of it", () => {
  const dice = new Dice(89);
  let count = 0;
  for (let k = 0; k < 600; k++) {
    const { view, tilt, own } = anyBox(dice);
    const eye = eyeOn(own, view, tilt, 2);
    const at = (x: number, y: number) => drawnBy(eye, eye.around + x, y, 0);
    const [here, right, below] = [at(0, 0), at(0.01, 0), at(0, 0.01)];
    // How far one gets on the screen with one pixel of the box: to the right, and down.
    const [a, b] = [(right[0] - here[0]) * 100, (right[1] - here[1]) * 100];
    const [c, d] = [(below[0] - here[0]) * 100, (below[1] - here[1]) * 100];
    const size = Math.abs(a * d - b * c);
    // One that is seen right from its edge would be soft without an end.
    if (Math.hypot(...here) < 5000 && size > 0.01 && size < 100) {
      // The shader makes it as much more as something is further away.
      const away = 1 + eye.from[2] + eye.right[2] * eye.around;
      const [across, along] = softOf(eye).map((one) => one * away) as [number, number];
      // The way back: how many pixels of the box one of the screen covers.
      expect(across / (Math.hypot(c, d) / size)).toBeCloseTo(1, 2);
      expect(along / (Math.hypot(a, b) / size)).toBeCloseTo(1, 2);
      count++;
    }
  }
  expect(count).toBeGreaterThan(200);
});
