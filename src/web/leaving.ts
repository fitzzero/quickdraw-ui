// When somebody has left a field, code can hear of it. A browser takes the focus away at the very beginning of a press, long
// before "Save" has done anything. So this waits until the press is over. When the field has gone with it, whoever has taken
// it away knows that already, and nobody has to hear it.
import { statesOf } from "#bones/tree";
import type { Cell } from "#engine/page";
import { type FieldElement, focusedIn, isField, isGone, isList, outwards } from "#web/focus";
import type { Onward } from "#web/onward";
import { isRow } from "#web/rows";
import type { Twin } from "#web/twin";

/** What can take a field away when somebody presses it. A toggle never does. */
const BUTTON = "button:not([role]),a,[data-press]";

export class Leaving {
  private readonly root: HTMLElement;
  private readonly stage: { readonly twin: Twin };
  private readonly onward: Onward;
  /** Somebody has left this field. */
  private readonly onLeave: (field: FieldElement) => void;
  /** The field that has lost the focus, until it's certain that somebody has left it. */
  private field: FieldElement | undefined;
  /** A press is going on, and a browser has moved the focus for that already. */
  private isDown = false;
  /** The button that it's on. */
  private hand: Element | null = null;
  private soon = 0;

  constructor(
    root: HTMLElement,
    stage: { readonly twin: Twin },
    onward: Onward,
    onLeave: (field: FieldElement) => void,
    signal: AbortSignal,
  ) {
    [this.root, this.stage, this.onward, this.onLeave] = [root, stage, onward, onLeave];
    const down = (event: MouseEvent): void => {
      const [target] = event.composedPath();
      // The other buttons of a mouse press nothing. And nothing goes when a browser opens its own list, but Safari never says that the
      // hand is up again.
      this.isDown = event.button === 0 && !isList(target);
      this.hand = target instanceof Element && !isList(target) ? target.closest(BUTTON) : null;
    };
    const up = (): void => {
      this.isDown = false;
      this.hand = this.field ? this.hand : null;
      this.wait();
    };
    // A finger has gone up already when a browser does all of this for it.
    window.addEventListener("mousedown", down, { signal, capture: true });
    for (const name of ["mouseup", "dragend"] as const) {
      window.addEventListener(name, up, { signal, capture: true });
    }
    signal.addEventListener("abort", () => clearTimeout(this.soon));
  }
  /**
   * Something has got the focus, or lost it. A button that is off for a moment loses it by itself, and that is nothing that
   * anybody has done.
   */
  hear(element: EventTarget | null, isIn: boolean): void {
    if (!isIn && isField(element)) {
      this.field = element;
    } else if (!isIn) {
      return;
    }
    this.wait();
  }
  /** Not before the browser has done all that goes with it. A click only comes after everything else. */
  wait(): void {
    clearTimeout(this.soon);
    if (this.field) {
      this.soon = window.setTimeout(() => this.look());
    }
  }
  private look(): void {
    const { field, hand, isDown, stage, root } = this;
    if (!field || isDown || stage.twin.fields.composing === field) {
      return;
    }
    this.hand = null;
    // Another window only borrows the focus.
    const isLeft = focusedIn(root) !== field && !isGone(field);
    if (isLeft && (this.isStillAt(field) || this.isOne(field, hand))) {
      return;
    }
    this.field = undefined;
    if (isLeft) {
      this.onLeave(field);
    }
  }
  /** Something has been opened from this field, such as a menu, or a dialog lies over it. It gets the focus back from there. */
  private isStillAt(field: Element): boolean {
    return this.onward.isFrom(field) || field.closest("[inert]") !== null;
  }
  /**
   * Whether this belongs to the field, as "Save" does: both have come with the same change, and can go again. Whoever presses
   * it isn't finished yet, because an app may ask its server first. So it's what they do next that says whether they have left.
   */
  private isOne(field: Element, other: Element | null): boolean {
    const since = this.sinceOf(field);
    return other !== null && since !== undefined && since === this.sinceOf(other);
  }
  /** With which change something has come, if it can go again. A row brings all of itself along, also what always stands in it. */
  private sinceOf(element: Element): number | undefined {
    const { twin } = this.stage;
    const around = [...outwards(element, this.root)];
    const came = around.find((one) => twin.since.has(one) || isRow(one));
    if (came && isRow(came)) {
      const { part, at = -1 } = around.map((one) => twin.boxAt(one)).find((spot) => spot) ?? {};
      return isInState(part?.list.cells ?? [], at) ? twin.since.get(came) : undefined;
    }
    return came && twin.since.get(came);
  }
}
/** Whether a box is only there in a state, or something around it is. */
function isInState(cells: readonly Cell[], at: number): boolean {
  const cell = cells[at];
  return cell !== undefined && (statesOf(cell.box).length > 0 || isInState(cells, cell.up));
}
