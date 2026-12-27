// The place that a board has on the graphics card. A browser can take it away at any moment, and gives it back by itself.
// While nobody sees the board, it lets go of that place: a phone has only a few of them.

/** What has to happen when it's gone, once it's there again, and when this canvas never gets one again. */
interface Then {
  readonly onLost: () => void;
  readonly onBack: () => void;
  readonly onRefused: () => void;
}
export class Card {
  private readonly canvas: HTMLCanvasElement;
  private isLost = false;
  /** Nobody needs it right now. */
  private isAway = false;
  /** The way to get it back. A browser only gives that out as long as one has the place. */
  private way: WEBGL_lose_context | null = null;

  constructor(canvas: HTMLCanvasElement, { onLost, onBack, onRefused }: Then, signal: AbortSignal) {
    this.canvas = canvas;
    const lost = (event: Event): void => {
      // Without this, it wouldn't come back.
      event.preventDefault();
      this.isLost = true;
      onLost();
      if (!this.isAway) {
        // Somebody needs it again by now. A browser only listens to that after this event.
        window.setTimeout(() => this.ask());
      }
    };
    const back = (): void => {
      [this.isLost, this.way] = [false, null];
      onBack();
    };
    canvas.addEventListener("webglcontextlost", lost, { signal });
    canvas.addEventListener("webglcontextrestored", back, { signal });
    canvas.addEventListener("webglcontextcreationerror", onRefused, { signal });
  }
  /** Lets go of it. Says whether that's possible: a browser needn't have a way for that. */
  leave(): boolean {
    this.isAway = true;
    if (!this.isLost) {
      this.way = this.canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context") ?? null;
      this.way?.loseContext();
    }
    return this.way !== null;
  }
  comeBack(): void {
    this.isAway = false;
    this.ask();
  }
  private ask(): void {
    if (this.isLost && !this.isAway) {
      this.way?.restoreContext();
    }
  }
}
