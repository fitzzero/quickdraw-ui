// Shows a written page on the lab's own page. Each one gets a shadow root, so that no style sheet
// meets another one, and a finger can still swipe from one page to the next.
import type { Written } from "@fitzzero/quickdraw-ui/twin";

const SIZE = `:host{display:block;width:var(--wide);height:var(--high)}
.qd{width:100%;height:100%}
[data-step]{cursor:pointer}`;

export class View {
  /** The room that the page takes. The page in it is laid out in its own size, then made smaller. */
  readonly frame = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly root = this.host.attachShadow({ mode: "open" });
  constructor() {
    this.frame.className = "frame";
    this.host.className = "page";
    this.frame.append(this.host);
  }
  /** `steps` are the classes of the boxes that do something when somebody presses them. */
  show({ head, body }: Written, steps: Iterable<string> = []): void {
    const before = this.scrollers().map(({ scrollTop }) => scrollTop);
    this.root.innerHTML = `${head}<style>${SIZE}</style><div class="qd">${body}</div>`;
    for (const [at, scroller] of this.scrollers().entries()) {
      scroller.scrollTop = before[at] ?? 0;
    }
    for (const step of steps) {
      for (const element of this.root.querySelectorAll(`.${step}`)) {
        element.setAttribute("data-step", "");
      }
    }
  }
  private scrollers(): readonly Element[] {
    return [...this.root.querySelectorAll(".v")];
  }
  size(wide: number, high: number, scale: number): void {
    const { style } = this.host;
    style.setProperty("--wide", `${wide}px`);
    style.setProperty("--high", `${high}px`);
    style.transform = scale === 1 ? "" : `scale(${scale})`;
    this.frame.style.setProperty("--wide", `${wide * scale}px`);
    this.frame.style.setProperty("--high", `${high * scale}px`);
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
