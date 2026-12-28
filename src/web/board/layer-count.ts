// How many lines a field has, as one reads and changes it in the editor: a number, and a switch before it. With that on, the
// field has one line at first, and gets more while somebody writes: "up to" so many.
import type { LinesNow } from "#board/about";
import type { Lines } from "#bones/tree";
import { ChipsPart } from "#web/board/layer-chips";
import type { FieldPart } from "#web/board/layer-field";
import { make, type Wants } from "#web/board/layer-parts";
import { StepsPart } from "#web/board/layer-steps";

/** So many lines a field grows up to when nobody has said how many it should be. */
const USUAL = 5;

export class CountPart {
  readonly element: HTMLElement;
  private readonly number: StepsPart;
  private readonly grows: ChipsPart<"grows">;
  private now: LinesNow = { count: 1, grows: false };

  constructor({ onTry, onSet }: Wants<Lines>) {
    const own = (count: number): Lines => (this.now.grows ? { upTo: count } : count);
    this.number = new StepsPart("Lines", [1, 1], {
      onTry: (count) => onTry(count === undefined ? undefined : own(count)),
      onSet: (count) => onSet(own(count)),
    });
    this.grows = new ChipsPart("Whether it grows", "chips", {
      onTry: (to) => onTry(to && this.turned),
      onSet: () => onSet(this.turned),
    });
    this.element = make("div", "so-many", this.grows.element, this.field.element);
  }
  get field(): FieldPart {
    return this.number.field;
  }
  /** The other way round than it is now. */
  private get turned(): Lines {
    const { count, grows } = this.now;
    return grows ? count : { upTo: count > 1 ? count : USUAL };
  }
  show(now: LinesNow): void {
    this.now = now;
    this.number.show(now.count);
    const means = "One line at first, and more while somebody writes";
    this.grows.show([{ id: "grows", says: "Up to", means, isOn: now.grows }]);
  }
}
