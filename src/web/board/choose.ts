// The panel above the bar: what a box can be, or what the bar has no room for. It opens upwards, near the thumb,
// and has a sign and a word for each thing. Something else can stand above those, such as a field to type in. The
// bar fills it, and knows what a press on one of them does.
import { put } from "#web/board/put";
import { EDGE, PAD } from "#web/board/style";

/** So many of them stand side by side, and each is so wide where there is room for it. */
const [ACROSS, WIDE] = [4, 84];
const STEPS: Readonly<Record<string, number>> = {
  ...{ ArrowLeft: -1, ArrowRight: 1 },
  ...{ ArrowUp: -ACROSS, ArrowDown: ACROSS },
};

export class Choose {
  readonly element = document.createElement("div");

  constructor() {
    const { element } = this;
    element.className = "choose";
    element.hidden = true;
    element.setAttribute("role", "group");
    element.addEventListener("keydown", (event) => this.key(event));
  }
  /**
   * `above` is the button of the bar that it belongs to, and `head` whatever stands above the buttons in here.
   * With nothing in it, it isn't there.
   */
  show(
    says: string,
    buttons: readonly HTMLElement[],
    above: HTMLElement | undefined,
    head?: HTMLElement,
  ): void {
    const { element } = this;
    const bar = element.parentElement;
    put(element, head ? [head, ...buttons] : buttons);
    element.hidden = !element.firstChild;
    if (element.hidden || !above || !bar) {
      return;
    }
    element.setAttribute("aria-label", says);
    // Right above its button, but never out of the window.
    const room = bar.parentElement?.clientWidth ?? 0;
    // While somebody types in its head, it stays as wide, however many buttons there are.
    const across = head ? ACROSS : Math.min(ACROSS, buttons.length);
    const wide = Math.min(across * WIDE + PAD * 2, room - EDGE * 2);
    const middle = bar.offsetLeft + above.offsetLeft + above.offsetWidth / 2;
    const left = Math.max(EDGE, Math.min(middle - wide / 2, room - EDGE - wide));
    Object.assign(element.style, {
      ...{ left: `${left - bar.offsetLeft}px`, width: `${wide}px` },
      // With very many of them, it scrolls.
      maxHeight: `${bar.offsetTop - EDGE * 2}px`,
    });
  }
  /** The arrows go from one to the next, also up and down. In the head, only the one down is for them. */
  private key(event: KeyboardEvent): void {
    const all = [...this.element.querySelectorAll<HTMLElement>(":scope > button")];
    const at = all.findIndex((one) => one === event.target);
    const step = STEPS[event.key];
    if (step !== undefined && (at >= 0 || event.key === "ArrowDown")) {
      event.preventDefault();
      all[at < 0 ? 0 : at + step]?.focus();
    }
  }
}
