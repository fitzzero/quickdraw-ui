// Where somebody types in the editor. What one is typing stays, whatever comes in meanwhile.
import { make } from "#web/board/layer-parts";

/** Where somebody types. Enter takes it over, and so does going away. */
export class FieldPart {
  readonly element: HTMLInputElement | HTMLTextAreaElement;
  private shown = "";
  private readonly onSay: (words: string) => void;

  constructor(says: string, onSay: (words: string) => void, isLong = false) {
    const element = isLong ? make("textarea") : make("input");
    this.element = element;
    this.onSay = onSay;
    element.setAttribute("aria-label", says);
    Object.assign(element, {
      autocomplete: "off",
      spellcheck: false,
      enterKeyHint: "done",
      rows: 2,
    });
    element.addEventListener("focus", () => {
      const { value } = element;
      element.select();
      // Whoever comes to a long one with Tab has the caret at its beginning in Safari, and only after this.
      setTimeout(() => element.matches(":focus") && element.value === value && element.select());
    });
    element.addEventListener("blur", () => this.take());
  }
  get isTyped(): boolean {
    const { element, shown } = this;
    return element.matches(":focus") && element.value !== shown;
  }
  show(words: string, hint = ""): void {
    const { element, isTyped } = this;
    this.shown = words;
    element.placeholder = hint;
    if (!isTyped && element.value !== words) {
      element.value = words;
    }
  }
  /** Whatever can't be said comes back as it was. */
  take(): void {
    const { element, shown } = this;
    if (element.value !== shown) {
      this.onSay(element.value);
      element.value = this.shown;
    }
  }
  forget(): void {
    this.element.value = this.shown;
  }
}
