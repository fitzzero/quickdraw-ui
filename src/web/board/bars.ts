// The three bars of a board, and where they stand: the tools at the top, or near the thumb where there is little room,
// what is about the whole board at the lower left, and what is about the selection right beside that.
import type { Rect } from "#board/rect";
import { end } from "#board/rect";
import type { Pane } from "#board/view";
import { AllKeys } from "#web/board/all-keys";
import { Bar, type Groups } from "#web/board/bar";
import type { Icon } from "#web/board/icons";
import { Popup } from "#web/board/popup";
import { EDGE, PAD, WIDE } from "#web/board/style";
import { LINE } from "#web/board/titles";
import type { Hint } from "#web/board/tools";

/** So large is the button of a tool: for a mouse, and in a narrow window for a thumb. */
const [BUTTON, THUMB] = [38, 44];
/** So far from what is selected its bar stands. */
const OUT = 14;

/** What each of them shows right now. */
export interface Shown {
  readonly tools: Groups;
  /** These two aren't always there. */
  readonly foot: Groups | undefined;
  readonly about: Groups | undefined;
  /** What the chosen tool does, and what else one can do right now. */
  readonly hints: readonly Hint[];
}
export class Bars {
  readonly tools: Bar;
  readonly foot: Bar;
  readonly about: Bar;
  readonly keys = new AllKeys();
  /** A list that opens anywhere, such as at the hand. */
  readonly popup = new Popup();
  /** One line that says what the chosen tool does. */
  readonly tip = document.createElement("div");
  private stands = "";

  /** `isByHand` is false for a key: whoever came to a button with those wants to stay there. */
  constructor(onPress: (press: () => void, isByHand: boolean) => void) {
    this.tools = new Bar({ says: "Tools", className: "tools" }, onPress);
    this.foot = new Bar({ says: "Board", className: "foot" }, onPress);
    this.about = new Bar({ says: "Selected", className: "about" }, onPress);
    this.about.element.hidden = true;
    this.tip.className = "tip";
    this.tip.setAttribute("role", "status");
  }
  private get all(): readonly Bar[] {
    return [this.tools, this.foot, this.about];
  }
  get elements(): readonly HTMLElement[] {
    const { tip, keys, popup, all } = this;
    return [tip, ...all.map(({ element }) => element), keys.element, popup.element];
  }
  show({ tools, foot, about, hints }: Shown): void {
    this.tools.show(tools);
    for (const [bar, groups] of [
      [this.foot, foot],
      [this.about, about],
    ] as const) {
      bar.element.hidden = groups === undefined;
      if (groups) {
        bar.show(groups);
      } else {
        bar.close();
      }
    }
    this.explain(hints);
  }
  private explain(hints: readonly Hint[]): void {
    const { tip } = this;
    const said = hints.join();
    if (tip.dataset["said"] !== said) {
      tip.dataset["said"] = said;
      tip.replaceChildren(
        ...hints.map(([does, comes]) => {
          const [hint, key] = [document.createElement("span"), document.createElement("kbd")];
          key.textContent = does;
          hint.append(key, ` ${comes}`);
          return hint;
        }),
      );
    }
  }
  /** So many buttons there is room for in the bar of the tools. */
  static countIn(wide: number): number {
    const isNarrow = wide < WIDE;
    const lines = 26;
    return Math.floor((wide - EDGE * 2 - PAD * 2 - lines) / (isNarrow ? THUMB : BUTTON));
  }
  /**
   * `right` is how much of the window is covered there. What is about the selection stays beside that, also when it needs
   * fewer buttons then, and so does every panel.
   */
  fit(wide: number, right: number): void {
    const free = wide - right - EDGE;
    for (const bar of [this.tools, this.foot]) {
      bar.fit(wide - EDGE * 2, free);
    }
    this.about.fit(free - EDGE, free);
  }
  /**
   * Brings the bar of what is selected to that, before each picture. `rect` is where one sees it in the window. `lines`
   * is what one can press right above it, from the inside out, and the bar never lies over that.
   */
  place(rect: Rect | undefined, lines: readonly Rect[], pane: Pane): void {
    const { element } = this.about;
    element.classList.toggle("away", rect === undefined);
    if (!rect || element.hidden || pane.wide < WIDE) {
      this.put("", "");
      return;
    }
    const { offsetWidth: wide, offsetHeight: high } = element;
    const { offsetLeft, offsetTop, offsetWidth } = this.foot.element;
    const above = lines.reduce(
      (y, line) => (y < end(line, 1) && y + high > line.y ? line.y - OUT - high : y),
      rect.y - OUT - high,
    );
    const below = end(rect, 1) + OUT;
    // Nor does it lie over the line about the tool, as long as that says something.
    const top = Math.max(pane.top - LINE, this.tip.offsetTop + this.tip.offsetHeight);
    const isAbove = above >= top;
    const isBelow = below <= pane.high - pane.bottom - high;
    const last = pane.wide - (pane.right ?? 0) - EDGE - wide;
    const beside = offsetLeft + offsetWidth + EDGE;
    // Where there is no room for it at the box, it stands beside the foot. No page is down there that one has gone to. And
    // where something covers that place, it stands above the foot.
    const [y, from, to] = isAbove
      ? [above, EDGE, last]
      : isBelow
        ? [below, EDGE, last]
        : beside <= last
          ? [offsetTop, beside, last]
          : [offsetTop - EDGE - high, offsetLeft, offsetLeft];
    const x = Math.max(from, Math.min(rect.x + rect.wide / 2 - wide / 2, to));
    // Its panel opens to where there is more room.
    const isDown = y < pane.high / 2;
    element.classList.toggle("down", isDown);
    const off = Math.round(isDown ? y : pane.high - y - high);
    this.put(`translate(${Math.round(x)}px, ${Math.round(y)}px)`, `${off}px`);
  }
  /** `off` is how far it stands from that edge of the window. */
  private put(transform: string, off: string): void {
    if (transform !== this.stands) {
      this.stands = transform;
      const { style } = this.about.element;
      style.transform = transform;
      style.setProperty("--off", off);
    }
  }

  // --- their panels

  get isOpen(): boolean {
    return this.keys.isOpen || this.popup.isOpen || this.all.some(({ isOpen }) => isOpen);
  }
  /** One of their buttons, and nothing in a panel. */
  isButton(element: Element | null): boolean {
    return element !== null && element.closest(".bar .part") !== null;
  }
  /** Somebody types in one of them. */
  get isTyping(): boolean {
    return this.all.some(({ isTyping }) => isTyping);
  }
  close(): void {
    this.keys.close();
    this.popup.close();
    this.all.forEach((bar) => bar.close());
  }
  /** Opens the panel of this button, or closes it. That's for a key of the board. */
  turn(icon: Icon): void {
    this.foot.turn(icon);
  }
}
