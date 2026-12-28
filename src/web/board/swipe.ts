// While one walks through the drawing, a finger turns to the next step, or back to the one before.
import type { Point } from "#board/rect";
import type { View } from "#board/view";
import type { Act } from "#web/board/act";
import type { Surface } from "#web/board/surface";

/** So far a finger has to go for that, in pixels. Or it goes less far, but so many of them in each millisecond. */
const [FAR, LEAST, QUICK] = [56, 18, 0.35];
/** So much of its way the picture goes along. */
const ALONG = 0.45;

/** A finger has gone so far across in so many milliseconds. That's one step on, one back, or nothing. */
export function turnOf(across: number, long: number): -1 | 0 | 1 {
  const far = Math.abs(across);
  const isQuick = far > LEAST && far / Math.max(1, long) > QUICK;
  return far > FAR || isQuick ? (across < 0 ? 1 : -1) : 0;
}
/** To the left it goes on, and to the right it goes back. The picture goes along a bit, so one sees that it's about to. */
export class Swipe implements Act {
  readonly isLooking = true;
  readonly cursor = "grabbing";
  readonly ghosts = [];
  private readonly surface: Surface;
  /** Where the hand went down in the window, and when. */
  private readonly from: Point;
  private readonly began = performance.now();
  /** What one saw then, and where the view was on its way to. */
  private readonly view: View;
  private readonly back: View;
  private across = 0;

  constructor(surface: Surface, from: Point) {
    const { view, goal = view } = surface;
    [this.surface, this.from, this.view, this.back] = [surface, from, view, goal];
  }
  move(at: Point): void {
    const { surface, view, from } = this;
    const [x, y] = from;
    this.across = surface.seen(at)[0] - x;
    // From the side, straight across the window is another way on the board.
    const [was, now] = [surface.flat(from), surface.flat([x + this.across * ALONG, y])];
    surface.view = {
      ...view,
      x: view.x - (now[0] - was[0]) / view.zoom,
      y: view.y - (now[1] - was[1]) / view.zoom,
    };
  }
  end(): void {
    const by = turnOf(this.across, performance.now() - this.began);
    if (by === 0) {
      this.leave();
    } else {
      this.surface.ears.turnStep?.(by);
    }
  }
  /** Nothing comes of it, so one sees what one saw before. At a step, that's what the step looks at. */
  leave(): void {
    this.surface.goTo(this.back);
    this.surface.ears.turnStep?.(0);
  }
  show(): void {
    // Nothing lies over the board for that.
  }
}
