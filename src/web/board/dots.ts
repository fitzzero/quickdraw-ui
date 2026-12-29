// The dots of the board. They say that it moves, and how far one is away. Near a hand that draws or carries something,
// they are brighter.
import type { Pane, View } from "#board/view";
import { putDots, Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";
import { Glow } from "#web/board/glow";
import { faded } from "#web/board/ink";
import type { Tint } from "#web/board/tint";

/** So far they stand from each other, in pixels of the board when nobody has zoomed. */
const STEP = 24;
/** And at least so far on the screen. From afar, only every second one is there. */
const LEAST = 16;
const SIZE = 1.2;
/** So far around a hand they are brighter, in pixels of the window, and right below it by so much. */
const [FAR, BRIGHT] = [160, 0.9];

interface Lies {
  /** Where one of them stands in the window. */
  readonly x: number;
  readonly y: number;
  /** The lists of them, from back to front. The second one is only there while some are brighter. */
  readonly all: readonly Shapes[];
}
/** From one dot to the next one, in the window. */
function stepAt(zoom: number): number {
  let step = STEP * zoom;
  while (step < LEAST) {
    step *= 2;
  }
  while (step >= LEAST * 2) {
    step /= 2;
  }
  return step;
}
/** Where the first one stands in the window. That's right at its edge, or a bit outside. */
function firstIn({ x, y, zoom }: View, { wide, high }: Pane, step: number): Pick<Lies, "x" | "y"> {
  const from = (middle: number, size: number): number => {
    const first = (size / 2 - middle * zoom) % step;
    return first > 0 ? first - step : first;
  };
  return { x: from(x, wide), y: from(y, high) };
}
/** A shape for each row. One for all of them would be as large as the window, and nearly empty. */
function fill(shapes: Shapes, step: number, { wide, high }: Pane, color: Color): void {
  shapes.clear();
  for (let top = 0; top < high + step; top += step) {
    const row = { x: -SIZE, y: top - SIZE, wide: wide + step + SIZE * 2, high: SIZE * 2 };
    putDots(shapes, row, { place: 0, fill: color, size: SIZE, step });
  }
}
export class Dots {
  readonly glow = new Glow();
  private readonly shapes = new Shapes(64);
  /** Those near a hand, once more. They lie exactly on the others. */
  private readonly bright = new Shapes(1);
  private made = "";

  /** From the side, the window is a flat one, and another one with each picture. Nobody has a light there. */
  layFlat(view: View, pane: Pane, color: Color, shapes: Shapes): Pick<Lies, "x" | "y"> {
    const step = stepAt(view.zoom);
    shapes.clear();
    if (color % 256 > 0) {
      fill(shapes, step, pane, color);
    }
    return firstIn(view, pane, step);
  }
  layOut(view: View, pane: Pane, { dots, hand }: Tint): Lies {
    if (dots % 256 === 0) {
      return { x: 0, y: 0, all: [] };
    }
    const step = stepAt(view.zoom);
    const { shapes, bright, glow } = this;
    const made = [step, pane.wide, pane.high, dots].join();
    if (made !== this.made) {
      this.made = made;
      fill(shapes, step, pane, dots);
    }
    const first = firstIn(view, pane, step);
    if (glow.share === 0) {
      return { ...first, all: [shapes] };
    }
    const [left, top] = [glow.at[0] - first.x - FAR, glow.at[1] - first.y - FAR];
    const light = faded(hand, glow.share * BRIGHT);
    bright.clear();
    putDots(
      bright,
      { x: left, y: top, wide: FAR * 2, high: FAR * 2 },
      { place: 0, fill: light, size: SIZE, step, isLight: true },
    );
    return { ...first, all: [shapes, bright] };
  }
}
