// The canvas below a page, and the painter on it. A browser can refuse it at first, take it away and give it back, and until
// there is one, it draws the page itself.
import type { Program } from "#engine/shader";
import { isHidden, newPainter, type WebPainter } from "#web/painter";

export { Foreign } from "#web/foreign";
export type { WebPainter } from "#web/painter";

/** So many times it tries a fresh canvas when a busy browser refuses WebGL2 at first. */
const [TRIES, PAUSE] = [4, 250];

/** The page that is painted on it. */
export interface Model {
  /** Nobody wants a picture, only HTML. So it is once somebody else has written into that. */
  readonly isPlain: () => boolean;
  readonly program: () => Program | undefined;
  /** There's a new painter. */
  readonly begin: () => void;
  /** The painter is ready, or there is none. */
  readonly frame: () => void;
  /** What was painted is gone, and the page has to be painted once more. */
  readonly repaint: () => void;
  /** Nobody paints any more, or not yet. So the browser has to draw the page. */
  readonly pause: () => void;
}
export class Easel {
  canvas: HTMLCanvasElement;
  painter: WebPainter | undefined;
  private readonly model: Model;
  private readonly signal: AbortSignal;
  private tries = 0;
  private retry = 0;
  /** `signal` says when the page is over. */
  constructor(model: Model, signal: AbortSignal) {
    [this.model, this.signal] = [model, signal];
    this.canvas = this.newCanvas(true);
  }
  private newCanvas(isHiddenNow: boolean): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    const { signal } = this;
    canvas.setAttribute("aria-hidden", "true");
    canvas.hidden = isHiddenNow;
    canvas.addEventListener("webglcontextlost", (event) => this.lose(event), { signal });
    canvas.addEventListener("webglcontextrestored", () => this.start(), { signal });
    return canvas;
  }
  /** Begins to paint, as soon as somebody can. With `isAnew`, it tries that as often as at first. */
  start(isAnew = false): void {
    const { model } = this;
    clearTimeout(this.retry);
    this.tries = isAnew ? Math.min(1, this.tries) : this.tries;
    // Phones have room for only a few of them. Where the browser draws, nobody needs one.
    if (this.signal.aborted || this.painter || model.isPlain() || isHidden()) {
      return;
    }
    if (this.tries > 0) {
      const fresh = this.newCanvas(this.canvas.hidden === true);
      this.canvas.replaceWith(fresh);
      this.canvas = fresh;
    }
    this.painter = newPainter(this.canvas, {
      program: model.program(),
      onScreen: () => model.repaint(),
    });
    model.begin();
    if (this.painter) {
      this.tries = 0;
    } else if (this.tries < TRIES) {
      this.tries += 1;
      this.retry = window.setTimeout(() => this.start(), PAUSE * this.tries);
    }
    this.wait();
  }
  private wait(): void {
    if (this.painter && !this.painter.isReady()) {
      requestAnimationFrame(() => this.wait());
      return;
    }
    this.model.frame();
  }
  /** Paints with another program from here on. `goesOn` says that the page glides there from the one before. */
  use(program: Program | undefined, goesOn: boolean): void {
    this.painter?.use(program, goesOn);
    this.pause();
  }
  /** From here on, it also paints light and glass. */
  readonly light: WebPainter["light"] = (program) => {
    this.painter?.light(program);
    this.pause();
  };
  private pause(): void {
    if (this.painter?.isReady() === false) {
      // Until its program is, the browser draws.
      this.model.pause();
      requestAnimationFrame(() => this.wait());
    }
  }
  private lose(event: Event): void {
    // Without this, it wouldn't come back.
    event.preventDefault();
    this.painter = undefined;
    this.model.pause();
  }
  close(): void {
    clearTimeout(this.retry);
    // It may not have been ready yet, and nobody waits for it now.
    this.painter?.close();
    this.painter = undefined;
    this.canvas.remove();
  }
}
