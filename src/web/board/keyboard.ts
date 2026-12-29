// Keys, and where they come from. The keyboard of a phone lies over the lower part of the window, and nobody
// tells the page. So while somebody types there, the view goes up until one sees the field, and goes back after
// that. For whoever types in the bar, that one goes up.
import { end } from "#board/rect";
import type { View } from "#board/view";
import { Clipboard } from "#web/board/clipboard";
import type { Field } from "#web/board/field";
import type { Hand } from "#web/board/hand";
import { takeKey } from "#web/board/keys";
import { followAlt } from "#web/board/loose";
import type { Panel } from "#web/board/panel";
import type { Surface } from "#web/board/surface";

/** The room between the field and the keyboard. */
const ROOM = 14;

export class Keyboard {
  /** Its keys belong to the browser first. */
  readonly clipboard: Clipboard;
  private readonly surface: Surface;
  private readonly field: Field;
  private readonly hand: Hand;
  private readonly panel: Panel;
  /** While somebody walks through the drawing, all keys are for that. Says whether this was one, or nothing when nobody does. */
  walks: ((event: KeyboardEvent) => boolean | undefined) | undefined;
  private isPushing = false;
  /** Where the view was, once it had to go up. */
  private before: View | undefined;

  constructor(surface: Surface, field: Field, hand: Hand, panel: Panel, signal: AbortSignal) {
    [this.surface, this.field] = [surface, field];
    [this.hand, this.panel] = [hand, panel];
    this.clipboard = new Clipboard(surface, field, panel, signal);
    panel.board.addEventListener("keydown", (event) => this.key(event), { signal });
    // Whoever has just come has nothing in the focus yet, and can still choose a tool. An app can have such a key for
    // something else.
    window.addEventListener(
      "keydown",
      (event) => {
        const { key, ctrlKey, metaKey, altKey, defaultPrevented } = event;
        const isFree = document.activeElement === document.body && !defaultPrevented;
        const isPlain = key.length === 1 && key !== " " && !(ctrlKey || metaKey || altKey);
        if (isFree && isPlain && this.key(event)) {
          panel.board.focus({ preventScroll: true });
        }
      },
      { signal },
    );
    window.addEventListener("keyup", ({ key }) => key === " " && this.push(false), { signal });
    window.addEventListener("blur", () => this.push(false), { signal });
    followAlt(surface, signal);
    for (const name of ["resize", "scroll"] as const) {
      window.visualViewport?.addEventListener(name, () => surface.ears.wake(), { signal });
    }
  }
  /** As long as somebody holds the space, a hand pushes the board. */
  private push(isDown: boolean): void {
    if (isDown !== this.isPushing) {
      this.isPushing = isDown;
      this.hand.push(isDown);
    }
  }
  /** Says whether it was one of the board's. */
  private key(event: KeyboardEvent): boolean {
    const isOwn = this.walks?.(event) ?? (this.keyOfAny(event.key) || this.keyOfBoard(event));
    if (isOwn) {
      event.preventDefault();
    }
    return isOwn;
  }
  /** These do the same wherever somebody is. Says whether it was one of them. */
  private keyOfAny(key: string): boolean {
    const { surface, field, hand, panel } = this;
    const { bars, board } = panel;
    const { tools, act } = surface;
    const isTyping = field.isOpen || panel.focused?.matches("input, textarea") === true;
    if (key === "?" && !isTyping) {
      bars.keys.turn();
      return true;
    }
    if (key !== "Escape") {
      return false;
    }
    // One press ends one thing. What is selected stays that.
    if (act || bars.isOpen) {
      hand.cancel();
      bars.close();
      if (!panel.focused) {
        board.focus({ preventScroll: true });
      }
      return true;
    }
    if (surface.asked().length > 0 && !isTyping) {
      surface.ears.ask?.();
      return true;
    }
    if (isTyping || tools.isSelecting) {
      return false;
    }
    tools.rest();
    return true;
  }
  private keyOfBoard(event: KeyboardEvent): boolean {
    const { surface, field, panel } = this;
    const { focused, bars, board } = panel;
    const { key, ctrlKey, metaKey, altKey } = event;
    const isBoard = focused === board || !focused;
    if (key === " " && isBoard) {
      this.push(true);
      return true;
    }
    if (isBoard || ctrlKey || metaKey) {
      const hadAct = surface.act !== undefined;
      // Outside a field, WebKit would leave the page on Backspace.
      const isTaken = takeKey(event, surface, field) || (isBoard && key === "Backspace");
      if (hadAct && !surface.act) {
        this.hand.cancel();
        this.hand.turn();
      }
      return isTaken;
    }
    // With a button of a bar in the focus, Enter presses that one. But a letter is still that of a tool.
    return (
      !altKey && bars.isButton(focused) && (surface.tools.chooseBy(key) || key === "Backspace")
    );
  }
  /** Right before a picture. */
  step(): void {
    const { surface, field, panel } = this;
    const { view } = surface;
    panel.lift(panel.bars.isTyping ? panel.board.clientHeight - panel.seen : 0);
    const by = field.placed ? end(field.placed, 1) + ROOM - panel.seen : 0;
    if (by > 1) {
      this.before ??= view;
      surface.goTo({ ...view, y: view.y + by / view.zoom });
    }
  }
  /** Somebody has typed. Whoever pushes the board right now keeps it where it is. */
  goBack(): void {
    if (this.before) {
      this.surface.goTo(this.before);
      this.before = undefined;
    }
  }
}
