// The keyboard of a phone lies over the lower part of the window, and nobody tells the page. So while somebody
// types there, the view goes up until one sees the field, and goes back after that.
import { end } from "#board/rect";
import type { View } from "#board/view";
import type { Field } from "#web/board/field";
import type { Surface } from "#web/board/surface";

/** The room between the field and the keyboard. */
const ROOM = 14;

export class Keyboard {
  private readonly surface: Surface;
  private readonly field: Field;
  private readonly board: HTMLElement;
  /** Where the view was, once it had to go up. */
  private before: View | undefined;

  constructor(surface: Surface, field: Field, board: HTMLElement, signal: AbortSignal) {
    [this.surface, this.field, this.board] = [surface, field, board];
    for (const name of ["resize", "scroll"] as const) {
      window.visualViewport?.addEventListener(name, () => surface.ears.wake(), { signal });
    }
  }
  /** Right before a picture. */
  step(): void {
    const { surface, field } = this;
    const { view } = surface;
    const by = field.placed ? end(field.placed, 1) + ROOM - this.high : 0;
    if (by > 1) {
      this.before ??= view;
      surface.goTo({ ...view, y: view.y + by / view.zoom });
    }
  }
  /** Down to where one sees something of the board, in its own pixels. */
  private get high(): number {
    const { top, height } = this.board.getBoundingClientRect();
    const { visualViewport: seen } = window;
    return seen ? Math.min(height, seen.offsetTop + seen.height - top) : height;
  }
  /** Somebody has typed. Whoever pushes the board right now keeps it where it is. */
  goBack(): void {
    if (this.before) {
      this.surface.goTo(this.before);
      this.before = undefined;
    }
  }
}
