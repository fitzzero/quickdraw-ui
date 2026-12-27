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
  /** Something has changed. When somebody has scrolled, what they saw before that is of no use any more. */
  wait(twin: Twin, hasScrolled = false): void {
    this.isFresh = false;
    if (hasScrolled) {
      this.sight = undefined;
    }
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
  /** What one sees right now, if that is known. */
  get now(): Sight | undefined {
    return this.isFresh && this.sight?.isStill ? this.sight : undefined;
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
