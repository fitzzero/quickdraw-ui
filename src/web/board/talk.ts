// All that has been asked and said at one box: a dot at its corner for each remark, a bubble in which one can read
// them, and a thin line from there to the box. It's HTML, so that one can press it and hear it.
import type { ActiveNote } from "#board/beside";
import { end, type Point, type Rect } from "#board/rect";
import { putIn } from "#board/spot";
import { nameIn } from "#bones/address";

/** What one sees of it. */
export interface Said {
  /** The address of the box. */
  readonly on: string;
  readonly all: readonly ActiveNote[];
  /** One can read its remarks now. A question always stands there. */
  readonly isOpen: boolean;
  /** This stands where somebody can type. Without it, nobody can. */
  readonly hint: string;
  readonly isTyped: boolean;
}
/** Until the server has said who it was, it can only be a remark of one's own. */
export const nameOf = ({ by = "You" }: ActiveNote): string => by;
/** More dots than that are a number. */
const MOST = 3;
/** So far from its corner a bubble has its line. Most words stand in the middle of a box, or on the left. */
const ASIDE = 14;
const POINT = { wide: 0, high: 0 };
const NOTE =
  '<div class="head"><b></b><button class="at"></button><button class="away" aria-label="Take away"><svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg></button></div><p></p>';

export class Talk {
  readonly element = document.createElement("div");
  said: Said = { on: "", all: [], isOpen: false, hint: "", isTyped: false };
  /** When it's over, the remarks fold. */
  timer = 0;
  /** The place on the board that the bubble has found, by its upper left corner. */
  at: Point | undefined;
  /** Where one sees the bubble in the window right now. */
  own: Rect = { x: 0, y: 0, ...POINT };
  private readonly line = this.add("div", "line");
  private readonly dots = this.add("button", "dots");
  private readonly bubble = this.add("div", "bubble");
  private shown = "";

  private add(tag: "div" | "button", className: string): HTMLElement {
    const element = document.createElement(tag);
    element.className = className;
    this.element.append(element);
    return element;
  }
  /** What stands in the bubble. */
  get notes(): readonly ActiveNote[] {
    const { all, isOpen } = this.said;
    return all.filter(({ asks }) => asks || isOpen);
  }
  get question(): ActiveNote | undefined {
    return this.said.all.find(({ asks }) => asks);
  }
  get hasBubble(): boolean {
    return !this.bubble.hidden;
  }

  show(said: Said): void {
    const shown = JSON.stringify(said);
    if (shown === this.shown) {
      return;
    }
    [this.said, this.shown] = [said, shown];
    const { line, dots, bubble, notes } = this;
    const { on, all, isOpen, hint, isTyped } = said;
    const names = all.filter(({ asks }) => !asks).map(nameOf);
    const letters = names.map(([letter = "?"]) => letter.toUpperCase());
    const span = names.length > MOST ? [`${names.length}`] : letters;
    fill(dots, '<span class="pill"></span>'.repeat(span.length), { span });
    dots.hidden = names.length === 0;
    dots.setAttribute("aria-label", `${names.join(", ")} at ${nameIn(on)}`);
    dots.setAttribute("aria-expanded", `${isOpen}`);
    const slot = `<button class="slot"${isTyped ? " inert" : ""}></button>`;
    fill(bubble, `<div class="said">${NOTE.repeat(notes.length || 1)}</div>${slot}`, {
      ...{ b: notes.map(nameOf), p: notes.map(({ says }) => says) },
      // All of it is about the same box, so that's said once.
      ...{ ".at": [nameIn(on)], ".slot": [hint] },
    });
    line.hidden = bubble.hidden = notes.length === 0 && hint === "";
    // The last one is the newest, so one sees that.
    const [list, last] = [bubble.children[0], [...bubble.querySelectorAll(".head")].at(-1)];
    if (list && last) {
      list.scrollTop += last.getBoundingClientRect().top - list.getBoundingClientRect().top;
    }
    bubble.classList.toggle("asks", this.question !== undefined);
    // Whoever comes to one of its buttons with a key hears first what it's about.
    bubble.setAttribute("role", "group");
    bubble.setAttribute("aria-label", notes.map((one) => `${nameOf(one)}: ${one.says}`).join(" "));
    this.measure();
  }
  /** Makes as much room as these words need, while somebody types. Says whether that changes anything. */
  type(words: string): boolean {
    const { bubble, own } = this;
    const slot = bubble.lastElementChild;
    // With something behind it, a line that has only just begun counts, too.
    const said = `${words}\u200b`;
    if (slot && slot.textContent !== said) {
      slot.textContent = said;
      this.measure();
    }
    return own.high !== this.own.high;
  }
  /** Asks the browser how large the bubble is. That only changes with its words, or with the window. */
  measure(): void {
    const { offsetWidth: wide, offsetHeight: high } = this.bubble;
    this.own = { ...this.own, wide, high };
  }
  /** Where somebody types, in the window. */
  get slot(): Rect {
    const { own, bubble } = this;
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } =
      bubble.lastElementChild as HTMLElement;
    const [x, y] = [own.x + offsetLeft, own.y + offsetTop];
    return { x, y, wide: offsetWidth, high: offsetHeight };
  }
  /** Brings the bubble to this point of the window, and the rest to the box, if one sees that. */
  stand(at: Point, box: Rect | undefined): void {
    bring(this.dots, box ? [end(box, 0), box.y] : at, box ? "translateX(-100%)" : "scale(0)");
    if (!this.hasBubble) {
      return;
    }
    const [x, y] = [Math.round(at[0]), Math.round(at[1])];
    this.own = { ...this.own, x, y };
    const { own } = this;
    const to = box ? putIn(POINT, box, [end(own, 0) - ASIDE, y + ASIDE]) : at;
    const from = putIn(POINT, own, to);
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    bring(this.bubble, at);
    bring(this.line, from, `rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy)})`);
  }
  remove(): void {
    clearTimeout(this.timer);
    this.element.remove();
  }
}
/** The browser has nothing to lay out for this. So the view can move with many of them. */
function bring({ style }: HTMLElement, [x, y]: Point, more = ""): void {
  const transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) ${more}`;
  if (style.transform !== transform) {
    style.transform = transform;
  }
}
/** Makes this HTML, and then puts the words in. They come from somebody else, so they never become HTML. */
function fill(
  element: HTMLElement,
  html: string,
  words: Readonly<Record<string, readonly string[]>>,
): void {
  element.innerHTML = html;
  for (const [name, all] of Object.entries(words)) {
    element.querySelectorAll(name).forEach((one, k) => {
      one.textContent = all[k] ?? "";
    });
  }
}
