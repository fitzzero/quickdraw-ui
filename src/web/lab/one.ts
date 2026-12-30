// One look of a part, as plain HTML: the browser draws the same as the engine does, and needs no canvas for it. So there can be
// as many beside each other as one likes. One reads it here, and works with it where it stands alone.
import type { Filled } from "#draw/fill";
import { prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { play, type Playing } from "#web/start";
import { Room } from "#web/try/long";

export interface Item {
  /** What stands above it. */
  readonly says: string;
  /** Where a press on it leads. */
  readonly to: string;
  readonly filled: Filled;
  /** How large it is at least, in its own pixels. */
  readonly wide: number;
  readonly high: number;
}
/** What has more in it than fits gets higher, and that can take several steps. */
const ROUNDS = 6;
/** Whatever somebody could use in there. */
const USED = "a,button,input,textarea,select,[tabindex]";

export class One {
  readonly element = document.createElement("figure");
  readonly link = document.createElement("a");
  private readonly item: Item;
  private readonly frame = document.createElement("div");
  private readonly host = document.createElement("div");
  private playing: Playing | undefined;
  private high: number;

  constructor(item: Item) {
    this.item = item;
    this.high = item.high;
    const { element, frame, host, link } = this;
    const words = document.createElement("figcaption");
    words.textContent = item.says;
    link.href = item.to;
    link.setAttribute("aria-label", item.says);
    [frame.className, host.className] = ["frame", "page"];
    frame.append(host);
    element.append(words, frame, link);
  }
  /** Draws it, unless that has happened already. */
  make(skin: Skin, scale: number): void {
    if (this.playing) {
      return;
    }
    const { filled, wide } = this.item;
    const page = document.createElement("div");
    this.host.attachShadow({ mode: "open" }).append(page);
    this.host.style.width = `${wide}px`;
    page.style.height = `${this.high}px`;
    this.playing = play(page, filled, { skin, isPlain: true });
    this.grow(page, skin);
    for (const used of page.querySelectorAll<HTMLElement>(USED)) {
      used.tabIndex = -1;
    }
    // It's a part of this page, and not what the page is about.
    const main = page.querySelector("main");
    main?.setAttribute("role", "group");
    main?.setAttribute("aria-label", this.item.says);
    this.fit(scale);
  }
  private grow(page: HTMLElement, skin: Skin): void {
    const { drawing, screen } = this.item.filled;
    const room = new Room(drawing, prepare(drawing, screen, skin), page);
    for (let k = 0; k < ROUNDS; k++) {
      const { by } = room.below;
      if (by <= 0) {
        return;
      }
      this.high = Math.ceil(this.high + by);
      page.style.height = `${this.high}px`;
    }
  }
  fit(scale: number): void {
    const { frame, host, item, high } = this;
    frame.style.width = `${item.wide * scale}px`;
    frame.style.height = `${high * scale}px`;
    host.style.transform = scale === 1 ? "" : `scale(${scale})`;
  }
  close(): void {
    this.playing?.close();
    this.element.remove();
  }
}
