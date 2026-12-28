// Where somebody types in the editor. What one is typing stays, whatever comes in meanwhile.
import { make } from "#web/board/layer-parts";

/** These put the caret somewhere. */
const MOVES = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);
/** Where somebody types. Enter takes it over, and so does going away. */
export class FieldPart {
  readonly element: HTMLInputElement | HTMLTextAreaElement;
  private shown = "";
  /** Somebody has just come in here, and hasn't typed or put the caret anywhere yet. So they begin anew. */
  private isFresh = false;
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
      this.isFresh = true;
      element.select();
    });
    element.addEventListener("blur", () => this.take());
    this.listen();
  }
  /**
   * Safari puts the caret somewhere at any time after the focus. So all of it is marked again when a key or the button goes up,
   * and at the latest before the first letter comes in, however quick somebody is.
   */
  private listen(): void {
    const { element } = this;
    const forget = (): void => {
      this.isFresh = false;
    };
    element.addEventListener("keydown", (event) =>
      MOVES.has((event as KeyboardEvent).key) ? forget() : this.markAgain(),
    );
    element.addEventListener("keyup", () => this.markAgain());
    element.addEventListener("pointerdown", forget);
    element.addEventListener("click", () => {
      this.markAgain();
      forget();
    });
    element.addEventListener("input", forget);
  }
  private markAgain(): void {
    const { element, isFresh } = this;
    if (isFresh && element.selectionStart === element.selectionEnd) {
      element.select();
    }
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
