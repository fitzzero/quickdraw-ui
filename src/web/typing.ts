// What somebody types. The browser has it first and shows it, then code hears of it, and after that the field says what code says. But a
// word that takes several keys, as in Japanese, belongs to whoever types it until it's whole, and so does the year of a day.
import { type FieldElement, isField } from "#web/focus";
import { Leaving } from "#web/leaving";
import { givenTo, spotOf } from "#web/links";
import type { Onward } from "#web/onward";
import type { Own } from "#web/own";
import type { Spot, Twin } from "#web/twin";

/** What this needs of the player. The hands say more about each of these. */
interface Stage {
  readonly twin: Twin;
  readonly update: () => void;
  readonly change: (spot: Spot) => void;
  readonly grow: (spot: Spot) => void;
  readonly check: (spot: Spot) => void;
}

export class Typing {
  private readonly stage: Stage;
  private readonly own: Own;
  private readonly leaving: Leaving;
  constructor(root: HTMLElement, stage: Stage, own: Own, onward: Onward, signal: AbortSignal) {
    [this.stage, this.own] = [stage, own];
    this.leaving = new Leaving(root, stage, onward, (field) => this.leave(field), signal);
    for (const name of ["compositionstart", "compositionupdate"] as const) {
      const begin = ({ target }: Event): void => {
        stage.twin.fields.composing = target as Element;
      };
      root.addEventListener(name, begin, { signal });
    }
    const end = ({ target }: Event): void => {
      stage.twin.fields.composing = undefined;
      this.type(target);
      this.leaving.wait();
    };
    root.addEventListener("compositionend", end, { signal });
  }

  /** `isDone` says that nothing more comes, although it could. */
  type(target: EventTarget | null, isDone = false): void {
    if (!isField(target) || (!isDone && this.isHalf(target))) {
      return;
    }
    const { stage } = this;
    const { value } = target;
    const spot = spotOf(stage.twin, target);
    this.own.write();
    // First whatever the browser has moved for it, and then what code changes.
    if (spot) {
      stage.grow(spot);
    }
    stage.update();
    // That's no press. Somebody can write an answer to an old message, and still sees that one.
    givenTo(stage.twin, target)?.onType?.(value);
    stage.update();
    const now = spotOf(stage.twin, target);
    if (now) {
      stage.check(now);
      if (!stage.twin.fields.showsItself(target)) {
        // The browser fills in several fields at once, and the picture shows those.
        this.show(now);
      }
    }
  }
  /** Whether somebody still types the year of a day there. Until they're done, nobody writes into it. */
  private isHalf(field: FieldElement): boolean {
    const { fields } = this.stage.twin;
    const { picked } = fields.hints;
    if (!picked.has(field)) {
      return false;
    }
    const isHalf = picked.isHalf(field);
    fields.composing = isHalf ? field : undefined;
    return isHalf;
  }
  /** By now, somebody has finished what they were putting together. With a finger, no browser says so. */
  finish(): void {
    const { fields } = this.stage.twin;
    const { composing } = fields;
    fields.composing = undefined;
    if (fields.hints.picked.has(composing)) {
      this.type(composing, true);
    }
  }
  /** Something has got the focus, or lost it. */
  focus(target: EventTarget | null, isIn: boolean): void {
    const { twin } = this.stage;
    this.leaving.hear(target, isIn);
    if (!isIn && target === twin.fields.composing) {
      this.finish();
    }
    const spot = isField(target) ? spotOf(twin, target) : undefined;
    if (spot) {
      // With the focus, a field shows its words by itself.
      this.show(spot);
    }
  }
  /** Somebody has gone elsewhere with the focus. They have pressed nothing in this field for that. */
  private leave(field: FieldElement): void {
    this.stage.update();
    const { onType, onLeave } = givenTo(this.stage.twin, field) ?? {};
    if (onLeave && onType !== null) {
      this.own.press(onLeave);
    }
  }
  /** One reads something else in this field now. */
  private show(spot: Spot): void {
    const { fields } = this.stage.twin;
    fields.hints.fitOne(fields.elementAt(spot.part, spot.at));
    this.stage.change(spot);
  }
}
