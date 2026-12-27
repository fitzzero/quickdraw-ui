// How large a box is in one direction, as one reads and changes it in the editor. One types the number, goes up and down with
// the arrows, or pulls the letter before it to the side. And the words behind it say what makes the box so large.
import { type By, saysBy, type Sized } from "#board/about";
import type { AllSized } from "#board/about-all";
import type { Kind } from "#bones/tree";
import type { FieldPart } from "#web/board/layer-field";
import { make, type Wants } from "#web/board/layer-parts";
import { type Steps, StepsPart } from "#web/board/layer-steps";
import { type Option, type Popup, rectOf } from "#web/board/popup";

// The other number of the editor.
export { CountPart } from "#web/board/layer-count";

/** With an arrow, and with Shift as well. A hand pulls it in the same steps. */
const STEPS: Steps = [4, 1];
export type Size = number | Exclude<By, "number">;
/** How large one is, or several. */
type Shown = Omit<AllSized, "from"> & Partial<AllSized> & Pick<Sized, "page">;
/** What it says when several aren't equally large, or not for the same reason. */
const DIFFERENT = "different";
const wordOf = (by: By | undefined): string => (by === "number" ? "each its own" : DIFFERENT);

export class NumberPart {
  readonly element: HTMLElement;
  private readonly by = make("button", "by");
  private readonly letter: HTMLElement;
  private readonly says: string;
  private readonly number: StepsPart;
  private readonly wants: Wants<Size>;
  private options: readonly Option[] = [];

  /** `zoom` is how large a pixel of the page is right now. A hand that pulls goes along with the edge of the box. */
  constructor(
    { letter, says }: { readonly letter: string; readonly says: string },
    wants: Wants<Size>,
    popup: Popup,
    zoom: () => number,
  ) {
    [this.says, this.wants, this.letter] = [says, wants, make("b", "", letter)];
    this.number = new StepsPart(says, STEPS, wants);
    const { by, field } = this;
    this.element = make("div", "size", this.letter, field.element, by);
    this.letter.title = `${says}: pull to the side`;
    by.type = "button";
    by.addEventListener("click", ({ detail }) => {
      if (popup.isFor(by)) {
        popup.close();
      } else {
        popup.open(says, this.options, rectOf(this.element), { owner: by, isByHand: detail > 0 });
      }
    });
    this.listen(zoom);
  }
  get field(): FieldPart {
    return this.number.field;
  }
  show({ now, by, could, page, from = now ?? 0 }: Shown, kind: Kind | undefined): void {
    const { says, wants } = this;
    this.number.show(now, from, DIFFERENT);
    // Each of them can have a number of its own.
    const word = by === undefined || now === undefined ? wordOf(by) : saysBy(by, kind, page);
    if (this.by.textContent !== word) {
      this.by.textContent = word;
    }
    this.by.setAttribute("aria-label", `${says}: ${word || "this number"}`);
    // Where nothing else could make it so large, there is nothing to choose.
    this.by.disabled = could.length < 2;
    this.options = could.map((one): Option => {
      const to = one === "number" ? from : one;
      return {
        ...{ says: one === "number" ? `${to}` : saysBy(one, kind, page), isOn: one === by },
        onTry: (isThere) => wants.onTry(isThere ? to : undefined),
        onChoose: () => wants.onSet(to),
      };
    });
  }
  private listen(zoom: () => number): void {
    const { letter, number } = this;
    let from: { readonly x: number; readonly now: number } | undefined;
    letter.addEventListener("pointerdown", (event) => {
      letter.setPointerCapture(event.pointerId);
      from = { x: event.clientX, now: number.from };
    });
    letter.addEventListener("pointermove", ({ clientX, shiftKey }) => {
      if (from) {
        const step = STEPS[shiftKey ? 1 : 0];
        number.go(from.now + Math.round((clientX - from.x) / zoom() / step) * step);
      }
    });
    letter.addEventListener("pointerup", () => {
      from = undefined;
      number.settle();
    });
    letter.addEventListener("pointercancel", () => {
      from = undefined;
      number.field.forget();
      number.forget();
    });
  }
}
