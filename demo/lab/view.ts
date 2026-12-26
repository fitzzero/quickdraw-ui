// Shows a page on the lab's own page. Each one gets a shadow root, so that no style sheet meets
// another one, and a finger can still swipe from one page to the next.
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const SIZE = `:host{display:block;width:var(--wide);height:var(--high)}
.qd{width:100%;height:100%}
[data-step]{cursor:pointer}`;

export class View {
  /** The room that the page takes. The page in it is laid out in its own size, then made smaller. */
  readonly frame = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly root = this.host.attachShadow({ mode: "open" });
  private page: { readonly filled: Filled; readonly skin: Skin } | undefined;
  private playing: Playing | undefined;
  constructor() {
    this.frame.className = "frame";
    this.host.className = "page";
    this.frame.append(this.host);
  }
  /** `steps` are the classes of the boxes that do something when somebody presses them. */
  show(filled: Filled, skin: Skin, steps: Iterable<string> = []): void {
    if (this.playing && this.page?.skin === skin) {
      this.playing.show(filled);
    } else {
      const isEngine = this.playing !== undefined;
      this.stop();
      const before = this.scrollers().map(({ scrollTop }) => scrollTop);
      const { head, body } = write(filled, skin);
      this.root.innerHTML = `${head}<style>${SIZE}</style><div class="qd">${body}</div>`;
      for (const [at, scroller] of this.scrollers().entries()) {
        scroller.scrollTop = before[at] ?? 0;
      }
      this.page = { filled, skin };
      if (isEngine) {
        this.start();
      }
    }
    this.page = { filled, skin };
    for (const step of steps) {
      for (const element of this.root.querySelectorAll(`.${step}`)) {
        element.setAttribute("data-step", "");
      }
    }
  }
  private scrollers(): readonly Element[] {
    return [...this.root.querySelectorAll(".v")];
  }
  /** From now on the engine draws it, as soon as it can. */
  start(): void {
    const element = this.root.querySelector<HTMLElement>(".qd");
    if (this.page && element && !this.playing) {
      const { filled, skin } = this.page;
      this.playing = play(element, filled, { skin });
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
