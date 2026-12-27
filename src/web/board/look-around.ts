// Whoever pulls something to look from another side, be it the board or the die. It turns along, and once they let go, it
// goes on into the nearest view.
import type { Point } from "#board/rect";
import { nearest, type Turn, within } from "#board/turn";
import type { Surface } from "#web/board/surface";

export class LookAround {
  private readonly surface: Surface;
  /** So many degrees for each pixel. */
  private readonly by: number;
  private from: { readonly at: Point; readonly turn: Turn } | undefined;
  /** The hand has gone further than one that only presses. */
  private isPulling = false;

  constructor(surface: Surface, by: number) {
    [this.surface, this.by] = [surface, by];
  }
  start(at: Point): void {
    [this.from, this.isPulling] = [{ at, turn: this.surface.turning.at }, false];
  }
  move([x, y]: Point, still: number): void {
    const { from, by, surface } = this;
    if (!from) {
      return;
    }
    const [across, down] = [x - from.at[0], y - from.at[1]];
    this.isPulling ||= Math.hypot(across, down) > still;
    if (this.isPulling) {
      const [above, left] = from.turn;
      surface.turnTo(within([above - down * by, left + across * by]), true);
    }
  }
  /** Says whether it was a pull at all. */
  end(): boolean {
    const { surface, from, isPulling } = this;
    this.from = undefined;
    if (from && isPulling) {
      surface.turnTo(nearest(surface.turning.at));
    }
    return from !== undefined && isPulling;
  }
}
