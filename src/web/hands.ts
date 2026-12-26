// What a person does to a page. All of it arrives at the HTML, because that lies on top: the browser finds
// out what was pressed, moves the focus, types, marks and scrolls. This file calls the function that
// code gave for it. Before the event is over, the page is right: an iPhone opens its keyboard only
// then, and a screen reader says what it finds there.
import { type Hands as Given, handsOf } from "#engine/given";
import { focusFirst, outwards } from "#web/focus";
import { goFrom, heirOf, stopAt } from "#web/rows";
import { Tops } from "#web/tops";
import type { Spot, Twin } from "#web/twin";

/** What the hands need of the player. */
export interface Stage {
  /** The page as it is now. */
  readonly twin: Twin;
  /** Brings the page in line with its state, if that has changed. */
  readonly update: () => void;
  /** Something in the part of this box looks different now. */
  readonly change: (spot: Spot) => void;
  /** Somebody holds down this box, or none. */
  readonly hold: (spot: Spot | undefined) => void;
  /** Somebody typed into this field. It may show something else now than the state says. */
  readonly check: (spot: Spot) => void;
}
const PRESSED = "button,a,[data-press]";
/** So long, a finger may be the beginning of a swipe. And so long, one sees a quick tap. */
const SOON = 80;

export class Hands {
  readonly tops: Tops;
  private readonly root: HTMLElement;
  private readonly stage: Stage;
  /** Where a finger or the mouse went down last. */
  private down: Element | null = null;
  private isDown = false;
  private soon = 0;

  constructor(root: HTMLElement, stage: Stage, signal: AbortSignal) {
    this.root = root;
    this.stage = stage;
    this.tops = new Tops(root, stage);
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      then: (event: HTMLElementEventMap[K]) => void,
    ): void => root.addEventListener(name, then, { signal });
    on("click", (event) => this.click(event));
    on("input", ({ target }) => this.type(target));
    on("keydown", (event) => this.key(event));
    on("pointerdown", (event) => this.touch(event));
    on("focusin", ({ target }) => this.focus(target, true));
    on("focusout", ({ target }) => this.focus(target, false));
    on("compositionstart", ({ target }) => {
      stage.twin.composing = target as Element;
    });
    on("compositionend", ({ target }) => {
      stage.twin.composing = undefined;
      this.type(target);
    });
    for (const name of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(name, (event) => this.letGo(event), { signal });
    }
    // When nothing has the focus, a key goes to the whole document.
    const everywhere = (event: KeyboardEvent): void => {
      if (event.target === document.body) {
        this.key(event);
      }
    };
    document.addEventListener("keydown", everywhere, { signal });
  }
  /** The box of an element. Where a field shares the rest, it stands one step inside of that. */
  private spotOf(element: Element): Spot | undefined {
    const { twin } = this.stage;
    return twin.boxAt(element) ?? twin.boxAt(element.parentElement);
  }
  /** Calls something that code gave to the box of an element, as things are right now. */
  private use(element: Element, then: (given: Given) => void): void {
    const { stage } = this;
    // Something may have come in since the last picture, and taken the box away.
    stage.update();
    const spot = this.spotOf(element);
    if (spot && element.isConnected) {
      then(handsOf(stage.twin.givenTo(spot)));
      stage.update();
    }
  }

  // --- pressing

  private click({ target, detail }: MouseEvent): void {
    const { tops, down } = this;
    this.down = null;
    if (!(target instanceof Element)) {
      return;
    }
    const front = tops.front();
    const element = target.closest(PRESSED);
    if (element && (detail === 0 || !this.isMarked(element))) {
      this.press(element);
    }
    // It may be gone by now, for instance when the same button opens and closes it.
    if (front && tops.isBeside(front, [target, down])) {
      tops.close(front);
    }
  }
  private press(element: Element): void {
    const heir = element.matches(":focus") ? heirOf(element) : undefined;
    this.tops.pressed = element;
    this.use(element, ({ onPress, onToggle, on }) =>
      onToggle ? onToggle(on !== true) : onPress?.(),
    );
    if (heir && !element.isConnected) {
      focusFirst(outwards(heir(), this.root));
    }
  }
  /** With the mouse, somebody can mark words in a row. That's no press. */
  private isMarked(element: Element): boolean {
    const home = this.root.getRootNode() as Document;
    const marked = "getSelection" in home ? home.getSelection() : document.getSelection();
    const isRow = element.matches("[data-press]");
    return isRow && marked?.isCollapsed === false && marked.containsNode(element, true);
  }

  /** While a box is held down, it looks like it. */
  private touch({ target, button, isPrimary, pointerType }: PointerEvent): void {
    const { stage } = this;
    this.down = target instanceof Element ? target : null;
    if (!isPrimary || button !== 0) {
      return;
    }
    this.isDown = true;
    clearTimeout(this.soon);
    if (pointerType === "touch") {
      this.soon = window.setTimeout(() => stage.hold(this.held()), SOON);
    } else {
      stage.hold(this.held());
    }
  }
  private held(): Spot | undefined {
    return this.stage.twin.boxAt(this.down?.closest(PRESSED));
  }
  private letGo({ type, pointerType }: PointerEvent): void {
    const { stage } = this;
    if (!this.isDown) {
      return;
    }
    this.isDown = false;
    clearTimeout(this.soon);
    if (pointerType === "touch" && type === "pointerup") {
      stage.hold(this.held());
      this.soon = window.setTimeout(() => stage.hold(undefined), SOON);
    } else {
      stage.hold(undefined);
    }
  }

  // --- the keyboard

  private type(target: EventTarget | null): void {
    if (target instanceof HTMLInputElement) {
      this.use(target, ({ onType }) => onType?.(target.value));
      const spot = this.spotOf(target);
      if (spot) {
        this.stage.check(spot);
        if (!target.matches(":focus")) {
          // The browser fills in several fields at once, and the picture shows those.
          this.stage.change(spot);
        }
      }
    }
  }
  private key(event: KeyboardEvent): void {
    const { key, target } = event;
    // It may only help to put a word together. Safari says so by a number.
    if (
      event.isComposing ||
      event.keyCode === 229 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    let isDone = false;
    if (key === "Escape") {
      isDone = this.tops.close(this.tops.front());
    } else if (target instanceof HTMLInputElement) {
      isDone = key === "Enter" && this.enter(target);
    } else if (target instanceof HTMLElement && target.matches("[data-press]")) {
      isDone = this.keyOn(target, event);
    }
    if (isDone) {
      event.preventDefault();
    }
  }
  private enter(field: HTMLInputElement): boolean {
    let isUsed = false;
    this.use(field, ({ onEnter }) => {
      isUsed = onEnter !== undefined;
      onEnter?.();
    });
    return isUsed;
  }
  /** The browser does this by itself for a button. */
  private keyOn(element: HTMLElement, { key, repeat }: KeyboardEvent): boolean {
    if (key !== "Enter" && key !== " ") {
      return goFrom(element, key);
    }
    if (!repeat) {
      element.click();
    }
    return true;
  }
  private focus(target: EventTarget | null, isIn: boolean): void {
    const { stage, tops } = this;
    if (isIn && target instanceof HTMLElement) {
      tops.pressed = undefined;
      stopAt(target);
    }
    const spot = target instanceof HTMLInputElement ? this.spotOf(target) : undefined;
    if (spot) {
      // With the focus, a field shows its words by itself.
      stage.change(spot);
    }
  }
}
