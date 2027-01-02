// The parts of a board that are HTML: the canvas, its bars, the upper corners, a hint, and a line for what somebody has
// to read. They stand in a shadow root of their own.
import { Question } from "#web/board/asked";
import { Bars } from "#web/board/bars";
import { Die } from "#web/board/die";
import { LAYER_STYLE } from "#web/board/layer-style";
import type { Paint } from "#web/board/paint";
import { EDGE, NARROW, STYLE, WIDE } from "#web/board/style";
import type { Asked } from "#web/board/surface";
import { writeTint } from "#web/board/tint";

/** So long one can read what the board says, and so long for each letter when it says more than that. */
const [LONG, EACH] = [3200, 60];

/** On a phone, a panel takes this share of what one sees: without a keyboard, and with one. */
const [HALF, ABOVE] = [0.46, 0.58];

/** What an app puts into the upper corners. It stands there with the board's own things, and looks like those. */
export interface Corners {
  readonly start?: HTMLElement;
  readonly end?: HTMLElement;
}
export class Panel {
  readonly board = document.createElement("div");
  readonly canvas = document.createElement("canvas");
  /** Pictures of letters measure themselves in here. */
  readonly gauge: HTMLElement;
  readonly bars: Bars;
  /** The upper corner at the right: who is here, and the way to the threads. */
  readonly corner = document.createElement("div");
  /** It begins where nothing covers the board any more. */
  private readonly room = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly hint = document.createElement("div");
  private readonly saying = document.createElement("div");
  /** The upper corner at the left. It's the app's. */
  private readonly start = document.createElement("div");
  /** The lower corner at the right. It turns the board. */
  private die: Die | undefined;
  /** What lies the highest of all that nobody types in. */
  private below: HTMLElement = this.hint;
  /** What stands at the lower edge while somebody walks through the drawing. All bars are away then. */
  private caption: HTMLElement | undefined;
  /** What stands there for as long as it's true, once the rest has been read. */
  private lasting = "";
  /** The same, but one can answer it with a press. */
  readonly question = new Question((asked) => this.ask(asked));
  private asked: Asked | undefined;
  private readonly answer = document.createElement("button");
  /** Whether somebody uses keys right now, and no hand. */
  private isByKeys = false;
  private isSaying = false;
  private timer = 0;

