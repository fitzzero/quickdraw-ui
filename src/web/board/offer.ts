// What a press on the line beside a box would do. The line says it at once. When the mouse rests there for a moment, the page
// shows it, too. So nothing moves for a mouse that only passes by.
import { changesFor } from "#board/adjust";
import type { Rule } from "#web/board/act";
import { changed, Preview } from "#web/board/preview";
import type { Surface } from "#web/board/surface";

/** So long, in milliseconds. */
const MOMENT = 180;

export class Offer {
  private readonly surface: Surface;
  private timer = 0;
  private shown: Preview | undefined;
  constructor(surface: Surface) {
    this.surface = surface;
  }
  /** The mouse is on this line now, or on none. */
  show(rule: Rule | undefined): void {
    const { surface } = this;
    const { path, to } = surface.rule ?? {};
    if (rule?.path !== path || rule?.to !== to) {
      this.forget();
      surface.rule = rule;
      if (rule) {
        this.timer = window.setTimeout(() => this.look(rule), MOMENT);
      }
      surface.ears.wake();
    }
  }
  /** Nothing comes of it. */
  forget(): void {
    const { surface, shown } = this;
    clearTimeout(this.timer);
    if (shown && surface.plan === shown) {
      surface.plan = undefined;
    }
    [this.shown, surface.rule] = [undefined, undefined];
  }
  private look({ path, way, to }: Rule): void {
    const { surface } = this;
    const { picked = "" } = surface;
    const sheet = surface.sheetNamed(picked.split(".")[0]);
    const changes = sheet ? changesFor(sheet.laid, path, { do: "size", way, to }) : [];
    if (sheet && changes.length > 0 && !surface.showing) {
      this.shown = new Preview(changed([sheet], changes, picked), surface, [sheet]);
      surface.plan = this.shown;
      surface.ears.wake();
    }
  }
  /** Somebody presses there. */
  take({ path, way, to }: Rule): void {
    const { surface } = this;
    this.forget();
    const laid = surface.sheetNamed(path.split(".")[0])?.laid;
    const changes = laid ? changesFor(laid, path, { do: "size", way, to }) : [];
    if (changes.length > 0) {
      surface.make(changes);
    }
  }
}
