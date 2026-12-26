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
  /** `above` is the button of the bar that it belongs to. With nothing in it, it isn't there. */
  show(says: string, buttons: readonly HTMLElement[], above: HTMLElement | undefined): void {
    const { element } = this;
    const bar = element.parentElement;
    put(element, buttons);
    element.hidden = buttons.length === 0;
    if (element.hidden || !above || !bar) {
      return;
    }
    element.setAttribute("aria-label", says);
    // Right above its button, but never out of the window.
    const room = bar.parentElement?.clientWidth ?? 0;
    const wide = Math.min(Math.min(ACROSS, buttons.length) * WIDE + PAD * 2, room - EDGE * 2);
    const middle = bar.offsetLeft + above.offsetLeft + above.offsetWidth / 2;
    const left = Math.max(EDGE, Math.min(middle - wide / 2, room - EDGE - wide));
    Object.assign(element.style, {
      ...{ left: `${left - bar.offsetLeft}px`, width: `${wide}px` },
      // With very many of them, it scrolls.
      maxHeight: `${bar.offsetTop - EDGE * 2}px`,
    });
  }
  /** The arrows go from one to the next, also up and down. */
  private key(event: KeyboardEvent): void {
    const all = [...this.element.children] as HTMLElement[];
    const across = all.filter(({ offsetTop }) => offsetTop === all[0]?.offsetTop).length;
    const steps: Readonly<Record<string, number>> = {
      ...{ ArrowLeft: -1, ArrowRight: 1 },
      ...{ ArrowUp: -across, ArrowDown: across },
    };
    const step = steps[event.key];
    if (step !== undefined) {
      event.preventDefault();
      all[all.findIndex((one) => one === event.target) + step]?.focus();
    }
  }
}
