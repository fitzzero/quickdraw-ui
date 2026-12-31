// Where a hand is on a page, or on a box there that stands turned, and when the painter draws what lies there. From the side,
// that's another point for each height.
import type { Point } from "#board/rect";
import { type High, stepTo } from "#board/turn";
import { onPane } from "#board/view";
import { floorOf } from "#web/board/floors";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import type { Stand } from "#web/board/tilts";
import { below } from "#web/letters/stack";

/**
 * When the painter draws what lies at this height: from the board up, and later is more. What stands on an edge comes right
 * after all faces that are as high, and then come the sides of the slabs that stand on those.
 */
export const drawnAt = (height: number, is: "face" | "edge" | "sides" = "face"): number =>
  below(height) + { face: 0, edge: 0.5, sides: 1 }[is];

export interface Points {
  /**
   * So far above the board a page begins, and below zero that much of a height belongs to what is below a turned box. And so
   * high above that is the eye: nobody sees anything that has gone past it.
   */
  readonly floor: number;
  readonly most: number;
  /** Which point of the page a layer at this height has here. */
  readonly pointAt: (height: number) => Point;
}
/** The eye is on the other side of it, so nobody sees that. No box holds this point. */
const BEHIND: Point = [Number.NaN, Number.NaN];
/** Without a turned box, it's about all that lies flat on this page. */
export function pointsOn(surface: Surface, at: Point, sheet: Sheet, stand?: Stand): Points {
  const { angle, pane, view, sheets } = surface;
  const { scale = 1 } = sheet.picture ?? {};
  const [left, top] = sheet.at;
  const floor = stand ? -stand.own.foot : floorOf(sheets.all, sheet);
  const highOf = (height: number): High =>
    stand ? { on: stand.tilt, height: height * scale } : height * scale;
  const { camera } = angle.through(pane, view, 0);
  const own = stand?.camera ?? camera;
  /** A turned box goes on behind whoever looks at it. */
  const isBehind = (point: Point, height: number): boolean => {
    const over = height * scale * view.zoom * (own?.rise ?? 0);
    return own !== undefined && stepTo(own, pane, onPane(view, pane, point), over)[2] <= -1;
  };
  // The same few heights are asked for again and again.
  const points = new Map<number, Point>();
  return {
    floor,
    most: own ? own.most / own.rise / view.zoom / scale : Infinity,
    pointAt: (height) => {
      const before = points.get(height);
      if (before) {
        return before;
      }
      const point = surface.pointAt(at, highOf(floor + height));
      const found: Point = isBehind(point, floor + height)
        ? BEHIND
        : [(point[0] - left) / scale, (point[1] - top) / scale];
      points.set(height, found);
      return found;
    },
  };
}
