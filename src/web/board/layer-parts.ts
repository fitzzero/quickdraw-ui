// What the parts of the editor have in common: each of them shows how it is now, and says what somebody wants instead. The
// mouse over one of them only asks what that would be like, and the board shows it.
import { type Icon, iconOf } from "#web/board/icons";
import { hasMoved } from "#web/board/mouse";

/** Somebody only looks at it, or wants it to be like that. */
export interface Wants<T> {
  /** Nothing, once they have gone again. */
  readonly onTry: (to: T | undefined) => void;
  readonly onSet: (to: T) => void;
}
export function make<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  className = "",
  ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[T] {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}
export function button(says: string, className = "", icon?: Icon): HTMLButtonElement {
  const one = make("button", className);
  one.type = "button";
  one.innerHTML = `${icon === undefined ? "" : iconOf(icon)}<span></span>`;
  one.querySelector("span")?.append(says);
  one.setAttribute("aria-label", says);
  return one;
}
/** So many milliseconds a mouse stays before the board shows anything. One that only passes by means something else. */
export const STAYS = 70;
/**
 * The mouse over a button shows what a press would do. After a press it's still there, and that would be the opposite. So
 * nothing more comes until it has been elsewhere.
 */
export function tries<T>(one: HTMLElement, to: T, { onTry, onSet }: Wants<T>): void {
  let [isTried, isPressed, timer] = [false, false, 0];
  const end = (): void => {
    clearTimeout(timer);
    timer = 0;
    if (isTried) {
      isTried = false;
      onTry(undefined);
    }
  };
  const isOff = (): boolean => one.getAttribute("aria-disabled") === "true";
  one.addEventListener("pointermove", () => {
    if (timer === 0 && !isPressed && hasMoved() && !isOff()) {
      timer = window.setTimeout(() => {
        // It can be gone by then, and so is whoever wanted to see that.
        isTried = one.offsetParent !== null;
        onTry(isTried ? to : undefined);
      }, STAYS);
    }
  });
  const begin = (): void => {
    end();
    isPressed = false;
  };
  one.addEventListener("pointerleave", begin);
  // When a button goes away below the mouse, nobody says that the mouse has left it. But it comes in once more.
  one.addEventListener("pointerenter", begin);
  one.addEventListener("click", ({ detail }) => {
    isPressed = detail > 0;
    if (!isOff()) {
      // One sees that already, and it only has to stay.
      onSet(to);
    }
    end();
  });
}
