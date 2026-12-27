// Keys, and where they come from. The keyboard of a phone lies over the lower part of the window, and nobody
// tells the page. So while somebody types there, the view goes up until one sees the field, and goes back after
// that. For whoever types in the bar, that one goes up.
import { end } from "#board/rect";
import type { View } from "#board/view";
import { Clipboard } from "#web/board/clipboard";
import type { Field } from "#web/board/field";
import type { Hand } from "#web/board/hand";
import { takeKey } from "#web/board/keys";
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
  /** Where the view was, once it had to go up. */
  private before: View | undefined;

  constructor(surface: Surface, field: Field, hand: Hand, panel: Panel, signal: AbortSignal) {
    [this.surface, this.field] = [surface, field];
    [this.hand, this.panel] = [hand, panel];
    this.clipboard = new Clipboard(surface, field, panel, signal);
    panel.board.addEventListener("keydown", (event) => this.key(event), { signal });
    for (const name of ["resize", "scroll"] as const) {
      window.visualViewport?.addEventListener(name, () => surface.ears.wake(), { signal });
    }
  }
  private key(event: KeyboardEvent): void {
    const { surface, field, hand, panel } = this;
    const isField =
      event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (event.key === "Backspace" && !isField) {
      // Outside a field, WebKit would leave the page on Backspace.
      event.preventDefault();
    }
    if (event.key === "Escape" && (surface.act || panel.bar.isOpen)) {
      // One press ends one thing. What is selected stays that.
      hand.cancel();
      panel.bar.close();
      if (!panel.focused) {
        panel.board.focus({ preventScroll: true });
      }
      event.preventDefault();
    } else if (panel.focused === panel.board || event.ctrlKey || event.metaKey) {
      // With a button of the bar in the focus, Enter presses that one.
      if (takeKey(event, surface, field)) {
        event.preventDefault();
      }
    }
  }
  /** Right before a picture. */
  step(): void {
    const { surface, field, panel } = this;
    const { view } = surface;
    panel.lift(panel.bar.isTyping ? panel.board.clientHeight - panel.seen : 0);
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
