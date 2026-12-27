// What one sees on a page while everything is at rest. Nobody says before that the window is going to get another size, or
// that the keyboard of a phone comes up. So somebody has to have looked already, or one would be pushed by that.
import type { PageSize } from "#web/page-size";
import { Sight } from "#web/still";
import type { Twin } from "#web/twin";

/** So long after the last change, everything is at rest, in milliseconds. */
const SOON = 100;
export class Rest {
  private sight: Sight | undefined;
  /** Nothing has changed since somebody looked. */
  private isFresh = false;
  private soon: ReturnType<typeof setTimeout> | undefined;
  private readonly size: Pick<PageSize, "isNews">;
  constructor(size: Pick<PageSize, "isNews">) {
    this.size = size;
  }
  /** Something has changed. */
  wait(twin: Twin): void {
    this.isFresh = false;
    clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      if (this.size.isNews) {
        // Its new size has pushed everything, and nobody has seen it there yet. So what one saw before still counts.
        this.wait(twin);
        return;
      }
      this.sight = new Sight(twin);
      this.isFresh = true;
    }, SOON);
  }
  /**
   * This is scrolled elsewhere now, whoever did that. In a long list, the rows there come only after this. So somebody looks
   * once more, also when nothing has moved since the last time.
   */
  follow(twin: Twin, view: Element): void {
    if (this.sight?.twin === twin) {
      this.sight.follow(view);
    } else {
      this.sight = undefined;
    }
    this.wait(twin);
  }
  /** What one sees right now, for a change that holds on to it. So it's known here, too, when that brings one to the end. */
  look(twin: Twin): Sight {
    const { sight } = this;
    // In another size, everything is pushed already, and nobody has seen it there.
    const isKnown = this.size.isNews || (this.isFresh && sight?.isStill);
    if (sight?.twin === twin && isKnown) {
      return sight;
    }
    this.sight = new Sight(twin);
    return this.sight;
  }
  hold(twin: Twin): void {
    this.sight?.hold();
    if (this.sight?.isOut) {
      // From now on, it's something that one still sees. Lines can break elsewhere in between.
      this.sight = new Sight(twin);
    }
  }
  end(): void {
    clearTimeout(this.soon);
    [this.sight, this.isFresh] = [undefined, false];
  }
}
