// Some buttons beside each other, in the editor or in a menu, each of them on or not.
import { button, make, tries, type Wants } from "#web/board/layer-parts";
import { put } from "#web/board/put";

export interface Chip<T extends string> {
  readonly id: T;
  readonly says: string;
  /** What that means, where the word alone doesn't say so. */
  readonly means?: string;
  /** Of several, it can be on for only some. */
  readonly isOn: boolean | "different";
  readonly isOff?: boolean;
  /** It's about a color, as CSS writes that. The style shows it. */
  readonly color?: string;
}
export class ChipsPart<T extends string> {
  readonly element: HTMLElement;
  private readonly chips = new Map<T, HTMLButtonElement>();
  private readonly wants: Wants<T>;

  constructor(says: string, className: string, wants: Wants<T>) {
    this.element = make("div", className);
    this.element.setAttribute("role", "group");
    this.element.setAttribute("aria-label", says);
    this.wants = wants;
  }
  show(all: readonly Chip<T>[]): void {
    put(
      this.element,
      all.map(({ id, says, means = "", isOn, isOff = false, color }) => {
        const chip = this.chips.get(id) ?? button(says);
        if (!this.chips.has(id)) {
          this.chips.set(id, chip);
          tries(chip, id, this.wants);
        }
        chip.title = means;
        if (color !== undefined) {
          chip.style.setProperty("--own", color);
        }
        chip.setAttribute("aria-pressed", isOn === "different" ? "mixed" : String(isOn));
        chip.setAttribute("aria-disabled", String(isOff));
        return chip;
      }),
    );
  }
}
