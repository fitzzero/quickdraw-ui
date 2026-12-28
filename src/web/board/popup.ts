// A list that opens beside something, or at the hand: what a box can be, what makes it so large, or all that one can do with
// it. It lies over everything else. While somebody only goes through it, the board can show what each of them would do.
import type { Point, Rect } from "#board/rect";
import { type Icon, iconOf } from "#web/board/icons";
import { STAYS } from "#web/board/layer-parts";
import { hasMoved } from "#web/board/mouse";
import { EDGE } from "#web/board/style";

export interface Option {
  readonly says: string;
  readonly icon?: Icon;
  /** The key that does the same. */
  readonly letter?: string;
  /** That's how it is now. Without this, it's something to do. */
  readonly isOn?: boolean;
  /** It can't be, or there is nothing to do. */
  readonly isOff?: boolean;
  /** A line above it. */
  readonly isApart?: boolean;
  /** Somebody goes over it. It's called with `false` once they have gone. */
  readonly onTry?: (isThere: boolean) => void;
  readonly onChoose: () => void;
}
export class Popup {
  readonly element = document.createElement("div");
  private options = new Map<HTMLElement, Option>();
  private tried: Option | undefined;
  /** What the mouse is over, and hasn't stayed at for long enough yet. */
  private next: Option | undefined;
  private timer = 0;
  /** Where the focus was, and whom it was opened for. */
  private before: HTMLElement | undefined;
  private owner: Element | undefined;

