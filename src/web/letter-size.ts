// How large somebody wants all letters. They have said so once, in the settings of their browser or phone. No browser tells
// a page about that, so this looks at letters that have no size of their own.

/** So large are those as long as nobody has said anything, in pixels. All sizes of a look are meant for that. */
const USUAL = { font: "medium sans-serif", size: 16 };
/**
 * An iPhone asks once for all of its apps, and Safari only tells it in this font. Smaller than usual, no letters get there: it
 * would zoom into every field that somebody types in.
 */
const IPHONE = { font: "-apple-system-body", size: 17 };

export class LetterSize {
  /** So many times as large as usual. */
  by: number;
  /** It stands in the page, unseen, and is as wide as one of those letters is high. */
  readonly probe = document.createElement("div");
  private readonly isPhone = CSS.supports("-webkit-touch-callout", "none");
  private readonly watcher: ResizeObserver;
  /** `onChange` comes before the browser draws the page with other letters, and once in the beginning. */
  constructor(root: HTMLElement, onChange: () => void) {
    const { probe } = this;
    const { font } = this.isPhone ? IPHONE : USUAL;
    probe.style.cssText = `position:absolute;visibility:hidden;width:1em;height:0;font:${font}`;
    root.append(probe);
    this.by = this.read();
    this.watcher = new ResizeObserver(() => {
      this.by = this.read();
      onChange();
    });
    this.watcher.observe(probe);
  }
  private read(): number {
    const { size } = this.isPhone ? IPHONE : USUAL;
    const by = Number.parseFloat(getComputedStyle(this.probe).fontSize) / size;
    // Whoever has taken the page out of the document sees no letters at all.
    return by > 0 ? Math.max(by, this.isPhone ? 1 : 0) : 1;
  }
  close(): void {
    this.watcher.disconnect();
    this.probe.remove();
  }
}
