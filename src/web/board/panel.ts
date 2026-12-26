// The parts of a board that are HTML: the canvas, the bar, a hint, and a line for what somebody has to read.
// They stand in a shadow root of their own.
import { Bar } from "#web/board/bar";
import { STYLE } from "#web/board/style";
import { type Tint, writeTint } from "#web/board/tint";

/** So long one can read what the board says. */
const LONG = 3200;

export class Panel {
  readonly board = document.createElement("div");
  readonly canvas = document.createElement("canvas");
  /** Pictures of letters measure themselves in here. */
  readonly gauge: HTMLElement;
  readonly bar = new Bar();
  private readonly host = document.createElement("div");
  private readonly hint = document.createElement("div");
  private readonly saying = document.createElement("div");
  private timer = 0;

  constructor(root: HTMLElement, field: HTMLElement, gauge: HTMLElement) {
    this.gauge = gauge;
    const { host, board, canvas, bar, hint, saying } = this;
    host.style.cssText = "display:block;width:100%;height:100%";
    const [style, room] = [document.createElement("style"), document.createElement("div")];
    style.textContent = STYLE;
    room.className = "gauge";
    room.append(gauge);
    board.className = "board";
    // A key goes to whatever has the focus, so the board has to be able to have it.
    board.tabIndex = -1;
    canvas.setAttribute("aria-hidden", "true");
    hint.className = "hint";
    saying.className = "say";
    saying.setAttribute("role", "status");
    board.append(canvas, room, hint, field, bar.element, saying);
    host.attachShadow({ mode: "open" }).append(style, board);
    root.append(host);
  }
  paint(tint: Tint): void {
    writeTint(this.board, tint);
  }
  /** Lines in gray, in the middle of an empty board. */
  suggest(...lines: readonly string[]): void {
    const said = lines.join("\n");
    if (this.hint.dataset["said"] !== said) {
      this.hint.dataset["said"] = said;
      this.hint.replaceChildren(
        ...lines.map((line) => {
          const element = document.createElement("div");
          element.textContent = line;
          return element;
        }),
      );
    }
  }
  say(what: string): void {
    const { saying } = this;
    saying.textContent = what;
    saying.classList.add("on");
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => saying.classList.remove("on"), LONG);
  }
  close(): void {
    clearTimeout(this.timer);
    this.host.remove();
  }
}