  constructor() {
    const { element } = this;
    element.className = "popup";
    // It has to lie over a panel that scrolls. The browser only closes it when somebody asks for that.
    element.popover = "manual";
    element.tabIndex = -1;
    element.addEventListener("keydown", (event) => this.key(event));
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("pointerdown", (event) => event.stopPropagation());
    element.addEventListener("pointermove", (event) => {
      const next = this.optionAt(event.target);
      if (hasMoved() && next !== this.next) {
        clearTimeout(this.timer);
        this.next = next;
        this.timer = window.setTimeout(() => this.go(next), STAYS);
      }
    });
    element.addEventListener("pointerleave", () => this.go(undefined));
    element.addEventListener("click", ({ target }) => this.choose(this.optionAt(target)));
  }
  get isOpen(): boolean {
    return this.options.size > 0;
  }
  /** Whether it was opened for this one. */
  isFor(owner: Element): boolean {
    return this.isOpen && this.owner === owner;
  }
  /**
   * `at` is a point of the window, or what it opens below. `isByHand` is false for a key: that one goes on in there. With
   * nothing in it, it doesn't open.
   */
  open(
    says: string,
    all: readonly Option[],
    at: Rect,
    { owner, isByHand = true }: { readonly owner?: Element; readonly isByHand?: boolean } = {},
  ): void {
    const { element } = this;
    this.close();
    if (all.length === 0) {
      return;
    }
    const { activeElement } = element.getRootNode() as ShadowRoot;
    this.before = activeElement instanceof HTMLElement ? activeElement : undefined;
    this.owner = owner;
    const isMenu = all.every(({ isOn }) => isOn === undefined);
    element.setAttribute("role", isMenu ? "menu" : "listbox");
    element.setAttribute("aria-label", says);
    this.options = new Map(all.map((one) => [newOption(one, isMenu), one]));
    element.replaceChildren(...this.options.keys());
    element.showPopover();
    this.place(at);
    if (isByHand) {
      // The arrows go through it from here on.
      element.focus({ preventScroll: true });
    } else {
      this.focus([...this.options].find(([, { isOn }]) => isOn)?.[0] ?? this.all[0]);
    }
  }
  /** Says whether it was open. Whoever has come with keys is where they were. */
  close(): boolean {
    const { element, isOpen, before } = this;
    if (!isOpen) {
      return false;
    }
    this.go(undefined);
    const hadFocus = element.matches(":focus-within");
    this.options.clear();
    element.hidePopover();
    if (hadFocus) {
      before?.focus({ preventScroll: true });
    }
    return true;
  }
  /** Below that and as wide at least, or above it where there is no room. Never out of the window. */
  private place({ x, y, wide, high }: Rect): void {
    const { element } = this;
    element.style.minWidth = `${wide}px`;
    const { offsetWidth, offsetHeight } = element;
    const left = Math.max(EDGE, Math.min(x, window.innerWidth - offsetWidth - EDGE));
    const below = y + high + 4;
    const isBelow = below + offsetHeight <= window.innerHeight - EDGE;
    const above = high > 0 ? y - 4 - offsetHeight : window.innerHeight - EDGE - offsetHeight;
    const top = isBelow ? below : Math.max(EDGE, above);
    Object.assign(element.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
  }
  private get all(): readonly HTMLElement[] {
    return [...this.options.keys()];
  }
  private optionAt(target: EventTarget | null): Option | undefined {
    const line = target instanceof Element ? target.closest("button") : null;
    return line ? this.options.get(line) : undefined;
  }
  /** The board shows what this one would do, and nothing any more of the last one. */
  private go(option: Option | undefined): void {
    clearTimeout(this.timer);
    this.next = option;
    if (option !== this.tried) {
      this.tried?.onTry?.(false);
      this.tried = option?.isOff ? undefined : option;
      this.tried?.onTry?.(true);
    }
  }
  private choose(option: Option | undefined): void {
    if (option && !option.isOff) {
      this.close();
      option.onChoose();
    }
  }
  private focus(line: HTMLElement | undefined): void {
    line?.focus({ preventScroll: true });
    line?.scrollIntoView({ block: "nearest" });
    this.go(line && this.options.get(line));
  }
  private key(event: KeyboardEvent): void {
    const { all } = this;
    const last = all.length - 1;
    const k = all.findIndex((one) => one === event.target);
    // The arrows go around in a circle. Whoever hasn't been at a line yet begins at one of its ends.
    const [up, down] = [k > 0 ? k - 1 : last, k < last ? k + 1 : 0];
    const to = { ArrowDown: down, ArrowUp: up, Home: 0, End: last }[event.key];
    if (to !== undefined) {
      this.focus(all[to]);
    } else if (event.key === "Escape" || event.key === "Tab") {
      this.close();
    } else if (event.key.length === 1 && event.key !== " ") {
      // Whoever types a letter goes to the next one that begins with that.
      const begins = (one: HTMLElement): boolean =>
        this.options.get(one)?.says.toLowerCase().startsWith(event.key.toLowerCase()) === true;
      this.focus([...all.slice(k + 1), ...all.slice(0, k + 1)].find(begins) ?? all[k]);
    } else {
      // Enter and the space press the button that has the focus.
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
}
/** Where an element is in the window. */
export function rectOf(element: Element): Rect {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, wide: width, high: height };
}
/** A point, for whoever opens it at the hand. */
export const rectAt = ([x, y]: Point): Rect => ({ x, y, wide: 0, high: 0 });

function newOption(
  { says, icon, letter = "", isOn, isOff = false, isApart = false }: Option,
  isMenu: boolean,
): HTMLButtonElement {
  const line = document.createElement("button");
  line.type = "button";
  line.tabIndex = -1;
  line.innerHTML = `${icon === undefined ? "" : iconOf(icon)}<span></span><kbd></kbd>`;
  const [words, key] = [line.querySelector("span"), line.querySelector("kbd")];
  words?.append(says);
  key?.append(letter);
  line.classList.toggle("apart", isApart);
  line.setAttribute("role", isMenu ? "menuitem" : "option");
  line.setAttribute("aria-label", says);
  line.setAttribute("aria-disabled", String(isOff));
  if (!isMenu) {
    line.setAttribute("aria-selected", String(isOn === true));
  }
  return line;
}
