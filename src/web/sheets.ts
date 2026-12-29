// The style sheets of a page. They stand in the same document as the page, or in the same shadow root,
// so there can be one page in each. A build may have put them there already.
import type { Filled } from "#draw/fill";
import { type Page, prepare } from "#engine/page";
import { inDark, inLight, type Skin } from "#skin/skin";
import { MADE, madeBy } from "#twin/made";
import { sheetHtml, sheetsOf } from "#twin/write";

/** The page that is in an element already. Before 0.3, it didn't say who has made it. */
const THERE = `:scope > [${MADE}],:scope > .b0`;

export class Sheets {
  /** Whether it's dark around the page. The sheets hold both sides of a skin, and a browser takes the one or the other. */
  readonly night = matchMedia("(prefers-color-scheme: dark)");
  private readonly root: HTMLElement;
  private readonly home: Document | ShadowRoot;
  constructor(root: HTMLElement) {
    this.root = root;
    this.home = root.getRootNode() as Document | ShadowRoot;
  }
  /** The page in the side of the skin that the browser takes right now. */
  pageIn({ drawing, screen }: Filled, skin: Skin): Page {
    return prepare(drawing, screen, this.night.matches ? inDark(skin) : inLight(skin));
  }
  /**
   * Hands on the page that somebody begins to play. One that is in the element already goes with its sheets when another
   * version of this package has made it, or for another drawing. Then all of it is written anew.
   */
  begin(page: Filled): Filled {
    const there = this.root.querySelector(THERE);
    if (there && there.getAttribute(MADE) !== madeBy(page)) {
      there.remove();
      this.close();
    }
    return page;
  }
  /** This page stays there without its code. Whoever plays it once more can go on with it. */
  end(page: Filled): void {
    this.color(true);
    this.root.querySelector(THERE)?.setAttribute(MADE, madeBy(page));
  }
  private find(what: string): NodeListOf<HTMLStyleElement> {
    return this.home.querySelectorAll<HTMLStyleElement>(`style[${what}]`);
  }
  /** Writes the sheets for a page, unless they're there. They hold both sides of the skin. */
  open({ drawing, screen }: Filled, skin: Skin): void {
    if (this.find("data-qd").length > 0) {
      return;
    }
    const { home } = this;
    const made = document.createElement("template");
    const page = prepare(drawing, screen, skin);
    made.innerHTML = sheetsOf(page, drawing, sheetHtml).join("");
    (home instanceof Document ? home.head : home).append(made.content);
  }
  /** The same page puts on another skin. */
  change(page: Filled, skin: Skin, isColored: boolean): void {
    this.close();
    this.open(page, skin);
    this.color(isColored);
  }
  /** While the engine draws, those for color are off. Without `still`, boxes would glide to their colors from nothing. */
  color(isOn: boolean): void {
    const { root } = this;
    root.classList.add("still");
    for (const sheet of this.find("data-colors")) {
      sheet.disabled = !isOn;
    }
    if (isOn) {
      // Now the browser knows how everything looks, and nothing is left to glide.
      root.getBoundingClientRect();
    }
    root.classList.remove("still");
  }
  /**
   * Whatever glides in the style sheets is there. A thing below the mouse has its place in the first picture of the engine already, and
   * its element would only follow later.
   */
  arrive(): void {
    const { root } = this;
    root.classList.add("still");
    root.getBoundingClientRect();
    root.classList.remove("still");
  }
  /**
   * On paper, every box that scrolls opens to its full height, and a browser forgets how far it was. What comes back brings all
   * of them there again.
   */
  keepScrolled(): () => void {
    const views = [...this.root.querySelectorAll<HTMLElement>(".v,.w,textarea")].map(
      (view) => [view, view.scrollLeft, view.scrollTop] as const,
    );
    return () => {
      for (const [view, left, top] of views) {
        [view.scrollLeft, view.scrollTop] = [left, top];
      }
    };
  }
  close(): void {
    for (const sheet of this.find("data-qd")) {
      sheet.remove();
    }
  }
}
