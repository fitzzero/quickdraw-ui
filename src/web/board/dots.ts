// The dots of the board. They say that it moves, and how far one is away. Near a hand that draws or carries something,
// they are brighter.
import type { Pane, View } from "#board/view";
import { Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";
import { Glow } from "#web/board/glow";
import { faded } from "#web/board/ink";
import type { Tint } from "#web/board/tint";

/** So far they stand from each other, in pixels of the board when nobody has zoomed. */
const STEP = 24;
/** And at least so far on the screen. From afar, only every second one is there. */
const LEAST = 16;
const SIZE = 1.2;
/** So much closer or further apart, they are made anew. In between they only grow, by less than one sees. */
const GROWS = 1.15;
/** So far around a hand they are brighter, in pixels of the window, and right below it by so much. */
const [FAR, BRIGHT] = [160, 0.9];

/** Where the first one stands in the window, and how much larger they are than the shapes say. */
interface Place {
  readonly x: number;
  readonly y: number;
  readonly by: number;
}
interface Lies extends Place {
  /** The lists of them, from back to front. The second one is only there while some are brighter. */
  readonly all: readonly Shapes[];
}
export class Dots {
  readonly glow = new Glow();
  private readonly shapes = new Shapes(256);
  /** Those near a hand, once more. They lie exactly on the others. */
  private readonly bright = new Shapes();
  private made = "";
  /** So far the shapes stand from each other. */
  private step = LEAST;

  layOut({ x, y, zoom }: View, { wide, high }: Pane, { dots, hand }: Tint): Lies {
    let step = STEP * zoom;
    while (step < LEAST) {
      step *= 2;
    }
    while (step >= LEAST * 2) {
      step /= 2;
    }
    const near = LEAST * GROWS ** Math.round(Math.log(step / LEAST) / Math.log(GROWS));
    const by = step / near;
    const made = [near, wide, high, dots].join();
    if (made !== this.made) {
      [this.made, this.step] = [made, near];
      // Until they are made anew, they can lie closer than now.
      this.fill(wide * GROWS, high * GROWS, dots);
    }
    const from = (middle: number, size: number): number => {
      const first = (size / 2 - middle * zoom) % step;
      return first > 0 ? first - step : first;
    };
    const place = { x: from(x, wide), y: from(y, high), by };
    const { shapes, bright, glow } = this;
    if (glow.share === 0 || dots % 256 === 0) {
      return { ...place, all: dots % 256 === 0 ? [] : [shapes] };
    }
    this.light(place, hand);
    return { ...place, all: [shapes, bright] };
  }
  private fill(wide: number, high: number, color: Color): void {
    const { shapes, step } = this;
    shapes.clear();
    for (let top = 0; top <= high + step; top += step) {
      for (let left = 0; left <= wide + step; left += step) {
        dot(shapes, left, top, color);
      }
    }
  }
  /** Those near the hand, for where all of them lie in this picture. */
  private light({ x, y, by }: Place, color: Color): void {
    const { bright, step, glow } = this;
    bright.clear();
    const [left, top, far] = [(glow.at[0] - x) / by, (glow.at[1] - y) / by, FAR / by];
    const first = (middle: number): number => Math.max(0, Math.ceil((middle - far) / step)) * step;
    for (let down = first(top); down < top + far; down += step) {
      for (let across = first(left); across < left + far; across += step) {
        const near = 1 - Math.hypot(across - left, down - top) / far;
        if (near > 0) {
          dot(bright, across, down, faded(color, near * glow.share * BRIGHT));
        }
      }
    }
  }
}
function dot(shapes: Shapes, x: number, y: number, fill: Color): void {
  const rect = { x: x - SIZE / 2, y: y - SIZE / 2, wide: SIZE, high: SIZE };
  shapes.box(rect, { place: 0, fill, round: SIZE / 2 });
}
