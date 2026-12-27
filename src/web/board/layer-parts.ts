// What the parts of the editor have in common: each of them shows how it is now, and says what somebody wants instead. The
// mouse over one of them only asks what that would be like, and the board shows it.
import { type Icon, iconOf } from "#web/board/icons";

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
/**
 * Whether the mouse itself has moved. A browser also says so when something else has gone from below it, such as a list, and
 * nobody has looked for what is there now.
 */
export const hasMoved = ({ pointerType, movementX, movementY }: PointerEvent): boolean =>
  pointerType !== "touch" && (movementX !== 0 || movementY !== 0);
/** So many milliseconds a mouse stays before the board shows anything. One that only passes by means something else. */
export const STAYS = 70;
/** The mouse over a button shows what a press would do. */
export function tries<T>(one: HTMLElement, to: T, { onTry, onSet }: Wants<T>): void {
  let [isTried, timer] = [false, 0];
  const leave = (): void => {
    clearTimeout(timer);
    timer = 0;
    if (isTried) {
      isTried = false;
      onTry(undefined);
    }
  };
  one.addEventListener("pointermove", (event) => {
    if (timer === 0 && hasMoved(event) && one.getAttribute("aria-disabled") !== "true") {
      timer = window.setTimeout(() => {
        isTried = true;
        onTry(to);
      }, STAYS);
    }
  });
  one.addEventListener("pointerleave", leave);
  one.addEventListener("click", () => {
    leave();
    if (one.getAttribute("aria-disabled") !== "true") {
      onSet(to);
    }
  });
}
