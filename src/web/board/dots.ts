// The dots of the board. They say that it moves, and how far one is away.
import type { Pane, View } from "#board/view";
import { Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";

/** So far they stand from each other, in pixels of the board when nobody has zoomed. */
const STEP = 40;
/** And at least so far on the screen. From afar, only every second one is there. */
const LEAST = 26;
const SIZE = 1.6;
/** So much closer or further apart, they are made anew. In between they only grow, by less than one sees. */
const GROWS = 1.15;

/** Where the first one stands in the window, and how much larger they are than the shapes say. */
interface Lies {
  readonly x: number;
  readonly y: number;
  readonly by: number;
}
export class Dots {
  readonly shapes = new Shapes(256);
  private made = "";

  layOut({ x, y, zoom }: View, { wide, high }: Pane, color: Color): Lies {
    let step = STEP * zoom;
    while (step < LEAST) {
      step *= 2;
    }
    while (step >= LEAST * 2) {
      step /= 2;
    }
    const near = LEAST * GROWS ** Math.round(Math.log(step / LEAST) / Math.log(GROWS));
    const by = step / near;
    const made = [near, wide, high, color].join();
    if (made !== this.made) {
      this.made = made;
      // Until they are made anew, they can lie closer than now.
      this.fill(near, wide * GROWS, high * GROWS, color);
    }
    const from = (middle: number, size: number): number => {
      const first = (size / 2 - middle * zoom) % step;
      return first > 0 ? first - step : first;
    };
    return { x: from(x, wide), y: from(y, high), by };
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
