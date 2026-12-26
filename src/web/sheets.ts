// The style sheets of a page. They stand in the same document as the page, or in the same shadow root,
// so there can be one page in each. A build may have put them there already.
import type { Tree } from "#bones/tree";
import type { Page } from "#engine/page";
import { sheetsOf } from "#twin/write";

export class Sheets {
  private readonly home: Document | ShadowRoot;
  constructor(root: HTMLElement) {
    this.home = root.getRootNode() as Document | ShadowRoot;
  }
  private find(what: string): NodeListOf<HTMLStyleElement> {
    return this.home.querySelectorAll<HTMLStyleElement>(`style[${what}]`);
  }
  /** Writes the sheets for a page, unless they're there. */
  open(page: Page, drawing: Tree): void {
    if (this.find("data-qd").length === 0) {
      const { home } = this;
      const place = home instanceof Document ? home.head : home;
      const made = document.createElement("template");
      made.innerHTML = sheetsOf(page, drawing);
      place.append(made.content);
    }
  }
  /** While the engine draws, those for color are off. */
  color(isOn: boolean): void {
    for (const sheet of this.find("data-colors")) {
      sheet.disabled = !isOn;
    }
  }
  close(): void {
    for (const sheet of this.find("data-qd")) {
      sheet.remove();
    }
  }
}
