// On paper, words are better than a picture of them, and whatever scrolls opens to its full height. After that, all of it is
// scrolled to where it was.
import type { Faces } from "#web/faces";

export class Paper {
  /** The page is on its way onto paper. */
  isNow = false;
  private scrolls: readonly (readonly [view: HTMLElement, left: number, top: number])[] = [];
  /** `turn` draws the page for paper, or for the screen again, before the browser goes on. */
  constructor(root: HTMLElement, faces: Faces, turn: () => void, signal: AbortSignal) {
    const begin = (): void => {
      if (!this.isNow) {
        const views = [...root.querySelectorAll<HTMLElement>(".v,textarea")];
        this.scrolls = views.map((view) => [view, view.scrollLeft, view.scrollTop]);
      }
      this.isNow = true;
      turn();
      faces.measure();
      turn();
    };
    const end = (): void => {
      this.isNow = false;
      turn();
      for (const [view, left, top] of this.scrolls) {
        [view.scrollLeft, view.scrollTop] = [left, top];
      }
      this.scrolls = [];
      turn();
    };
    window.addEventListener("beforeprint", begin, { signal });
    window.addEventListener("afterprint", end, { signal });
  }
}
