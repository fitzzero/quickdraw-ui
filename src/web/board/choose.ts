// The panel above the bar: what a box can be, or what the bar has no room for. It opens upwards, near the thumb,
// and has a sign and a word for each thing. The bar fills it, and knows what a press on one of them does.
import { put } from "#web/board/put";
import { EDGE, PAD } from "#web/board/style";

/** So many of them stand side by side, and each is so wide where there is room for it. */
const [ACROSS, WIDE] = [4, 84];

export class Choose {
  readonly element = document.createElement("div");

  constructor() {
    const { element } = this;
    element.className = "choose";
    element.hidden = true;
    element.setAttribute("role", "group");
    element.addEventListener("keydown", (event) => this.key(event));
  }
  /** `above` is the button of the bar that it's about. */
  show(says: string, buttons: readonly HTMLElement[], above: HTMLElement): void {
    const { element } = this;
    element.setAttribute("aria-label", says);
    put(element, buttons);
    element.hidden = false;
    this.place(above, Math.min(ACROSS, buttons.length));
  }
  hide(): void {
    this.element.hidden = true;
  }
  /** Right above its button, but never out of the window. */
  private place({ offsetLeft, offsetWidth }: HTMLElement, across: number): void {
    const { element } = this;
    const bar = element.parentElement;
    const room = bar?.parentElement?.clientWidth ?? 0;
    const { offsetLeft: left = 0, offsetTop: top = 0 } = bar ?? {};
    const wide = Math.min(across * WIDE + PAD * 2, room - EDGE * 2);
    const middle = left + offsetLeft + offsetWidth / 2;
    const at = Math.max(EDGE, Math.min(middle - wide / 2, room - EDGE - wide));
    element.style.setProperty("--across", String(across));
    Object.assign(element.style, {
      ...{ left: `${at - left}px`, width: `${wide}px` },
      // With very many of them, it scrolls.
      maxHeight: `${Math.max(0, top - EDGE * 2)}px`,
    });
  }
  /** The arrows go from one to the next, also up and down. */
  private key(event: KeyboardEvent): void {
    const all = [...this.element.children] as HTMLElement[];
    const across = all.filter(({ offsetTop }) => offsetTop === all[0]?.offsetTop).length;
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across };
    const step = Object.entries(steps).find(([name]) => name === event.key)?.[1];
    if (step !== undefined) {
      event.preventDefault();
      const at = all.findIndex((one) => one === event.target);
      all[at + step]?.focus();
    }
  }
}
