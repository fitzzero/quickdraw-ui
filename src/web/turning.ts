// Keys that move a list, such as Page Down. With them, a browser moves what has the focus, or something around that, or
// the whole document. But a page fills its window, so there the document can't move, and what can is a list somewhere in
// it.
import { type Scroller, scrollersIn } from "#web/scroller";
import type { Twin } from "#web/twin";

type Way = "on" | "back" | "start" | "end";
const WAYS = new Map<string, Way>([
  [" ", "on"],
  ["PageDown", "on"],
  ["PageUp", "back"],
  ["Home", "start"],
  ["End", "end"],
]);
/** So much of what one sees goes by with each page. At most so many pixels stay, so nobody loses the line. */
const [PART, STAYS] = [0.875, 40];
/** So long, a list can take to get there, in milliseconds. */
const LONG = 500;

export class Turning {
  /** Where the last key has sent a list, while that is on its way. Whoever presses twice gets twice as far. */
  private last: { readonly view: Element; readonly to: number; readonly until: number } | undefined;

  /**
   * After everybody else has heard of the key. An app can use it for something of its own, and says so as it would to a
   * browser: with `preventDefault`.
   */
  hear(twin: Twin, event: KeyboardEvent): void {
    const { target, shiftKey, key } = event;
    const way = shiftKey ? (key === " " ? "back" : undefined) : WAYS.get(key);
    const element = target instanceof Element ? target : null;
    if (way && element && !needsIt(element, key)) {
      setTimeout(() => {
        if (!event.defaultPrevented && !movesByItself(element) && this.turn(twin, way)) {
          // There can be another page beside this one.
          event.preventDefault();
        }
      });
    }
  }
  /** Moves the largest list that one can reach. Below a dialog, nobody reaches anything. */
  private turn(twin: Twin, way: Way): boolean {
    const [largest] = scrollersIn(twin)
      .filter(({ view, isAcross }) => !isAcross && canMove(view) && !view.closest("[inert]"))
      .sort((one, other) => sizeOf(other) - sizeOf(one));
    if (!largest) {
      return false;
    }
    const { view, isHanging, by } = largest;
    const { clientHeight: high, scrollHeight } = view;
    const long = scrollHeight - high;
    const [first, last] = isHanging ? [-long, 0] : [0, long];
    const now = performance.now();
    const isOnItsWay = this.last?.view === view && now < this.last.until;
    const from = isOnItsWay && this.last ? this.last.to : by;
    const page = Math.max(high * PART, high - STAYS);
    const goal = { on: from + page, back: from - page, start: first, end: last }[way];
    const to = Math.min(last, Math.max(first, goal));
    this.last = { view, to, until: now + LONG };
    const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    view.scrollTo({ top: to, behavior: isCalm ? "instant" : "smooth" });
    return true;
  }
}
const sizeOf = ({ view }: Scroller): number => view.clientWidth * view.clientHeight;

/** Whether what has the focus uses this key itself. A field has only one line, so nobody turns a page in there. */
const needsIt = (element: Element, key: string): boolean =>
  element.matches("input") ? !key.startsWith("Page") : key === " " && element.matches("button");
/** Whether a browser moves something for that: what has the focus, something around it, or the whole document. */
function movesByItself(element: Element): boolean {
  const { documentElement: whole, body } = document;
  // When nothing has the focus, the body only stands for the document.
  let now = element === body ? null : element;
  for (; now && now !== whole; now = aroundOf(now)) {
    if (canMove(now)) {
      return true;
    }
  }
  // The window takes that from the one or the other.
  const [first, second] = [overflowOf(whole), overflowOf(body)];
  return isLong(whole) && !/hidden|clip/.test(first === "visible" ? second : first);
}
const aroundOf = (element: Element): Element | null => {
  const root = element.getRootNode();
  return element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
};
const isLong = ({ scrollHeight, clientHeight }: Element): boolean =>
  scrollHeight > clientHeight + 1;
const overflowOf = (element: Element): string => getComputedStyle(element).overflowY;
const canMove = (element: Element): boolean =>
  isLong(element) && /auto|scroll/.test(overflowOf(element));
