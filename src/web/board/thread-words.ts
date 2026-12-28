// The words of the open thread, the newest one at the lower end. Whatever somebody says is text and never HTML.
import { nameIn } from "#bones/address";
import type { Said } from "#board/said";
import { partsOf } from "#board/says";
import { keyOf } from "#board/whereabouts";
import type { Pin, Who } from "#board/wire";
import { STAR } from "#web/board/other";
import { put } from "#web/board/put";
import { AGAIN } from "#web/board/thread-signs";

/** Everything that one sees of a thread. */
export interface Talked {
  readonly thread: string;
  readonly words: readonly Said[];
  readonly pins: readonly Pin[];
}
export interface Asked {
  /** What somebody's name looks like. */
  readonly colorOf: (who: Who) => string;
  /** Somebody wants to see this box. */
  readonly look: (path: string) => void;
  /** The mouse is over the sign of this box, or not any more. */
  readonly hover: (path?: string) => void;
  readonly again: (word: string) => void;
}
/** So near to the end somebody reads the newest word, in pixels. */
const NEAR = 40;
/** After so long, one says once more who it is, in milliseconds. */
const LATER = 300_000;

export class ThreadWords {
  readonly element = document.createElement("div");
  private readonly log = document.createElement("div");
  private readonly below = document.createElement("button");
  private readonly asked: Asked;
  private readonly words = new Map<string, { readonly word: HTMLElement; shown: string }>();
  /** What a press on each of the signs in there does, and the box that it's about. */
  private readonly presses = new WeakMap<Element, () => void>();
  private readonly boxes = new WeakMap<Element, string>();
  private thread = "";

  constructor(asked: Asked) {
    this.asked = asked;
    const { element, log, below } = this;
    [element.className, log.className, below.className] = ["talked", "log", "below"];
    log.setAttribute("role", "log");
    // A keyboard has to be able to scroll it.
    log.tabIndex = 0;
    [below.type, below.hidden, below.textContent] = ["button", true, "New words"];
    element.append(log, below);
    below.addEventListener("click", () => this.toEnd());
    log.addEventListener("scroll", () => {
      below.hidden ||= this.isAtEnd;
    });
    log.addEventListener("click", ({ target }) => {
      const pressed = target instanceof Element ? target.closest("button") : null;
      if (pressed) {
        this.presses.get(pressed)?.();
      }
    });
    // Whoever writes goes on with that after a press on a sign. But one can mark words.
    log.addEventListener("mousedown", (event) => {
      if (event.target instanceof Element && event.target.closest("button")) {
        event.preventDefault();
      }
    });
    for (const [name, isOver] of [
      ["pointerover", true],
      ["pointerout", false],
    ] as const) {
      log.addEventListener(name, ({ target, pointerType }) => {
        const sign = target instanceof Element ? target.closest("button") : null;
        const box = sign ? this.boxes.get(sign) : undefined;
        if (box !== undefined && pointerType !== "touch") {
          asked.hover(isOver ? box : undefined);
        }
      });
    }
  }
  private get isAtEnd(): boolean {
    const { scrollHeight, scrollTop, clientHeight } = this.log;
    return scrollHeight - scrollTop - clientHeight < NEAR;
  }
  private toEnd(): void {
    this.log.scrollTop = this.log.scrollHeight;
    this.below.hidden = true;
  }
  /** `name` is what the thread is called. */
  show({ thread, words, pins }: Talked, name: string): void {
    const { log, below, words: known } = this;
    const last = words.at(-1);
    const isOther = thread !== this.thread;
    const isNew = last !== undefined && !known.has(last.id);
    // Whoever has just said something wants to see that.
    const isAtEnd = isOther || (isNew && last.state !== undefined) || this.isAtEnd;
    if (isOther) {
      this.thread = thread;
      known.clear();
    }
    log.setAttribute("aria-label", name);
    for (const id of [...known.keys()].filter((one) => !words.some((word) => word.id === one))) {
      known.delete(id);
    }
    put(
      log,
      words.map((word, k) => this.wordFor(word, words[k - 1], pins)),
    );
    if (isAtEnd) {
      this.toEnd();
    } else if (isNew) {
      below.hidden = false;
    }
  }
  /** While nobody reads a thread, its words don't stay in the page. */
  clear(): void {
    this.thread = "";
    this.words.clear();
    this.log.replaceChildren();
    this.below.hidden = true;
  }
  /** Shows the word that this pin came with. */
  find(n: number, words: readonly Said[]): void {
    const { log } = this;
    const said = words.find(({ pins }) => pins.includes(n));
    const { word } = this.words.get(said?.id ?? "") ?? {};
    if (word) {
      const [own, around] = [word.getBoundingClientRect(), log.getBoundingClientRect()];
      log.scrollTop += own.top - around.top - (around.height - own.height) / 2;
      word.classList.remove("found");
      // The browser has to see that it's gone, or it doesn't begin once more.
      void word.offsetWidth;
      word.classList.add("found");
    }
  }

