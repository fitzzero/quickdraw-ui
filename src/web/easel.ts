// The canvas below a page, and the painter on it. All that draws comes with a script of its own, behind the page (engine.ts). And a
// browser can refuse a painter at first, take it away and give it back. Until there is one, it draws the page itself.
import type { Program } from "#engine/shader";
import type * as Engine from "#web/engine";
import type { WebPainter } from "#web/painter";

export { Foreign } from "#web/foreign";
export type { WebPainter } from "#web/painter";

/** So many times it tries once more: for a script that hasn't come, and on a fresh canvas when a busy browser refuses WebGL2. */
const [TRIES, PAUSE] = [4, 250];

/** All that draws, for every page in here, once it has come. */
let engine: typeof Engine | undefined;
let coming: Promise<typeof Engine | undefined> | undefined;
/**
 * However many ask for it, it's loaded once: Safari would do so for each of them. When it fails, whoever asks next tries again.
 * With Vite, an app can keep that failure to itself. Then nothing comes, and nobody says why.
 */
async function fetchEngine(): Promise<void> {
  coming ??= import("#web/engine");
  try {
    engine = await coming;
  } finally {
    coming = undefined;
  }
}

/** Somebody can read already that it hasn't come. That's one line, for however many pages and however often they ask. */
let isTold = false;
/** The page works without it, so it's no error. But one doesn't see there that something is missing, and nobody else would say so. */
function tell(why: unknown = ""): void {
  if (!isTold) {
    isTold = true;
    // oxlint-disable-next-line no-console -- That's where somebody looks who wonders why nothing glides.
    console.warn(
      `quickdraw-ui: the script that draws hasn't come. The page works on as HTML, and asks again as soon as the browser is online or somebody comes back to this tab. ${String(why)}`,
    );
  }
}

/** The page that is painted on it. */
export interface Model {
  /** Nobody wants a picture, only HTML. So it is in somebody's own colors, and once somebody else has written into the page. */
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
    // What hasn't come by now gets another chance. Nothing waits for that, and once it's there, nobody asks any more.
    window.addEventListener("online", () => this.start(true), { signal });
    const again = (): void => {
      if (!engine && !document.hidden) {
        this.start();
      }
    };
    document.addEventListener("visibilitychange", again, { signal });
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
  /**
   * All that draws is on its way from here on. The browser shows the HTML first, so nobody waits for that to see words. Once it has,
   * `then` gets called, and somebody paints as soon as they can.
   */
  prepare(then: () => void): void {
    if (!engine && !this.model.isPlain()) {
      // When it doesn't come, `start` hears of that as well.
      fetchEngine().catch(() => undefined);
    }
    requestAnimationFrame(() =>
      setTimeout(() => {
        then();
        this.start();
      }),
    );
  }
  /** Begins to paint, as soon as somebody can. With `isAnew`, it tries that as often as at first. */
  start(isAnew = false): void {
    const { model } = this;
    clearTimeout(this.retry);
    this.tries = isAnew ? Math.min(1, this.tries) : this.tries;
    // Phones have room for only a few of them. Where the browser draws, nobody needs one.
    if (this.signal.aborted || this.painter || model.isPlain()) {
      return;
    }
    if (!engine) {
      void this.fetch();
      return;
    }
    if (engine.isHidden()) {
      return;
    }
    if (this.tries > 0) {
      const fresh = this.newCanvas(this.canvas.hidden === true);
      this.canvas.replaceWith(fresh);
      this.canvas = fresh;
    }
    this.painter = engine.newPainter(this.canvas, {
      program: model.program(),
      onScreen: () => model.repaint(),
    });
    model.begin();
    if (this.painter) {
      this.tries = 0;
    } else {
      this.tryAgain();
    }
    this.wait();
  }
  /** Waits for all that draws, and begins then. When it doesn't come, the page stays as the browser draws it. */
  private async fetch(): Promise<void> {
    let why: unknown;
    try {
      await fetchEngine();
    } catch (error) {
      why = error;
    }
    if (engine) {
      this.tries = 0;
      this.start();
    } else if (!this.tryAgain() && !this.signal.aborted) {
      tell(why);
    }
  }
  /** What has failed can go well in a moment. Says whether somebody still tries that. */
  private tryAgain(): boolean {
    if (this.tries >= TRIES) {
      return false;
    }
    this.tries += 1;
    clearTimeout(this.retry);
    this.retry = window.setTimeout(() => this.start(), PAUSE * this.tries);
    return true;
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
  /** One picture after the other, of this page. Only a painter wants one, so all that draws is there by then. */
  newPicture(...of: ConstructorParameters<typeof Engine.Picture>): Engine.Picture {
    return new (engine as typeof Engine).Picture(...of);
  }
  close(): void {
    clearTimeout(this.retry);
    // It may not have been ready yet, and nobody waits for it now.
    this.painter?.close();
    this.painter = undefined;
    this.canvas.remove();
  }
}
