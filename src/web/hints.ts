// What one reads in a field for one line while nobody types there: its hint, what is chosen in a list, or a day as its reader writes it. That
// can't go on in the next line. So where it has no room, a day says the same in fewer letters. And for whoever has larger letters, those get
// smaller again.
import type { Cell } from "#engine/page";
import { lying } from "#web/angles";
import { type FieldElement, isField } from "#web/focus";
import { Picked, readOn, setStyle } from "#web/picked";
import type { Twin } from "#web/twin";

export { takenFor } from "#web/picked";

type Entry = FieldElement | HTMLSelectElement;
/** What one reads there, and so many times as large as the letters of the field, its own are. */
interface Fit {
  readonly says: string;
  readonly by: number;
  readonly as?: string | undefined;
}
/** The style sheet asks for the same. */
const HINT = "--hint";

export class Hints {
  /** Those for a day, a time or a color. */
  readonly picked: Picked;
  private readonly twin: Twin;
  constructor(twin: Twin) {
    [this.twin, this.picked] = [twin, new Picked()];
  }

  /** So many times as large as its field has them, the letters of its hint are. In a choice or a day, it's whatever one reads there. */
  by(element: HTMLElement): number {
    return Number(element.style.getPropertyValue(HINT) || 1);
  }
  /**
   * Gives all of them letters that fit, by whole pixels, but never smaller ones than in the drawing. The painter reads that from the element,
   * too. In letters as large as drawn, only a day can do something about it.
   */
  fit(): void {
    const { root, page } = this.twin;
    const all =
      (page.skin.larger ?? 1) > 1
        ? [...root.querySelectorAll<Entry>("input,textarea,select")].filter(
            (one) => one instanceof HTMLSelectElement || isField(one),
          )
        : this.picked.on(root);
    this.write(all);
  }
  /** The same for each day, time and color that has just come, or in which code has written. */
  fitNew(): void {
    this.picked.come();
    this.write([...this.picked.anew]);
  }
  /** And for this one, when it's one of them. Somebody has typed there, or come or gone. */
  fitOne(field: Entry): void {
    if (this.picked.has(field)) {
      this.write([field]);
    }
  }
  private write(all: readonly Entry[]): void {
    const { twin, picked } = this;
    if (all.length === 0) {
      return;
    }
    // First of all of them, or a browser would lay out the page once more for each.
    const fits = lying(twin, () => all.map((field) => this.fitOf(field)));
    for (const [k, field] of all.entries()) {
      const { says, by = 1, as } = fits[k] ?? {};
      if (says !== undefined) {
        const isPicked = picked.has(field);
        setStyle(isPicked ? readOn(field) : field, HINT, by < 1 ? by.toFixed(4) : "");
        if (isPicked) {
          picked.tell(field, says, as);
        }
      }
    }
  }
  /** The longest words that fit into the line. One that is several lines high from the beginning has room for more. */
  private fitOf(field: Entry): Fit | undefined {
    if (field.classList.contains("ci")) {
      return undefined;
    }
    const { twin, picked } = this;
    const { part, at = 0 } = twin.boxAt(field) ?? twin.boxAt(field.parentElement) ?? {};
    const cell = part?.list.cells[at];
    if (!part || !cell) {
      return undefined;
    }
    const wide = field.getBoundingClientRect().width / twin.zoom;
    if (picked.has(field)) {
      const { as, ways } = picked.waysIn(field, part, cell, wide) ?? {};
      return ways && { ...this.fitIn(cell, wide, ways), as };
    }
    const isHigh = cell.rolls !== undefined && cell.upTo === undefined;
    return isHigh ? { says: "", by: 1 } : this.fitIn(cell, wide, [wordsIn(field)]);
  }
  private fitIn({ look }: Cell, wide: number, ways: readonly string[]): Fit {
    const { padX, tail, words } = look;
    if (wide === 0) {
      return { says: ways[0] ?? "", by: 1 };
    }
    const room = wide - padX * 2 - tail;
    const says = ways.find((one) => wideOf(one, words) <= room) ?? ways.at(-1) ?? "";
    const by = Math.max(room / wideOf(says, words), 1 / (this.twin.page.skin.larger ?? 1));
    // Firefox rounds a part of a pixel in its own way, and then its words would end elsewhere than ours.
    return { says, by: Math.floor(words.size * by + 0.01) / words.size };
  }
}
const wordsIn = (field: Entry): string =>
  "placeholder" in field ? field.placeholder : (field.selectedOptions[0]?.text ?? "");
let pen: CanvasRenderingContext2D | null = null;
/** How wide a line of these words is, as a browser measures it. */
function wideOf(words: string, letters: Cell["look"]["words"]): number {
  const { font, size, weight, track = 0, caps } = letters;
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) {
    return 0;
  }
  pen.font = `${weight} ${size}px ${font}`;
  return pen.measureText(caps ? words.toUpperCase() : words).width + track * words.length;
}