  // --- one word

  private wordFor(said: Said, before: Said | undefined, pins: readonly Pin[]): HTMLElement {
    const known = this.words.get(said.id) ?? { word: document.createElement("div"), shown: "" };
    this.words.set(said.id, known);
    const own = pins.filter(({ n }) => said.pins.includes(n) || said.says.includes(`[${n}]`));
    const isFirst = !before || !isAlong(before, said);
    const shown = JSON.stringify([said, own, isFirst, said.by && this.asked.colorOf(said.by)]);
    if (known.shown !== shown) {
      known.shown = shown;
      const { word } = known;
      const { state, asks, id } = said;
      word.className = ["word", state, isFirst && "first", asks && "asks"]
        .filter(Boolean)
        .join(" ");
      word.replaceChildren(
        ...(isFirst ? [this.headOf(said)] : []),
        ...this.signsOf(said, own),
        this.textOf(said, own),
        ...(state === "lost" ? [this.againFor(id)] : []),
      );
    }
    return known.word;
  }
  private headOf({ by, when = 0, state }: Said): HTMLElement {
    const head = document.createElement("div");
    head.className = "who";
    const [name, time] = [document.createElement("b"), document.createElement("time")];
    // The server says one's own name a moment later. So until then there's only room for it.
    name.textContent = by?.name ?? (state === "goes" ? "\u00a0" : "You");
    time.textContent = timeOf(when);
    if (by) {
      head.innerHTML = by.isAgent ? STAR : "";
      head.style.setProperty("--own", this.asked.colorOf(by));
    }
    head.append(name, time);
    return head;
  }
  /** The pins that a word came with, unless its text says them already. */
  private signsOf({ says, on }: Said, own: readonly Pin[]): readonly HTMLElement[] {
    const signs = document.createElement("div");
    signs.className = "signs";
    for (const pin of own.filter(({ n }) => !says.includes(`[${n}]`))) {
      const sign = this.signOf(pin, "sign");
      const [number, name] = [document.createElement("b"), document.createElement("span")];
      number.textContent = `${pin.n}`;
      name.textContent = pin.on === undefined ? "is gone" : nameIn(pin.on);
      sign.append(number, name);
      signs.append(sign);
    }
    for (const path of on) {
      const sign = document.createElement("span");
      sign.className = "sign";
      sign.textContent = nameIn(path);
      signs.append(sign);
    }
    return signs.hasChildNodes() ? [signs] : [];
  }
  private signOf({ n, on }: Pin, className: string): HTMLButtonElement {
    const sign = document.createElement("button");
    [sign.type, sign.className] = ["button", className];
    sign.setAttribute("aria-label", on === undefined ? `${n} is gone` : `${n}: ${nameIn(on)}`);
    if (on === undefined) {
      sign.setAttribute("aria-disabled", "true");
    } else {
      this.presses.set(sign, () => this.asked.look(on));
      this.boxes.set(sign, on);
    }
    return sign;
  }
  private textOf({ says }: Said, own: readonly Pin[]): HTMLElement {
    const text = document.createElement("p");
    text.dir = "auto";
    for (const part of partsOf(says, own)) {
      if ("pin" in part) {
        const sign = this.signOf(part.pin, "pin");
        sign.textContent = `${part.pin.n}`;
        text.append(sign);
      } else if ("link" in part) {
        const link = document.createElement("a");
        [link.href, link.target, link.rel] = [part.link, "_blank", "noopener noreferrer"];
        link.textContent = part.link;
        text.append(link);
      } else {
        text.append(part.text);
      }
    }
    return text;
  }
  private againFor(id: string): HTMLElement {
    const again = document.createElement("button");
    [again.type, again.className, again.innerHTML] = ["button", "again", AGAIN];
    again.append("Try again");
    this.presses.set(again, () => this.asked.again(id));
    return again;
  }
}
/** The same person goes on right after that. */
const isAlong = (before: Said, { by, when = 0 }: Said): boolean =>
  before.by !== undefined &&
  by !== undefined &&
  keyOf(before.by) === keyOf(by) &&
  before.by.name === by.name &&
  when - (before.when ?? 0) < LATER;

/** The time of day, or the day if it was another one. A board without a clock says nothing. */
export function timeOf(when: number): string {
  if (when === 0) {
    return "";
  }
  const date = new Date(when);
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { day: "numeric", month: "short" });
}
