// Keys that move a list, such as Page Down. With them, a browser moves what has the focus, or something around that, or
// the whole document. But a page fills its window, so there the document can't move, and what can is a list somewhere in
// it.
import { isField, isList, isRange } from "#web/focus";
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
/** Closer than this, it's there. Safari only scrolls by whole pixels, and can't always get to the very end. */
const CLOSE = 1.5;

export class Turning {
  /** Where the last key has sent a list, while that is on its way. Whoever presses twice gets twice as far. */
  private last: { readonly view: Element; readonly to: number; readonly until: number } | undefined;
  private readonly signal: AbortSignal;
  constructor(signal: AbortSignal) {
    this.signal = signal;
  }

  /**
   * After everybody else has heard of the key. An app can use it for something of its own, and says so as it would to a
   * browser: with `preventDefault`.
   */
  hear(twin: Twin, event: KeyboardEvent): void {
    const { target, shiftKey, key } = event;
    const way = shiftKey ? (key === " " ? "back" : undefined) : WAYS.get(key);
    const element = target instanceof Element ? target : null;
    if (way && element && !needsIt(element, key)) {
      const go = (): void => {
        const isFree = !this.signal.aborted && !event.defaultPrevented;
        if (isFree && !movesByItself(element) && this.turn(twin, way, element)) {
          // There can be another page beside this one.
          event.preventDefault();
        }
      };
      if (isField(element)) {
        // Some browsers also move what is around a field, and the cursor in it. Only while the key is going on can one stop
        // that. The window hears of it last, and this comes after all others there.
        const last = (now: Event): void => (now === event ? go() : undefined);
        window.addEventListener("keydown", last, { once: true, signal: this.signal });
      } else {
        setTimeout(go);
      }
    }
  }
  /**
   * Moves the largest list that one can reach, or the one around a field that somebody is in. Below a dialog, nobody
   * reaches anything. One that is at its end already leaves the key to others.
   */
  private turn(twin: Twin, way: Way, element: Element): boolean {
    const all = scrollersIn(twin).filter(
      ({ view, isAcross }) => !isAcross && canMove(view) && !view.closest("[inert]"),
    );
    const around = isField(element)
      ? all.filter(({ view }) => view.contains(element)).at(-1)
      : undefined;
    const found = around ?? all.sort((one, other) => sizeOf(other) - sizeOf(one))[0];
    if (!found) {
      return false;
    }
    const { view, isHanging, by } = found;
    const { clientHeight: high, scrollHeight } = view;
    const long = scrollHeight - high;
    const [first, last] = isHanging ? [-long, 0] : [0, long];
    const now = performance.now();
    const { last: sent } = this;
    const isOnItsWay = sent?.view === view && now < sent.until && !isClose(sent.to, by);
    const from = isOnItsWay ? sent.to : by;
    const page = Math.max(high * PART, high - STAYS);
    const goal = { on: from + page, back: from - page, start: first, end: last }[way];
    const to = Math.min(last, Math.max(first, goal));
    if (!isOnItsWay && isClose(to, by)) {
      return false;
    }
    this.last = { view, to, until: now + LONG };
    const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    view.scrollTo({ top: to, behavior: isCalm ? "instant" : "smooth" });
    return true;
  }
}
const sizeOf = ({ view }: Scroller): number => view.clientWidth * view.clientHeight;
const isClose = (one: number, other: number): boolean => Math.abs(one - other) < CLOSE;

/**
 * Whether what has the focus uses this key itself. In a field, one only turns a page when it has more lines than one sees. And in a list,
 * each of these keys leads to another entry, or opens it. On a slider, all but one of them move the knob.
 */
const needsIt = (element: Element, key: string): boolean =>
  isField(element)
    ? !key.startsWith("Page") || canMove(element)
    : isRange(element)
      ? key !== " "
      : isList(element) || (key === " " && element.matches("button,input"));
/**
 * Whether a browser moves something for that: what has the focus, something around it, or the whole document. Not all of
 * them do so for a list around a field, so that one is up to us.
 */
function movesByItself(element: Element): boolean {
  const { documentElement: whole, body } = document;
  // When nothing has the focus, the body only stands for the document.
  let now = element === body ? null : element;
  for (; now && now !== whole; now = aroundOf(now)) {
    if (canMove(now) && !(isField(element) && now.matches(".v,.w"))) {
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