  constructor(
    root: HTMLElement,
    gauge: HTMLElement,
    { cover = {}, corners = {} }: { readonly cover?: { top?: number }; readonly corners?: Corners },
    onPress: ConstructorParameters<typeof Bars>[0],
  ) {
    [this.gauge, this.bars] = [gauge, new Bars(onPress)];
    const { host, board, canvas, bars, hint, saying, room, corner, start } = this;
    host.style.cssText = "display:block;position:relative;width:100%;height:100%";
    const style = document.createElement("style");
    style.textContent = STYLE + LAYER_STYLE;
    room.className = "gauge";
    room.append(gauge);
    board.className = "board";
    // A key goes to whatever has the focus, so the board has to be able to have it.
    board.tabIndex = -1;
    board.style.setProperty("--cover", `${cover.top ?? 0}px`);
    for (const name of ["keydown", "pointerdown"] as const) {
      board.addEventListener(name, () => (this.isByKeys = name === "keydown"), { capture: true });
    }
    board.addEventListener("wheel", (event) => {
      if (event.ctrlKey && event.target !== canvas && !event.defaultPrevented) {
        // Whoever zooms means the board, also above its bars. Otherwise the browser zooms the whole page.
        event.preventDefault();
        canvas.dispatchEvent(new WheelEvent("wheel", event));
      }
    });
    canvas.setAttribute("aria-hidden", "true");
    hint.className = "hint";
    saying.className = "say";
    saying.setAttribute("role", "status");
    this.answer.type = "button";
    this.answer.addEventListener("click", ({ detail }) => {
      this.asked?.onPress();
      if (detail > 0 || this.focused !== this.answer) {
        board.focus({ preventScroll: true });
      }
    });
    [corner.className, start.className] = ["corner end", "corner start"];
    for (const [place, own] of [
      [corner, corners.end],
      [start, corners.start],
    ] as const) {
      place.append(...(own ? [own] : []));
      own?.addEventListener("keydown", (event) => {
        // What somebody types in the app's own fields isn't for the board.
        if (event.target instanceof Element && event.target.matches("input, textarea, select")) {
          event.stopPropagation();
        }
      });
    }
    board.append(canvas, room, hint, start, corner, ...bars.elements, saying);
    host.attachShadow({ mode: "open" }).append(style, board);
    root.append(host);
  }
  /** What of the board has the focus, if anything has. */
  get focused(): Element | null {
    const focused = this.host.shadowRoot?.activeElement ?? null;
    return this.board.contains(focused) ? focused : null;
  }
  /**
   * How much of the board its bars cover above and below, along with the app at the upper end, or the phone. All that
   * stands there keeps clear of both. In a narrow window, `tools` is how much of that the tools take at the lower end.
   */
  get covered(): { readonly top: number; readonly bottom: number; readonly tools: number } {
    const { board, bars, room, caption } = this;
    const { clientHeight } = board;
    if (caption) {
      return { top: room.offsetTop, bottom: clientHeight - caption.offsetTop, tools: 0 };
    }
    const [tools, foot, about] = [bars.tools.element, bars.foot.element, bars.about.element];
    // There, one of these two comes in the place of the other one.
    const bottom = clientHeight - (foot.hidden ? about : foot).offsetTop;
    return this.isLow
      ? { top: room.offsetTop, bottom, tools: clientHeight - tools.offsetTop }
      : { top: tools.offsetTop + tools.offsetHeight, bottom, tools: 0 };
  }
  /** In such a window, the tools stand near the thumb and not at the top. */
  get isLow(): boolean {
    return this.board.clientWidth < WIDE;
  }
  /** Panels come from below there, because they have no room beside a page. */
  get isNarrow(): boolean {
    return this.board.clientWidth < NARROW;
  }
  /**
   * Where a panel stands that comes from below: above the tools, or above the keyboard, whichever is higher. It never
   * covers more than a part of what one sees.
   */
  get sheet(): { readonly high: number; readonly low: number } {
    const { seen, covered, board } = this;
    const { clientHeight: all } = board;
    return {
      high: Math.round(Math.min(all * HALF, seen * ABOVE)),
      low: Math.round(Math.max(covered.tools + EDGE, all - seen + EDGE)),
    };
  }
  /** Down to where one sees something of the board, in its own pixels. A phone's keyboard lies over the rest. */
  get seen(): number {
    const { top, height } = this.board.getBoundingClientRect();
    const { visualViewport: seen } = window;
    return seen ? Math.min(height, seen.offsetTop + seen.height - top) : height;
  }
  /** The left corner takes only as much of a narrow window as the right one leaves. `right` is what a panel covers. */
  fitCorners(right: number): void {
    const { style } = this.board;
    style.setProperty("--end", `${this.corner.offsetWidth}px`);
    style.setProperty("--right", `${right}px`);
  }
  /** So many pixels further up the lower bars stand, along with their panels. */
  lift(by: number): void {
    const { style } = this.board;
    const keys = `${Math.round(by)}px`;
    if (style.getPropertyValue("--keys") !== keys) {
      style.setProperty("--keys", keys);
    }
  }
  /** This lies over the board, but below the corners and the bars. The next one lies above it. */
  addBelow(element: HTMLElement): void {
    this.below.after(element);
    this.below = element;
  }
  /** Where somebody types on the board. That lies over all of the others. */
  addField(element: HTMLElement): void {
    this.start.before(element);
  }
  /** Somebody can press this. Only what the board says lies above it. */
  addAbove(element: HTMLElement): void {
    this.board.insertBefore(element, this.saying);
  }
  /** From now on, only this stands around the board. Without it, all bars are back. */
  clear(caption?: HTMLElement): void {
    this.caption = caption;
    this.board.classList.toggle("walks", caption !== undefined);
  }
  /** This lies over all of the board from now on, and nobody gets to what is below. */
  lay(element: HTMLElement): void {
    element.className = "over";
    this.board.inert = true;
    this.board.after(element);
  }
  /** One can use the board again. */
  free(): void {
    this.board.inert = false;
    this.board.focus({ preventScroll: true });
  }
  /** Nobody sees the board, because something lies over it. */
  hide(isHidden: boolean): void {
    this.board.classList.toggle("hidden", isHidden);
  }
  /** It has a corner as the others do. So the panels of the bars lie over it. */
  addDie(...how: ConstructorParameters<typeof Die>): Die {
    const die = new Die(...how);
    this.die = die;
    this.corner.after(die.element);
    return die;
  }
  paint(paint: Pick<Paint, "tint" | "isDark" | "scheme">): void {
    // Also for what lies over the board, such as a page that somebody tries.
    this.host.style.colorScheme = paint.scheme ?? "";
    writeTint(this.board, paint.tint);
    this.die?.paint(paint);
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
    this.rest();
  }
  private rest(): void {
    const { lasting, asked } = this;
    this.show(lasting === "" ? (asked?.says ?? "") : lasting, lasting === "" ? asked : undefined);
  }
  /** Says something until it isn't true any more. Then nothing comes with it. */
  keep(what = ""): void {
    this.lasting = what;
    if (!this.isSaying) {
      this.rest();
    }
  }
  /**
   * Asks something that one press answers, for as long as it's worth asking. It comes with a press, so whatever the board has
   * said before that is old by now. With keys, one can answer right away.
   */
  private ask(asked: Asked | undefined): void {
    const { says, does } = this.asked ?? {};
    this.asked = asked;
    if (asked && says === undefined) {
      this.hush();
      if (this.isByKeys) {
        this.answer.focus({ preventScroll: true });
      }
    } else if (!this.isSaying && (asked?.says !== says || asked?.does !== does)) {
      this.rest();
    }
  }
  private show(what: string, asked?: Asked): void {
    const { saying, answer } = this;
    const hadFocus = this.focused === answer;
    if (what !== "") {
      // It fades with its words, and as wide as it was.
      answer.textContent = asked?.does ?? "";
      saying.replaceChildren(what, ...(asked ? [answer] : []));
      saying.classList.toggle("asks", asked !== undefined);
    }
    saying.classList.toggle("on", what !== "");
    if (hadFocus && !asked) {
      this.board.focus({ preventScroll: true });
    }
  }
  close(): void {
    clearTimeout(this.timer);
    this.host.remove();
  }
}
