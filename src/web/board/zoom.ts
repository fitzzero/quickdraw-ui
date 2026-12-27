// Coming closer and going away: with two fingers, or with the wheel. What is below them stays there.
import type { Point } from "#board/rect";
import { pinned } from "#board/view";
import type { Surface } from "#web/board/surface";

/** Two fingers when they went down. */
interface Pinch {
  readonly far: number;
  readonly zoom: number;
  readonly point: Point;
}
const far = ([ax, ay]: Point, [bx, by]: Point): number => Math.hypot(ax - bx, ay - by);
const middleOf = ([ax, ay]: Point, [bx, by]: Point): Point => [(ax + bx) / 2, (ay + by) / 2];

export class Zoom {
  private readonly surface: Surface;
  private pinch: Pinch | undefined;
  constructor(surface: Surface) {
    this.surface = surface;
  }
  get isPinching(): boolean {
    return this.pinch !== undefined;
  }
  start([one, two]: readonly Point[]): void {
    const { surface } = this;
    if (one && two) {
      const point = surface.pointAt(middleOf(one, two));
      this.pinch = { far: Math.max(1, far(one, two)), zoom: surface.view.zoom, point };
    }
  }
  /** While they move, they also push the board. */
  move([one, two]: readonly Point[]): void {
    const { pinch, surface } = this;
    if (pinch && one && two) {
      const zoom = (pinch.zoom * far(one, two)) / pinch.far;
      surface.view = pinned(surface.pane, zoom, pinch.point, surface.flat(middleOf(one, two)));
      surface.ears.wake();
    }
  }
  end(): void {
    this.pinch = undefined;
  }
  /** On a Mac, Safari says itself how far two fingers on a trackpad are apart. */
  gesture(scale: number, at: Point, isFirst: boolean): void {
    const { surface } = this;
    if (isFirst) {
      surface.goal = undefined;
      this.pinch = { far: 1, zoom: surface.view.zoom, point: surface.pointAt(at) };
    }
    const { pinch } = this;
    if (pinch) {
      surface.view = pinned(surface.pane, pinch.zoom * scale, pinch.point, surface.flat(at));
      surface.ears.wake();
    }
  }
  wheel({ deltaX, deltaY, deltaMode, ctrlKey, metaKey }: WheelEvent, at: Point): void {
    const { surface } = this;
    const { view, pane } = surface;
    const line = deltaMode === WheelEvent.DOM_DELTA_LINE ? 20 : 1;
    const [x, y] = [deltaX * line, deltaY * line];
    surface.goal = undefined;
    if (ctrlKey || metaKey) {
      // Two fingers on a trackpad send many small steps, and a wheel a few large ones.
      const by = Math.exp(-Math.max(-60, Math.min(60, y)) * 0.0045);
      surface.view = pinned(pane, view.zoom * by, surface.pointAt(at), surface.flat(at));
    } else {
      // From the side, a step of the window is another one on the board. What is below the hand goes along with it.
      const [from, to] = [surface.flat([at[0] - x, at[1] - y]), surface.flat(at)];
      const [across, down] = [to[0] - from[0], to[1] - from[1]];
      surface.view = { ...view, x: view.x + across / view.zoom, y: view.y + down / view.zoom };
    }
    surface.ears.wake();
  }
}
