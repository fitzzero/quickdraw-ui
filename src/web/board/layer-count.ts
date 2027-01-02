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
  private readonly grows: ChipsPart<"grows" | "most">;
  private now: LinesNow = { count: 1, grows: false };

  constructor({ onTry, onSet }: Wants<Lines | null>) {
    const own = (count: number): Lines =>
      this.now.isMost
        ? count === 1
          ? 1
          : { upTo: count }
        : this.now.grows
          ? { upTo: count }
          : count;
    this.number = new StepsPart(
      "Lines",
      [1, 1],
      {
        onTry: (count) => onTry(count === undefined ? undefined : own(count)),
        onSet: (count) => onSet(own(count)),
      },
      () => {
        if (this.now.isMost) {
          onSet(null);
        }
      },
    );
    this.grows = new ChipsPart("Whether it grows", "chips", {
      onTry: (to) => onTry(to ? this.turned : undefined),
      onSet: () => onSet(this.turned),
    });
    this.element = make("div", "so-many", this.grows.element, this.field.element);
  }
  get field(): FieldPart {
    return this.number.field;
  }
  /** The other way round than it is now. */
  private get turned(): Lines | null {
    const { count, grows, isMost } = this.now;
    if (isMost) {
      return count === undefined ? 1 : null;
    }
    const current = count ?? 1;
    return grows ? current : { upTo: current > 1 ? current : USUAL };
  }
  show(now: LinesNow): void {
    this.now = now;
    this.number.show(now.count, now.count ?? 0, now.isMost ? "any" : "");
    if (now.isMost) {
      const means = 'At most so many lines, ending in "…" when words run out of room';
      this.grows.show([{ id: "most", says: "At most", means, isOn: now.count !== undefined }]);
      return;
    }
    const means = "One line at first, and more while somebody writes";
    this.grows.show([{ id: "grows", says: "Up to", means, isOn: now.grows }]);
  }
}
