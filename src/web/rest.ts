// What one sees on a page while everything is at rest. Nobody says before that the window is going to get another size, or
// that the keyboard of a phone comes up. So somebody has to have looked already, or one would be pushed by that.
import type { Stage } from "#web/hands";
import type { PageSize } from "#web/page-size";
import { Sight } from "#web/still";

/** So long after the last change, everything is at rest, in milliseconds. */
const SOON = 100;
/** The page that somebody looks at. */
export type Looking = Pick<Stage, "twin" | "atRest">;
export class Rest {
  private sight: Sight | undefined;
  /** Nothing has changed since somebody looked. */
  private isFresh = false;
  /** Somebody has looked for what is being typed right now. */
  private isTyping = false;
  private soon: ReturnType<typeof setTimeout> | undefined;
  private readonly size: Pick<PageSize, "isNews">;
  constructor(size: Pick<PageSize, "isNews">) {
    this.size = size;
  }
  /** Something has changed. */
  wait(stage: Looking): void {
    this.isFresh = false;
    clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      if (this.size.isNews) {
        // Its new size has pushed everything, and nobody has seen it there yet. So what one saw before still counts.
        this.wait(stage);
        return;
      }
      this.see(stage);
      this.isFresh = true;
    }, SOON);
  }
  /**
   * This is scrolled elsewhere now, whoever did that. In a long list, the rows there come only after this. So somebody looks
   * once more, also when nothing has moved since the last time.
   */
  follow(stage: Looking, view: Element): void {
    if (this.sight?.twin === stage.twin) {
      this.sight.follow(view);
    } else {
      this.sight = undefined;
    }
    this.wait(stage);
  }
  /** What one sees right now, for a change that holds on to it. So it's known here, too, when that brings one to the end. */
  look(stage: Looking): Sight {
    const { sight } = this;
    if (sight?.twin === stage.twin && !this.size.isNews) {
      sight.notice();
    }
    // In another size, everything is pushed already, and nobody has seen it there.
    const isKnown = this.size.isNews || (this.isFresh && sight?.isStill);
    return sight?.twin === stage.twin && isKnown ? sight : this.see(stage);
  }
  /** `typed` is the field that somebody has just made higher. */
  hold(stage: Looking, typed?: Element): void {
    this.sight?.hold({ typed });
    if (this.sight?.isOut) {
      // From now on, it's something that one still sees. Lines can break elsewhere in between.
      this.see(stage);
    }
  }
  /**
   * Somebody is about to type something, and that can make a field higher. For one thing with several lines, Safari says so
   * several times, and after the first one the field is higher already.
   */
  before(stage: Looking): void {
    if (!this.isTyping) {
      this.isTyping = true;
      this.look(stage);
      // An app can still say that nothing gets typed.
      setTimeout(() => {
        this.isTyping = false;
      });
    }
  }
  /**
   * Somebody has typed into a field that grows. When they replace all that stands there, it's empty for a moment. By that,
   * a browser can move the list above it, also when the field is as high as before.
   */
  typed(stage: Looking, field: Element, hasGrown: boolean): void {
    this.isTyping = false;
    if (hasGrown || this.sight?.isStill === false) {
      stage.atRest(() => this.hold(stage, field));
      this.wait(stage);
    }
  }
  /** Some rows can still be on their way. But where they go is certain, and that's what counts. */
  private see(stage: Looking): Sight {
    this.sight = stage.atRest(() => new Sight(stage.twin));
    return this.sight;
  }
  end(): void {
    clearTimeout(this.soon);
    [this.sight, this.isFresh] = [undefined, false];
  }
}
