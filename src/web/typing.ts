// What somebody types. The browser has it first and shows it, then code hears of it, and after that the field says what code says. But a
// word that takes several keys, as in Japanese, belongs to whoever types it until it's whole. So does the year of a day, and a color until
// the next picture.
import { type FieldElement, isField } from "#web/focus";
import { Leaving } from "#web/leaving";
import { givenTo, spotOf } from "#web/links";
import type { Onward } from "#web/onward";
import type { Own } from "#web/own";
import type { Spot, Twin } from "#web/twin";

export { Giving } from "#web/files";

/** What this needs of the player. The hands say more about each of these. */
interface Stage {
  readonly twin: Twin;
  readonly update: () => void;
  readonly change: (spot: Spot) => void;
  readonly grow: (spot: Spot) => void;
  readonly check: (spot: Spot) => void;
  readonly ask: () => void;
}

export class Typing {
  private readonly stage: Stage;
  private readonly own: Own;
  private readonly leaving: Leaving;
  private readonly signal: AbortSignal;
  constructor(root: HTMLElement, stage: Stage, own: Own, onward: Onward, signal: AbortSignal) {
    [this.stage, this.own, this.signal] = [stage, own, signal];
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
    if (
      !isField(target) ||
      target.getAttribute("role") === "combobox" ||
      (!isDone && this.isHalf(target))
    ) {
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
    const { onType, value: known } = givenTo(stage.twin, target) ?? {};
    // Whoever takes back a part of a day that was never whole has changed nothing.
    if (value + known !== "" || !stage.twin.fields.hints.picked.has(target)) {
      // That's no press. Somebody can write an answer to an old message, and still sees that one.
      onType?.(value);
    }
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
  /** Whether somebody still types the year of a day there, or goes through a palette. Until they're done, nobody writes into it. */
  private isHalf(field: FieldElement): boolean {
    const { fields } = this.stage.twin;
    const { picked } = fields.hints;
    if (!picked.has(field)) {
      return false;
    }
    if (fields.composing !== field) {
      // Before any script came, somebody can have chosen something in several of them.
      this.finish();
    }
    const isColor = field.type === "color";
    const isHalf = isColor || picked.isHalf(field);
    fields.composing = isHalf ? field : undefined;
    if (isColor) {
      this.stage.ask();
    }
    return isHalf;
  }
  /**
   * The next picture is about to come. A palette can have said several colors since the last one, while a hand goes through it, and the last
   * of them counts. And each field shows by then what the state says, whatever somebody has typed.
   */
  settle(): void {
    const { stage } = this;
    if (stage.twin.fields.hasColor) {
      this.finish();
    }
    const { fields } = stage.twin;
    const { typed } = fields;
    if (typed) {
      if (fields.write(typed)) {
        stage.change(typed);
      }
      stage.grow(typed);
    }
  }
  /** Somebody goes on from a day or a color, so whatever stands in there counts now. A word that several keys make isn't over by that. */
  finish(): void {
    const { fields } = this.stage.twin;
    const { composing } = fields;
    if (fields.hints.picked.has(composing) && !this.signal.aborted) {
      fields.composing = undefined;
      this.type(composing, true);
      this.leaving.wait();
    }
  }
  /** Something has got the focus, or lost it. */
  focus(target: EventTarget | null, isIn: boolean): void {
    const { twin } = this.stage;
    this.leaving.hear(target, isIn);
    if (!isIn && target === twin.fields.composing) {
      // Only once the focus has arrived where it goes: code can change the whole page when it hears of that.
      setTimeout(() => this.finish());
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
