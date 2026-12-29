// The line to the server, as far as somebody at the board has to know about it: whether they may draw, that nothing gets
// through right now, and that their page is too old for this board.
import { whyOld } from "#board/stored";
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
  /** What the app says about it. Whoever has a page that is too old may only look, whatever that is. */
  private canDraw = true;
  private wasDown = false;
  /** What the sign says about a page that is too old. */
  private wasOld: string | undefined;
  private timer = 0;

  constructor(wire: Wire, surface: Surface, panel: Panel, heard: Heard) {
    [this.surface, this.panel, this.heard] = [surface, panel, heard];
    this.leave = wire.line?.(({ isUp, canDraw }) => {
      [this.isUp, this.canDraw] = [isUp, canDraw];
      this.check();
      surface.ears.refresh();
    });
  }
  /** Whether something has changed about it. */
  check(): void {
    const { surface, panel } = this;
    const { hasCome, isOld, isWaiting } = surface.strokes;
    this.level();
    if (isOld) {
      const why = whyOld(surface.strokes.copy);
      if (this.wasOld !== why) {
        clearTimeout(this.timer);
        // It stands there until somebody does that, or until a server comes that can read the board.
        panel.keep(why);
      }
      [this.wasOld, this.wasDown] = [why, true];
      return;
    }
    this.wasOld = undefined;
    const isDown = !this.isUp || isWaiting;
    if (!hasCome || isDown === this.wasDown) {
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
  private level(): void {
    const { surface, panel } = this;
    const { hasCome, isOld } = surface.strokes;
    const canDraw = this.canDraw && !isOld;
    if (canDraw === surface.mayDraw) {
      return;
    }
    surface.let(canDraw);
    this.heard.onLevel();
    // Nobody has to hear how it begins. And where the page is too old, a sign says so.
    if (hasCome && !isOld) {
      panel.say(`You can ${canDraw ? "draw on" : "only look at"} this board now.`);
    }
  }
  close(): void {
    clearTimeout(this.timer);
    this.leave?.();
  }
}
