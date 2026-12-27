// A hand turns the board, to look at it from another side. With one finger, or with a mouse that selects.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { LookAround } from "#web/board/look-around";
import type { Surface } from "#web/board/surface";

/** So many degrees for each pixel. The die is small, so it turns faster. */
const PULL = 0.25;

export class Swing implements Act {
  readonly isLooking = true;
  readonly cursor = "grabbing";
  readonly ghosts = [];
  private readonly surface: Surface;
  private readonly around: LookAround;
  /** The hand went down at this point of the window. */
  constructor(surface: Surface, from: Point) {
    [this.surface, this.around] = [surface, new LookAround(surface, PULL)];
    this.around.start(from);
  }
  /** It's about where the hand is in the window, whatever lies there by now. */
  move(at: Point): void {
    this.around.move(this.surface.seen(at), 0);
  }
  end(): void {
    this.around.end();
  }
  /** The board never rests between two views. */
  leave(): void {
    this.around.end();
  }
  show(): void {
    // Nothing lies over the board for that.
  }
}
