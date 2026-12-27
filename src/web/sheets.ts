// The style sheets of a page. They stand in the same document as the page, or in the same shadow root,
// so there can be one page in each. A build may have put them there already.
import type { Filled } from "#draw/fill";
import { prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { sheetsOf } from "#twin/write";
export { onDensity } from "#web/density";

export class Sheets {
  private readonly home: Document | ShadowRoot;
  constructor(root: HTMLElement) {
    this.home = root.getRootNode() as Document | ShadowRoot;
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
