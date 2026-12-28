// The panel of a bar: what a box can be, what the bar has no room for, or a list of pages. It opens above the bar, near
// the thumb, or below one that stands at the top. Something else can stand above all of that, such as a field to type
// in. The bar fills it, and knows what a press on each of them does.
import type { Item } from "#web/board/bar";
import { put } from "#web/board/put";
import { EDGE, PAD } from "#web/board/style";

/** So many of them stand side by side, and each is so wide where there is room for it. */
const [ACROSS, WIDE] = [4, 84];

export class Choose {
  readonly element = document.createElement("div");
  private head: HTMLElement | undefined;

  constructor() {
    const { element } = this;
    element.className = "choose";
    element.hidden = true;
    element.setAttribute("role", "group");
    element.addEventListener("keydown", (event) => this.key(event));
  }
  /**
   * `above` is the button of the bar that it belongs to. `head` stands above the buttons in here, and `below` below them.
   * It goes no further to the right than `end`. Something else can cover the rest of the window.
   * With nothing in it, it isn't there.
   */
  show(
    says: string,
    all: readonly HTMLElement[],
    above: HTMLElement | undefined,
    { head, below, isList = false, end }: Pick<Item, "head" | "below" | "isList"> & { end: number },
  ): void {
    const { element } = this;
    const bar = element.parentElement;
    this.head = head;
    put(element, [...(head ? [head] : []), ...all, ...(below ? [below] : [])]);
    element.classList.toggle("list", isList);
    element.hidden = !element.firstChild;
    if (element.hidden || !above || !bar) {
      return;
    }
    element.setAttribute("aria-label", says);
    // Right above its button, but never out of the window.
    const first = leftOf(bar) - leftOf(bar.parentElement ?? bar);
    // While somebody types in its head, it stays as wide, however many buttons there are. In a list, words stand beside
    // each other in twos, and need twice as much room. And a row with several choices needs some of its own.
    const count = Math.max(all.length * (isList ? 2 : 1), below ? 3 : 1);
    const across = head ? ACROSS : Math.min(ACROSS, count);
    const wide = Math.min(across * WIDE + PAD * 2, end - EDGE);
    const middle = first + above.offsetLeft + above.offsetWidth / 2;
    const left = Math.max(EDGE, Math.min(middle - wide / 2, end - wide));
    Object.assign(element.style, { left: `${left - first}px`, width: `${wide}px` });
  }
  /** The arrows go from one to the next, also up and down. */
  private key(event: KeyboardEvent): void {
    const { head, element } = this;
    const all = [...element.querySelectorAll("button")];
    const at = all.findIndex((one) => one === event.target);
    const { key, ctrlKey, metaKey } = event;
    if (at < 0) {
      this.keyInHead(event, all[0]);
    } else if (key.startsWith("Arrow")) {
      event.preventDefault();
      (nextTo(all, at, key) ?? (key === "ArrowUp" ? head : undefined))?.focus();
    } else if (key.length === 1 && key !== " " && !ctrlKey && !metaKey) {
      // Whoever types a letter means the field up there.
      head?.focus();
    }
  }
  /** From there one goes down to the first one, and Enter presses that. All other keys are for the head itself. */
  private keyInHead(event: KeyboardEvent, first: HTMLElement | undefined): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      first?.focus();
    } else if (event.key === "Enter" && !event.isComposing) {
      // After that the board has the focus, and the same key must not do something there as well.
      event.preventDefault();
      event.stopPropagation();
      first?.click();
    }
  }
}
const leftOf = (element: HTMLElement): number => element.getBoundingClientRect().left;
/** The one beside this one. Up and down, it's the nearest in the row above or below, as one sees them. */
function nextTo(all: readonly HTMLElement[], at: number, key: string): HTMLElement | undefined {
  if (key === "ArrowLeft" || key === "ArrowRight") {
    return all[at + (key === "ArrowLeft" ? -1 : 1)];
  }
  const { offsetTop: top = 0, offsetLeft: left = 0 } = all[at] ?? {};
  const way = key === "ArrowDown" ? 1 : -1;
  const far = (one: HTMLElement): number => (one.offsetTop - top) * way;
  const beyond = all.filter((one) => far(one) > 0);
  const row = Math.min(...beyond.map(far));
  const beside = (one: HTMLElement): number => Math.abs(one.offsetLeft - left);
  return beyond.filter((one) => far(one) === row).sort((one, two) => beside(one) - beside(two))[0];
}
