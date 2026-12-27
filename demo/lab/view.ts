// Shows a page on the lab's own page. Each one gets a shadow root, so that no style sheet meets
// another one, and a finger can still swipe from one page to the next.
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";
import type { Code } from "./code";

const SIZE = `:host{display:block;width:var(--wide);height:var(--high)}
.qd{width:100%;height:100%}
[data-step]{cursor:pointer}`;

interface Shown {
  readonly filled: Filled;
  readonly skin: Skin;
  readonly code: Code | undefined;
}
export class View {
  /** The room that the page takes. The page in it is laid out in its own size, then made smaller. */
  readonly frame = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly root = this.host.attachShadow({ mode: "open" });
  private page: Shown | undefined;
  private playing: Playing | undefined;
  private isEngine = false;
  constructor() {
    this.frame.className = "frame";
    this.host.className = "page";
    this.frame.append(this.host);
  }
  /** What code gives to the page, or an example. */
  show(content: Filled | Code, skin: Skin): void {
    const code = "run" in content ? content : undefined;
    const next = { filled: "run" in content ? content.page() : content, skin, code };
    const { page, playing } = this;
    this.page = next;
    if (!playing || page?.skin !== skin || page.code !== code) {
      this.write(next);
    } else if (!code) {
      playing.show(next.filled);
    }
  }
  private write({ filled, skin }: Shown): void {
    const isPlaying = this.playing !== undefined;
    this.stop();
    const before = this.scrollers().map(({ scrollTop }) => scrollTop);
    const { head, body } = write(filled, skin);
    this.root.innerHTML = `${head}<style>${SIZE}</style><div class="qd">${body}</div>`;
    for (const [at, scroller] of this.scrollers().entries()) {
      scroller.scrollTop = before[at] ?? 0;
    }
    if (isPlaying) {
      this.start(this.isEngine);
    }
  }
  /** These are the classes of the boxes that do something in an example when somebody presses them. */
  mark(steps: Iterable<string>): void {
    for (const step of steps) {
      for (const element of this.root.querySelectorAll(`.${step}`)) {
        element.setAttribute("data-step", "");
      }
    }
  }
  private scrollers(): readonly Element[] {
    return [...this.root.querySelectorAll(".v,.w")];
  }
  /** From now on the engine draws it, as soon as it can, or the browser. Code runs either way. */
  start(isEngine: boolean): void {
    this.isEngine = isEngine;
    const element = this.root.querySelector<HTMLElement>(".qd");
    if (!this.page || !element) {
      return;
    }
    const { filled, skin, code } = this.page;
    if (!code && !isEngine) {
      this.stop();
    } else if (this.playing) {
      this.playing.setPlain(!isEngine);
    } else {
      const options = { skin, isPlain: !isEngine };
      this.playing = code ? code.run(element, options) : play(element, filled, options);
    }
  }
  /** The page stays, and the browser draws it. */
  stop(): void {
    this.playing?.close();
    this.playing = undefined;
  }
  size(wide: number, high: number, scale: number): void {
    const { style } = this.host;
    style.setProperty("--wide", `${wide}px`);
    style.setProperty("--high", `${high}px`);
    style.transform = scale === 1 ? "" : `scale(${scale})`;
    const [across, down] = [wide * scale, high * scale].map(evenly);
    this.frame.style.setProperty("--wide", `${across}px`);
    this.frame.style.setProperty("--high", `${down}px`);
    this.playing?.measure();
  }
  /** Calls back with the elements that a press went through, from the inside out. */
  onPress(then: (through: readonly Element[], event: MouseEvent) => void): void {
    this.root.addEventListener("click", (event) => {
      const through = event.composedPath().filter((one) => one instanceof Element);
      if (through.some(({ tagName }) => tagName === "A")) {
        event.preventDefault();
      }
      if (event instanceof MouseEvent) {
        then(through, event);
      }
    });
  }
}
/** An even number of pixels. In the middle of another even one, that begins on a whole pixel. */
const evenly = (size: number): number => Math.floor(size / 2) * 2;
