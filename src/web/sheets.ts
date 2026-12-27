// The style sheets of a page. They stand in the same document as the page, or in the same shadow root,
// so there can be one page in each. A build may have put them there already.
import type { Filled } from "#draw/fill";
import { type Page, prepare } from "#engine/page";
import { inDark, inLight, type Skin } from "#skin/skin";
import { sheetsOf } from "#twin/write";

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
    made.innerHTML = sheetsOf(prepare(drawing, screen, skin), drawing);
    (home instanceof Document ? home.head : home).append(made.content);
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
  close(): void {
    for (const sheet of this.find("data-qd")) {
      sheet.remove();
    }
  }
}
