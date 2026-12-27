// How large a box is in one direction, as one reads and changes it in the editor. One types the number, goes up and down with
// the arrows, or pulls the letter before it to the side. And the words behind it say what makes the box so large.
import { type By, saysBy, type Sized } from "#board/about";
import type { AllSized } from "#board/about-all";
import type { Kind } from "#bones/tree";
import { FieldPart } from "#web/board/layer-field";
import { make, type Wants } from "#web/board/layer-parts";
import { type Option, type Popup, rectOf } from "#web/board/popup";

/** So much one press of an arrow changes a number, and so much with Shift. A hand pulls it in the same steps. */
const [STEP, FINE] = [4, 1];
export type Size = number | Exclude<By, "number">;
/** How large one is, or several. */
type Shown = Omit<AllSized, "from"> & Partial<AllSized> & Pick<Sized, "page">;
/** What it says when several aren't equally large, or not for the same reason. */
const DIFFERENT = "different";
const wordOf = (by: By | undefined): string => (by === "number" ? "each its own" : DIFFERENT);

export class NumberPart {
  readonly element: HTMLElement;
  readonly field: FieldPart;
  private readonly by = make("button", "by");
  private readonly letter: HTMLElement;
  private readonly says: string;
  private readonly wants: Wants<Size>;
  private options: readonly Option[] = [];
  /** Several needn't be equally large. Then it goes up and down from the first one. */
  private now: number | undefined;
  private from = 0;
  /** What the keys or a hand have brought it to so far. */
  private tried: number | undefined;

  /** `zoom` is how large a pixel of the page is right now. A hand that pulls goes along with the edge of the box. */
  constructor(
    { letter, says }: { readonly letter: string; readonly says: string },
    wants: Wants<Size>,
    popup: Popup,
    zoom: () => number,
  ) {
    [this.says, this.wants, this.letter] = [says, wants, make("b", "", letter)];
    this.field = new FieldPart(says, (words) => this.type(words));
    const { by, field } = this;
    this.element = make("div", "size", this.letter, field.element, by);
    this.letter.title = `${says}: pull to the side`;
    by.type = "button";
    field.element.inputMode = "numeric";
    field.element.addEventListener("keydown", (event) => this.key(event as KeyboardEvent));
    field.element.addEventListener("keyup", () => this.settle());
    // Whoever goes on while they still hold the key has it as well. The field has said so already.
    field.element.addEventListener("blur", () => this.forget());
    by.addEventListener("click", ({ detail }) => {
      if (popup.isFor(by)) {
        popup.close();
      } else {
        popup.open(says, this.options, rectOf(this.element), { owner: by, isByHand: detail > 0 });
      }
    });
    this.listen(zoom);
  }
  show({ now, by, could, page, from = now ?? 0 }: Shown, kind: Kind | undefined): void {
    const { field, says, wants } = this;
    [this.now, this.from] = [now, from];
    field.show(this.words, DIFFERENT);
    // Each of them can have a number of its own.
    const word = by === undefined || now === undefined ? wordOf(by) : saysBy(by, kind, page);
    if (this.by.textContent !== word) {
      this.by.textContent = word;
    }
    this.by.setAttribute("aria-label", `${says}: ${word || "this number"}`);
    // Where nothing else could make it so large, there is nothing to choose.
    this.by.disabled = could.length < 2;
    this.options = could.map((one): Option => {
      const to = one === "number" ? this.from : one;
      return {
        ...{ says: one === "number" ? `${to}` : saysBy(one, kind, page), isOn: one === by },
        onTry: (isThere) => wants.onTry(isThere ? to : undefined),
        onChoose: () => wants.onSet(to),
      };
    });
  }
  private get words(): string {
    return this.now === undefined ? "" : `${this.now}`;
  }
  private type(words: string): void {
    const to = Math.round(Number.parseFloat(words.replace(",", ".")));
    if (to > 0 && to !== this.now) {
      this.wants.onSet(to);
    }
  }
  /** The board shows it while one still goes on. */
  private go(to: number): void {
    this.tried = Math.max(1, Math.round(to));
    this.field.element.value = `${this.tried}`;
    this.wants.onTry(this.tried);
  }
  /** All of that is one step for whoever takes it back. */
  private settle(): void {
    const { tried, wants, field } = this;
    this.tried = undefined;
    if (tried !== undefined) {
      wants.onTry(undefined);
      field.show(this.words, DIFFERENT);
      field.forget();
      wants.onSet(tried);
    }
  }
  private forget(): void {
    if (this.tried !== undefined) {
      this.tried = undefined;
      this.wants.onTry(undefined);
    }
  }
  private key(event: KeyboardEvent): void {
    const way = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (way !== undefined) {
      event.preventDefault();
      this.go((this.tried ?? this.from) + way * (event.shiftKey ? FINE : STEP));
    }
  }
  private listen(zoom: () => number): void {
    const { letter } = this;
    let from: { readonly x: number; readonly now: number } | undefined;
    letter.addEventListener("pointerdown", (event) => {
      letter.setPointerCapture(event.pointerId);
      from = { x: event.clientX, now: this.from };
    });
    letter.addEventListener("pointermove", ({ clientX, shiftKey }) => {
      if (from) {
        const step = shiftKey ? FINE : STEP;
        this.go(from.now + Math.round((clientX - from.x) / zoom() / step) * step);
      }
    });
    letter.addEventListener("pointerup", () => {
      from = undefined;
      this.settle();
    });
    letter.addEventListener("pointercancel", () => {
      from = undefined;
      this.field.forget();
      this.forget();
    });
  }
}
