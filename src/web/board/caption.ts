// What a step says, at the lower edge, and the few buttons below that. It's always as high as the longest words of the walk
// need. So the view knows how much room is left, and nothing jumps from step to step.
import { type Icon, iconOf } from "#web/board/icons";
import { tell } from "#web/board/put";
import { turnOf } from "#web/board/swipe";
import type { Walk } from "#web/board/walk";
import { WALK_STYLE } from "#web/board/walk-style";

/** A tap stays within so many pixels, and is over in so many milliseconds. Whoever holds longer marks the words. */
const [STILL, SHORT] = [10, 400];

export class Caption {
  readonly element = document.createElement("div");
  /** A screen reader says whatever comes in here. It's there before a walk begins, or nobody would hear the first words. */
  readonly heard = document.createElement("div");
  private readonly says = document.createElement("div");
  /** The words of all steps, one over the other. Nobody sees them, but they make the room. */
  private readonly every = document.createElement("div");
  private readonly back = button("back", "Back", "go");
  private readonly next = button("next", "Next", "go");
  /** "3 of 9". Or a way back to that step, once somebody has moved the view. */
  private readonly count = button("count");
  /** For what it has made room. */
  private room: readonly unknown[] = [];

  constructor(walk: Walk) {
    const { element, heard, says, every, back, next, count } = this;
    const [told, turns] = [document.createElement("div"), document.createElement("div")];
    const [style, leave] = [document.createElement("style"), button("leave", "Close", "close")];
    style.textContent = WALK_STYLE;
    [element.className, element.hidden, heard.className] = ["walk", true, "heard"];
    [told.className, turns.className] = ["told", "turns"];
    [says.className, every.className] = ["now", "every"];
    element.setAttribute("role", "region");
    element.setAttribute("aria-label", "Steps");
    every.setAttribute("aria-hidden", "true");
    heard.setAttribute("role", "status");
    told.append(every, says);
    turns.append(back, count, next, leave);
    element.append(style, told, turns);
    // A press here isn't one on the board. That keeps the focus, and with it the keys.
    element.addEventListener("pointerdown", (event) => event.stopPropagation());
    turns.addEventListener("mousedown", (event) => event.preventDefault());
    this.listen(walk);
    back.addEventListener("click", () => walk.back());
    next.addEventListener("click", () => walk.next());
    count.addEventListener("click", () => walk.hasLeft && walk.go(walk.at));
    leave.addEventListener("click", () => walk.leave());
  }
  /** A finger does the same here as on the board. With a mouse, one marks the words. */
  private listen(walk: Walk): void {
    const { says } = this;
    let from: { readonly x: number; readonly when: number } | undefined;
    says.addEventListener("pointerdown", ({ pointerType, isPrimary, clientX, timeStamp }) => {
      const isFinger = pointerType === "touch" && isPrimary;
      from = isFinger ? { x: clientX, when: timeStamp } : undefined;
    });
    // The browser takes it to scroll the words, or to mark them.
    says.addEventListener("pointercancel", () => (from = undefined));
    says.addEventListener("pointerup", ({ clientX, timeStamp }) => {
      if (from) {
        const [across, long] = [clientX - from.x, timeStamp - from.when];
        const isTap = Math.abs(across) < STILL && long < SHORT;
        const by = isTap ? 1 : turnOf(across, long);
        from = undefined;
        if (by !== 0) {
          walk.go(walk.at + by);
        }
      }
    });
  }
  /** Says whether it takes another room than before. `news` is for whoever doesn't see what has come. */
  show({ isOn, at, steps, hasLeft, moment }: Walk, news: string): boolean {
    const { element, heard, says, every, back, next, count, room } = this;
    const [words, where] = [moment?.says ?? "", `${at + 1} of ${steps.length}`];
    element.hidden = !isOn;
    if (says.textContent !== words) {
      // Whoever has scrolled the last ones begins with the first line again.
      [says.scrollTop, says.textContent] = [0, words];
    }
    tell(heard, isOn ? [`${where}.`, words, news].filter((one) => one !== "").join(" ") : "");
    tell(count, hasLeft ? `Back to step ${at + 1}` : where);
    turnOff(count, !hasLeft);
    turnOff(back, at === 0);
    turnOff(next, at === steps.length - 1);
    this.room = [isOn, steps];
    if (steps !== room[1]) {
      every.replaceChildren(...steps.map((step) => lineOf(step.says)));
    }
    return this.room.some((one, k) => one !== room[k]);
  }
}
function lineOf(words: string): HTMLElement {
  const line = document.createElement("div");
  line.textContent = words;
  return line;
}
/** It keeps the focus then. With `disabled`, no key would come through any more. */
const turnOff = (element: HTMLElement, isOff: boolean): void =>
  element.setAttribute("aria-disabled", String(isOff));
function button(className: string, says = "", icon?: Icon): HTMLButtonElement {
  const element = document.createElement("button");
  [element.type, element.className] = ["button", className];
  if (icon) {
    [element.title, element.innerHTML] = [says, iconOf(icon)];
    element.setAttribute("aria-label", says);
  }
  return element;
}
