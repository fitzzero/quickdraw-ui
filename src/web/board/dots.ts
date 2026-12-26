// The dots of the board. They say that it moves, and how far one is away.
import type { Pane, View } from "#board/view";
import { Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";

/** So far they stand from each other, in pixels of the board when nobody has zoomed. */
const STEP = 40;
/** And at least so far on the screen. From afar, only every second one is there. */
const LEAST = 26;
const SIZE = 1.6;

export class Dots {
  readonly shapes = new Shapes(256);
  private made = "";

  /** Where the first one stands in the window. The shapes count from there. */
  layOut({ x, y, zoom }: View, { wide, high }: Pane, color: Color): readonly [number, number] {
    let step = STEP * zoom;
    while (step < LEAST) {
      step *= 2;
    }
    while (step >= LEAST * 2) {
      step /= 2;
    }
    const made = [step, wide, high, color].join();
    if (made !== this.made) {
      this.made = made;
      this.fill(step, wide, high, color);
    }
    const from = (middle: number, size: number): number => {
      const first = (size / 2 - middle * zoom) % step;
      return first > 0 ? first - step : first;
    };
    return [from(x, wide), from(y, high)];
  }
  private fill(step: number, wide: number, high: number, color: Color): void {
    this.shapes.clear();
    for (let top = 0; top <= high + step; top += step) {
      for (let left = 0; left <= wide + step; left += step) {
        const dot = { x: left - SIZE / 2, y: top - SIZE / 2, wide: SIZE, high: SIZE };
        this.shapes.box(dot, { place: 0, fill: color, round: SIZE / 2 });
      }
    }
  }
}
