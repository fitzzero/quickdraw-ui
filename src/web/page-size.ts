// How large the page is right now, how large it was in the last picture, and what it has heard of that. Nobody says before
// that a window gets another size: a browser lays the page out in it, and only the next picture tells.
import type { Point } from "#web/dressed";

export class PageSize {
  /** As the watcher has told it last, in pixels of the page. */
  wide = 0;
  high = 0;
  /** Where the page begins in the window, as it was when somebody asked for its zoom. */
  corner: Point = [0, 0];
  private readonly root: HTMLElement;
  /** The same as `now` says it, and as it was in the last frame. */
  private heard = "";
  private last = "";
  /** For which size of the screen a canvas is made. */
  private readonly fitted = new WeakMap<HTMLCanvasElement, string>();
  constructor(root: HTMLElement) {
    this.root = root;
  }
  /** Whether there is anything to see at all. */
  get isSeen(): boolean {
    return this.wide > 0 && this.high > 0;
  }
  private get now(): string {
    const { clientWidth, clientHeight } = this.root;
    return `${clientWidth} ${clientHeight}`;
  }
  /** The watcher says how large it is. */
  hear({ width, height }: Pick<DOMRectReadOnly, "width" | "height">): void {
    [this.wide, this.high] = [width, height];
    this.heard = this.now;
    this.last = this.heard;
  }
  /** The page has another size already, and the watcher only tells that with the next picture. */
  get isNews(): boolean {
    return this.heard !== this.now;
  }
  /**
   * Whether it's larger or smaller than in the last picture. The watcher comes right after a frame of the screen, and
   * knows it exactly. At any other time, it may take a while.
   */
  isOther(isFrame: boolean, isDrawn: boolean): boolean {
    const { now } = this;
    const isOther = isDrawn && this.last !== now;
    if (isFrame || !isOther) {
      this.last = now;
    }
    return isOther;
  }
  /** Makes a canvas as large as the page: one pixel for each of the screen, whatever the page is zoomed to. */
  fit(canvas: HTMLCanvasElement, scale: number): void {
    const [across, down] = [Math.round(this.wide * scale), Math.round(this.high * scale)];
    const fitted = `${across} ${down} ${scale}`;
    if (this.fitted.get(canvas) !== fitted) {
      this.fitted.set(canvas, fitted);
      [canvas.width, canvas.height] = [across, down];
      [canvas.style.width, canvas.style.height] = [`${across / scale}px`, `${down / scale}px`];
    }
  }
  /** Only a page around this one can make it bigger or smaller. A browser says that together with where it is. */
  get zoom(): number {
    const { root } = this;
    const { left, top, width } = root.getBoundingClientRect();
    this.corner = [left, top];
    const zoom = width / (this.wide || root.clientWidth || 1);
    // Everything closer is how browsers round.
    return Math.abs(zoom - 1) < 0.001 ? 1 : zoom;
  }
}
