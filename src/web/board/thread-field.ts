// Where one writes a word of a thread, with a sign above it for each box that it points at. The browser does everything
// about the letters, on a phone as well.
import { nameIn } from "#bones/address";
import { MOST_LETTERS } from "#board/says";
import { put } from "#web/board/put";
import type { Draft } from "#web/board/talks";
import { CROSS, UP } from "#web/board/thread-signs";

/** What it says while somebody writes, and nothing is there yet. */
const POINT = "Write, and press a box to point at it";

export interface Written {
  readonly write: (says: string) => void;
  /** It doesn't point at this box any more. */
  readonly drop: (path: string) => void;
  readonly send: () => void;
  /** It has got the focus, or has lost it. */
  readonly focus: () => void;
}
export class ThreadField {
  readonly element = document.createElement("div");
  private readonly area = document.createElement("textarea");
  private readonly signs = document.createElement("div");
  private readonly send = document.createElement("button");
  private readonly bySign = new Map<string, HTMLButtonElement>();
  private hint = "";
  /** For what it has found its height. */
  private grown = "";

  constructor(written: Written) {
    const { element, area, signs, send } = this;
    [element.className, signs.className, send.className] = ["write", "signs", "send"];
    [area.rows, area.enterKeyHint, area.maxLength] = [1, "send", MOST_LETTERS];
    area.dir = "auto";
    area.setAttribute("autocapitalize", "sentences");
    send.type = "button";
    send.innerHTML = UP;
    send.setAttribute("aria-label", "Send");
    const line = document.createElement("div");
    line.className = "typed";
    line.append(area, send);
    element.append(signs, line);
    area.addEventListener("input", () => written.write(area.value));
    area.addEventListener("focus", () => written.focus());
    area.addEventListener("blur", () => written.focus());
    area.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        written.send();
      }
    });
    element.addEventListener("click", ({ target }) => {
      const pressed = target instanceof Element ? target.closest("button") : null;
      const sign = [...this.bySign].find(([, one]) => one === pressed);
      if (pressed === send) {
        written.send();
      } else if (sign) {
        written.drop(sign[0]);
      }
    });
  }
  get hasFocus(): boolean {
    return this.area.matches(":focus");
  }
  /** It has to come while the press is still going on, or an iPhone opens no keyboard. */
  focus(): void {
    const { area } = this;
    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
  }
  /** `hint` stands there while nobody writes. */
  show({ says, on }: Draft, hint = this.hint): void {
    const { area, send, hasFocus, signs, bySign } = this;
    this.hint = hint;
    if (area.value !== says) {
      area.value = says;
    }
    area.placeholder = hasFocus ? POINT : hint;
    area.setAttribute("aria-label", hint);
    send.hidden = says.trim() === "";
    for (const path of [...bySign.keys()].filter((one) => !on.includes(one))) {
      bySign.delete(path);
    }
    put(
      signs,
      on.map((path) => this.signFor(path)),
    );
    this.grow();
  }
  private signFor(path: string): HTMLButtonElement {
    const sign = this.bySign.get(path) ?? document.createElement("button");
    if (!this.bySign.has(path)) {
      this.bySign.set(path, sign);
      [sign.type, sign.className] = ["button", "sign"];
      sign.innerHTML = `<span></span>${CROSS}`;
      const [name] = sign.getElementsByTagName("span");
      name?.append(nameIn(path));
      sign.setAttribute("aria-label", `Don't point at ${nameIn(path)}`);
    }
    return sign;
  }
  /** It's as high as its words, up to what the style allows. */
  private grow(): void {
    const { area } = this;
    const now = `${area.offsetWidth} ${area.value}`;
    if (now !== this.grown && area.offsetWidth > 0) {
      this.grown = now;
      area.style.height = "0";
      area.style.height = `${area.scrollHeight}px`;
    }
  }
}
