// The button of the threads at the upper right, and the one line below it when an agent asks something while the panel
// is closed.
import { iconOf } from "#web/board/icons";
import { tell } from "#web/board/put";

/** So long one can read what an agent asks, in milliseconds. */
const LONG = 10_000;

export class Corner {
  readonly button = document.createElement("button");
  /** A screen reader says whatever comes in here. */
  readonly asked = document.createElement("div");
  private readonly line = document.createElement("button");
  private readonly news = document.createElement("i");
  private onAnswer: () => void = () => undefined;
  private timer = 0;

  /** `isByHand` is false for a key. */
  constructor(onPress: (isByHand: boolean) => void) {
    const { button, asked, line, news } = this;
    button.type = line.type = "button";
    [button.className, button.innerHTML] = ["talks", `${iconOf("say")}<span>Threads</span>`];
    button.title = "Threads";
    button.append(news);
    asked.className = "asked";
    asked.setAttribute("role", "status");
    for (const one of [button, asked]) {
      // The board keeps the focus while a hand presses here, and has nothing to do with it.
      one.addEventListener("mousedown", (event) => event.preventDefault());
      one.addEventListener("pointerdown", (event) => event.stopPropagation());
    }
    button.addEventListener("click", ({ detail }) => onPress(detail > 0));
    line.addEventListener("click", () => {
      const answer = this.onAnswer;
      this.hush();
      answer();
    });
  }
  /** How many words are new, and whether the panel is open. */
  show(count: number, isOpen: boolean): void {
    const { button, news } = this;
    tell(news, count > 0 ? `${count}` : "");
    button.setAttribute("aria-label", count > 0 ? `Threads, ${count} new` : "Threads");
    button.setAttribute("aria-expanded", String(isOpen));
  }
  /** Says it for a while. A press on it answers. */
  ask(says: string, onAnswer: () => void): void {
    const { asked, line } = this;
    clearTimeout(this.timer);
    this.onAnswer = onAnswer;
    const words = document.createElement("span");
    words.textContent = says;
    line.replaceChildren(words);
    asked.append(line);
    this.timer = window.setTimeout(() => this.hush(), LONG);
  }
  hush(): void {
    clearTimeout(this.timer);
    this.line.remove();
  }
}
