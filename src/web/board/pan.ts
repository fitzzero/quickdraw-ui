// A hand pushes the board. The point below it stays below it.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import type { Surface } from "#web/board/surface";

export { Swipe } from "#web/board/swipe";

export class Pan implements Act {
  readonly isLooking = true;
  readonly cursor = "grabbing";
  readonly ghosts = [];
  private readonly surface: Surface;
  private readonly from: Point;
  constructor(surface: Surface, from: Point) {
    [this.surface, this.from] = [surface, from];
  }
  move([x, y]: Point): void {
    const { surface, from } = this;
    const { view } = surface;
    surface.view = { ...view, x: view.x + from[0] - x, y: view.y + from[1] - y };
  }
  end(): void {
    // The view stays where the hand left it.
  }
  show(): void {
    // Nothing lies over the board for that.
  }
}
