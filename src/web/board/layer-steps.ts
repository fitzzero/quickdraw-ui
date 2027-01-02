// A number in the editor. One types it, or goes up and down with the arrows, and the board shows what that would be like
// while one still goes on.
import { FieldPart } from "#web/board/layer-field";
import type { Wants } from "#web/board/layer-parts";

/** So much one press of an arrow changes a number, and so much with Shift. */
export type Steps = readonly [step: number, fine: number];

export class StepsPart {
  readonly field: FieldPart;
  /** Of several, each can have another one. Then there is none, and it goes up and down from the first one. */
  from = 0;
  private now: number | undefined;
  /** What the keys or a hand have brought it to so far. */
  private tried: number | undefined;
  private hint = "";
  private readonly wants: Wants<number>;
  private readonly onClear: (() => void) | undefined;

  constructor(says: string, [step, fine]: Steps, wants: Wants<number>, onClear?: () => void) {
    this.wants = wants;
    this.onClear = onClear;
    this.field = new FieldPart(says, (words) => this.type(words));
    const { element } = this.field;
    element.inputMode = "numeric";
    element.addEventListener("keydown", (event) => {
      const { key, shiftKey } = event as KeyboardEvent;
      const way = { ArrowUp: 1, ArrowDown: -1 }[key];
      if (way !== undefined) {
        event.preventDefault();
        this.go((this.tried ?? this.from) + way * (shiftKey ? fine : step));
      }
    });
    element.addEventListener("keyup", () => this.settle());
    // Whoever goes on while they still hold the key has it as well. The field has said so already.
    element.addEventListener("blur", () => this.forget());
  }
  show(now: number | undefined, from = now ?? 0, hint = ""): void {
    [this.now, this.from, this.hint] = [now, from, hint];
    this.field.show(this.words, hint);
  }
  private get words(): string {
    return this.now === undefined ? "" : `${this.now}`;
  }
  private type(words: string): void {
    if (words.trim() === "") {
      if (this.now !== undefined) {
        this.onClear?.();
      }
      return;
    }
    const to = Math.round(Number.parseFloat(words.replace(",", ".")));
    if (to > 0 && to !== this.now) {
      this.wants.onSet(to);
    }
  }
  /** The board shows it while one still goes on. */
  go(to: number): void {
    this.tried = Math.max(1, Math.round(to));
    this.field.element.value = `${this.tried}`;
    this.wants.onTry(this.tried);
  }
  /** All of that is one step for whoever takes it back. */
  settle(): void {
    const { tried, wants, field, hint } = this;
    this.tried = undefined;
    if (tried !== undefined) {
      wants.onTry(undefined);
      field.show(this.words, hint);
      field.forget();
      wants.onSet(tried);
    }
  }
  forget(): void {
    if (this.tried !== undefined) {
      this.tried = undefined;
      this.wants.onTry(undefined);
    }
  }
}
