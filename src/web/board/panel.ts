// The parts of a board that are HTML: the canvas, the bar, a hint, and a line for what somebody has to read.
// They stand in a shadow root of their own.
import type { Point } from "#board/rect";
import { Bar } from "#web/board/bar";
import { STYLE } from "#web/board/style";
import { type Tint, writeTint } from "#web/board/tint";

/** So long one can read what the board says, and so long for each letter when it says more than that. */
const [LONG, EACH] = [3200, 60];

export class Panel {
  readonly board = document.createElement("div");
  readonly canvas = document.createElement("canvas");
  /** One picture of the whole board, shown only on paper. */
  readonly paper = document.createElement("canvas");
  /** Pictures of letters measure themselves in here. */
  readonly gauge: HTMLElement;
  readonly bar: Bar;
  /** It begins where nothing covers the board any more. */
  private readonly room = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly hint = document.createElement("div");
  private readonly saying = document.createElement("div");
  /** What stands there for as long as it's true, once the rest has been read. */
  private lasting = "";
  private isSaying = false;
  /** It closes around a finger that waits. */
  private readonly ring = document.createElement("div");
  private timer = 0;

  constructor(
    root: HTMLElement,
    field: HTMLElement,
    gauge: HTMLElement,
    cover: number,
    onPress: ConstructorParameters<typeof Bar>[0],
  ) {
    [this.gauge, this.bar] = [gauge, new Bar(onPress)];
    const { host, board, canvas, paper, bar, hint, saying, ring, room } = this;
    host.style.cssText = "display:block;width:100%;height:100%";
    const style = document.createElement("style");
    style.textContent = STYLE;
    room.className = "gauge";
    room.append(gauge);
    board.className = "board";
    // A key goes to whatever has the focus, so the board has to be able to have it.
    board.tabIndex = -1;
    board.style.setProperty("--cover", `${cover}px`);
    canvas.setAttribute("aria-hidden", "true");
    paper.className = "paper";
    paper.setAttribute("aria-hidden", "true");
    hint.className = "hint";
    ring.className = "ring";
    ring.hidden = true;
    saying.className = "say";
    saying.setAttribute("role", "status");
    board.append(canvas, paper, room, hint, ring, field, bar.element, saying);
    host.attachShadow({ mode: "open" }).append(style, board);
    root.append(host);
  }
  /** What has the focus in here, if anything has. */
  get focused(): Element | null {
    return this.host.shadowRoot?.activeElement ?? null;
  }
  /**
   * How much of the board the bar covers, and how much the app does at the upper end, or the phone. All that
   * stands there keeps clear of both.
   */
  get covered(): { readonly top: number; readonly bottom: number } {
    const { board, bar, room } = this;
    const { offsetHeight, offsetTop } = bar.element;
    const bottom = offsetHeight === 0 ? 0 : board.clientHeight - offsetTop;
    return { top: room.offsetTop, bottom };
  }
  /** Down to where one sees something of the board, in its own pixels. A phone's keyboard lies over the rest. */
  get seen(): number {
    const { top, height } = this.board.getBoundingClientRect();
    const { visualViewport: seen } = window;
    return seen ? Math.min(height, seen.offsetTop + seen.height - top) : height;
  }
  /** So many pixels further up the bar stands, along with its panel. */
  lift(by: number): void {
    const { style } = this.board;
    const keys = `${Math.round(by)}px`;
    if (style.getPropertyValue("--keys") !== keys) {
      style.setProperty("--keys", keys);
    }
  }
  /** This lies over the board, but below everything that somebody can press. */
  addBelow(element: HTMLElement): void {
    this.board.insertBefore(element, this.ring);
  }
  /** Somebody can press this. Only what the board says lies above it. */
  addAbove(element: HTMLElement): void {
    this.board.insertBefore(element, this.saying);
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
  /** A finger waits here, and `isDone` says that it has waited long enough. */
  wait(at?: Point, isDone = false): void {
    const { ring } = this;
    ring.hidden = at === undefined;
    ring.classList.toggle("done", isDone);
    if (at) {
      ring.style.translate = `${at[0]}px ${at[1]}px`;
    }
  }
  /** Says something for a moment. */
  say(what: string): void {
    this.isSaying = true;
    this.show(what);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hush(), Math.max(LONG, what.length * EACH));
  }
  /** What it has said for a moment has been read, or isn't true any more. */
  hush(): void {
    clearTimeout(this.timer);
    this.isSaying = false;
    this.show(this.lasting);
  }
  /** Says something until it isn't true any more. Then nothing comes with it. */
  keep(what = ""): void {
    this.lasting = what;
    if (!this.isSaying) {
      this.show(what);
    }
  }
  private show(what: string): void {
    const { saying } = this;
    // It fades with its words.
    saying.textContent = what || saying.textContent;
    saying.classList.toggle("on", what !== "");
  }
  close(): void {
    clearTimeout(this.timer);
    this.host.remove();
  }
}
