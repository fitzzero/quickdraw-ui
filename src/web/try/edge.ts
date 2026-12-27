// What stands around a page that somebody tries. At the right edge there is the way back, and what else one can see of that
// page. Below it, one reads what an arrow does that a drawing can't show by itself.
import type { Looks } from "#twin/trial";
import { focusedIn, focusFirst } from "#web/focus";

const SIGNS = {
  back: '<path d="M8.5 3.5v5h-5M13.5 3.5v5h5M8.5 18.5v-5h-5M13.5 18.5v-5h5"/>',
  looks:
    '<rect x="3" y="3.5" width="16" height="11" rx="2.5"/><path d="M6.5 18.5h.01M11 18.5h.01M15.5 18.5h.01" stroke-width="2.6"/>',
};
/** So long one can read what is said, and so long for each letter when that is more. */
const [LONG, EACH] = [3200, 60];
/** A hand that moves less than this only presses. */
const SLACK = 6;

export class Edge {
  readonly element = document.createElement("div");
  private readonly list = document.createElement("div");
  private readonly line = document.createElement("p");
  private readonly back: HTMLButtonElement;
  private readonly more: HTMLButtonElement;
  /** What stands in the list, by its words. */
  private buttons = new Map<string, HTMLButtonElement>();
  private isOpen = false;
  private timer = 0;

  /** Without a place to go back to, there is no button for that. */
  constructor(onBack: (() => void) | undefined) {
    const { element, list, line } = this;
    this.back = newButton(SIGNS.back, "Back to the drawing");
    this.more = newButton(SIGNS.looks, "What else there is to see");
    [element.className, list.className, line.className] = ["edge", "looks", "said"];
    list.hidden = true;
    line.setAttribute("role", "status");
    this.more.setAttribute("aria-expanded", "false");
    this.back.addEventListener("click", () => onBack?.());
    this.back.hidden = onBack === undefined;
    this.more.addEventListener("click", () => this.turn(!this.isOpen));
    element.append(this.back, this.more);
    slide(element);
  }
  get elements(): readonly HTMLElement[] {
    return [this.element, this.list, this.line];
  }
  /** What one can choose on this page, and what it can't show yet. */
  offer(looks: readonly Looks[], later: readonly string[]): void {
    const { list, more, buttons } = this;
    const all = new Map(
      looks.flatMap(({ name, all: some }) => some.map((one) => [`${name}: ${one.says}`, one])),
    );
    const words = [...all.keys(), ...later].join("\n");
    if (list.dataset["words"] !== words) {
      list.dataset["words"] = words;
      const focused = focusedIn(list);
      const wasIn = list.contains(focused);
      this.buttons = new Map(
        [...all].map(([key, { says }]) => [key, buttons.get(key) ?? newButton("", says)]),
      );
      list.replaceChildren(...looks.map((one) => this.groupOf(one)), ...noteOf(later));
      if (wasIn) {
        focusFirst([...(focused ? [focused] : []), more]);
      }
    }
    for (const [key, { isOn, choose }] of all) {
      const button = this.buttons.get(key) as HTMLButtonElement;
      button.setAttribute("aria-pressed", String(isOn));
      button.onclick = choose;
    }
    more.hidden = words === "";
    this.element.hidden = more.hidden && this.back.hidden;
    if (more.hidden) {
      this.turn(false);
    }
  }
  private groupOf({ name, all }: Looks): HTMLElement {
    const [group, title] = [document.createElement("div"), document.createElement("b")];
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", name);
    title.setAttribute("aria-hidden", "true");
    title.textContent = name;
    group.append(title, ...all.flatMap(({ says }) => this.buttons.get(`${name}: ${says}`) ?? []));
    return group;
  }
  private turn(isOpen: boolean): void {
    this.isOpen = isOpen;
    this.list.hidden = !isOpen;
    this.more.setAttribute("aria-expanded", String(isOpen));
  }
  /** Closes the list. Says whether it was open. */
  shut(): boolean {
    const { list, more, isOpen } = this;
    if (isOpen && list.contains(focusedIn(list))) {
      more.focus();
    }
    this.turn(false);
    return isOpen;
  }
  /** Says something for a moment. */
  say(what: string): void {
    const { line } = this;
    line.textContent = what;
    line.classList.add("on");
    clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => line.classList.remove("on"),
      Math.max(LONG, what.length * EACH),
    );
  }
  /** What was said has been read, or another press came. */
  hush(): void {
    clearTimeout(this.timer);
    this.line.classList.remove("on");
  }
  /** None of it is needed any more. */
  end(): void {
    clearTimeout(this.timer);
    for (const element of this.elements) {
      element.remove();
    }
  }
}
/** It may lie over something that one wants to press. So a hand can push it along the edge. */
function slide(element: HTMLElement): void {
  let [down, before, by] = [Number.NaN, 0, 0];
  let isPushed = false;
  element.addEventListener("pointerdown", ({ clientY, button, pointerId, target }) => {
    [down, before, isPushed] = [button === 0 ? clientY : Number.NaN, by, false];
    if (target instanceof Element) {
      // A quick hand is somewhere else with its first step. But a press still has to arrive at the button.
      target.closest("button")?.setPointerCapture(pointerId);
    }
  });
  element.addEventListener("pointermove", ({ clientY, buttons }) => {
    // A browser doesn't always say that a hand went up. One that holds down nothing pushes nothing.
    const way = buttons === 0 ? Number.NaN : clientY - down;
    isPushed ||= Math.abs(way) > SLACK;
    if (isPushed && !Number.isNaN(way)) {
      const most = ((element.offsetParent?.clientHeight ?? 0) - element.offsetHeight) / 2;
      by = Math.max(-most, Math.min(most, before + way));
      element.style.setProperty("--by", `${by}px`);
    }
  });
  const stop = (event: MouseEvent): void => {
    // The click that ends a push was no press. A finger makes none, so the next one can also be that of a key: it has no
    // detail, and it always is a press.
    if (isPushed && event.detail > 0) {
      event.stopPropagation();
    }
    isPushed = false;
  };
  element.addEventListener("click", stop, { capture: true });
  // When words of the page are selected, a browser would drag those instead. And the page keeps the focus.
  element.addEventListener("mousedown", (event) => event.preventDefault());
}
function newButton(sign: string, says: string): HTMLButtonElement {
  const button = document.createElement("button");
  [button.type, button.className] = ["button", "press"];
  if (sign === "") {
    button.textContent = says;
  } else {
    button.innerHTML = `<svg viewBox="0 0 22 22" aria-hidden="true">${sign}</svg>`;
    button.setAttribute("aria-label", says);
    button.title = says;
  }
  return button;
}
function noteOf(later: readonly string[]): readonly HTMLElement[] {
  const note = document.createElement("p");
  note.textContent = `Not shown yet. ${later.join(". ")}.`;
  return later.length === 0 ? [] : [note];
}
