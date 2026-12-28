// On paper, words are better than a picture of them, and whatever scrolls opens to its full height. After that, all of it is
// scrolled to where it was.
import type { Faces } from "#web/faces";
import type { Sheets } from "#web/sheets";

export class Paper {
  /** The page is on its way onto paper. */
  isNow = false;
  /** Brings everything to where it was scrolled before that. */
  private scrollBack: (() => void) | undefined;
  /** `turn` draws the page for paper, or for the screen again, before the browser goes on. */
  constructor(sheets: Sheets, faces: Faces, turn: () => void, signal: AbortSignal) {
    const begin = (): void => {
      this.scrollBack ??= sheets.keepScrolled();
      this.isNow = true;
      turn();
      faces.measure();
      turn();
    };
    const end = (): void => {
      this.isNow = false;
      turn();
      this.scrollBack?.();
      this.scrollBack = undefined;
      turn();
    };
    window.addEventListener("beforeprint", begin, { signal });
    window.addEventListener("afterprint", end, { signal });
  }
}
