// What a page can do without for a moment, because a browser takes longer for it than for everything else: the options in sixty closed
// lists, or what is behind each of sixty days. It comes before somebody can use it, and by itself once the page is there, for whoever reads
// all that is on it.

/** With any of this, somebody may use it. */
const COMES = ["pointerover", "pointerdown", "focus"] as const;
/** So long after a page or a row has come, one sees it, in milliseconds. */
export const SOON = 200;
/** And so long, all that waits for that may take at once. */
const MOST = 4;

export class Waiting<One extends HTMLElement> {
  private readonly all = new Set<One>();
  private readonly complete: (one: One) => void;
  private timer = 0;
  constructor(complete: (one: One) => void) {
    this.complete = complete;
  }

  has(one: One): boolean {
    return this.all.has(one);
  }
  /** Something is still missing in this one. */
  add(one: One): void {
    this.all.add(one);
    for (const name of COMES) {
      one.addEventListener(name, () => this.end(one), { once: true });
    }
    // As long as more of them come, somebody scrolls through a long list.
    this.wait(SOON);
  }
  /** It comes right now, if it isn't there yet. */
  end(one: One): void {
    if (this.all.delete(one)) {
      this.complete(one);
    }
  }
  private wait(time: number): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.bring(), time);
  }
  /** A few at a time. So nobody who does something meanwhile has to wait for them. */
  private bring(): void {
    const from = performance.now();
    for (const one of this.all) {
      if (performance.now() - from > MOST) {
        this.wait(MOST * 4);
        return;
      }
      this.end(one);
    }
  }
}
