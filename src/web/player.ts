import { Places } from "#engine/places";
import { type Shape, Shapes } from "#engine/shape";
import { newPainter } from "#web/painter";

export interface Player {
  /**
   * Draws these shapes once, in CSS pixels from the canvas's top left. Nothing runs
   * between two calls.
   */
  readonly draw: (shapes: readonly Shape[]) => void;
}

/**
 * Draws shapes of one's own on this canvas, without a drawing. What lies behind the canvas shines
 * through. It throws when the browser has no WebGL2. For a page, there is `play`.
 */
export function createPlayer(canvas: HTMLCanvasElement): Player {
  const painter = newPainter(canvas, { isClear: true }) ?? newPainter(canvas, { isClear: true });
  if (!painter) {
    throw new Error("This browser has no WebGL2, and the player needs it.");
  }
  const list = new Shapes();
  const places = new Places();
  return {
    draw(shapes) {
      const scale = window.devicePixelRatio;
      const [wide, high] = fitToScreen(canvas, scale);
      list.clear();
      places.clear();
      const place = places.add(0, 0, scale, {
        left: 0,
        top: 0,
        right: wide,
        bottom: high,
        round: 0,
      });
      for (const { x, y, width, height, radius, color } of shapes) {
        list.box({ x, y, wide: width, high: height }, { place, fill: color, round: radius });
      }
      painter.paint({ shapes: list, places, wide, high, ground: 0 });
    },
  };
}

/** One canvas pixel for each pixel of the screen, so edges stay sharp on a dense one. */
function fitToScreen(canvas: HTMLCanvasElement, scale: number): [wide: number, high: number] {
  const wide = Math.round(canvas.clientWidth * scale);
  const high = Math.round(canvas.clientHeight * scale);
  if (canvas.width !== wide || canvas.height !== high) {
    canvas.width = wide;
    canvas.height = high;
  }
  return [wide, high];
}
