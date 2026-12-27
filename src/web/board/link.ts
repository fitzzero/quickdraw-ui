// The line to the server, as far as somebody at the board has to know about it: whether they may draw, and
// that nothing gets through right now.
import type { Wire } from "#board/wire";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";

/** For a moment, a line is often gone. Nobody has to hear about that. */
const LATE = 1500;

interface Heard {
  /** Somebody may only look from now on, or may draw. */
  readonly onLevel: () => void;
  /** The line is up again. */
  readonly onBack: () => void;
}
export class Link {
  private readonly surface: Surface;
  private readonly panel: Panel;
  private readonly heard: Heard;
  private readonly leave: (() => void) | undefined;
  private isUp = true;
  private wasDown = false;
  private timer = 0;

  constructor(wire: Wire, surface: Surface, panel: Panel, heard: Heard) {
    [this.surface, this.panel, this.heard] = [surface, panel, heard];
    this.leave = wire.line?.(({ isUp, canDraw }) => {
      this.isUp = isUp;
      if (canDraw !== surface.canDraw) {
        surface.let(canDraw);
        heard.onLevel();
        // Nobody has to hear how it begins.
        if (surface.strokes.hasCome) {
          panel.say(`You can ${canDraw ? "draw on" : "only look at"} this board now.`);
        }
      }
      this.check();
      surface.ears.refresh();
    });
  }
  /** Whether something has changed about it. */
  check(): void {
    const { surface, panel } = this;
    if (!surface.strokes.hasCome) {
      return;
    }
    const isDown = !this.isUp || surface.strokes.isWaiting;
    if (isDown === this.wasDown) {
      return;
    }
    this.wasDown = isDown;
    clearTimeout(this.timer);
    if (isDown) {
      this.timer = window.setTimeout(() => {
        const kept = surface.canDraw ? " What you draw is kept here." : "";
        panel.keep(`No connection.${kept}`);
      }, LATE);
    } else {
      panel.keep();
      this.heard.onBack();
    }
  }
  close(): void {
    clearTimeout(this.timer);
    this.leave?.();
  }
}
