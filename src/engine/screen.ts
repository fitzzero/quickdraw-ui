// A screen that runs: plain data as its state, and a function that says what to show for it. The state
// belongs to whoever opened the screen. Two of the same share nothing, and a closed one leaves
// nothing behind.
import type { Filled } from "#draw/fill";

/** Changes the state. `now` is what is true at that moment, also when an answer comes late. */
export type Setter<S> = (change: (now: S) => Partial<S>) => void;
export interface Screen<S extends object> {
  /** What is true when it opens. */
  readonly start: () => S;
  /** Live data. It runs once when the screen opens, and what it gives back runs when that closes. */
  readonly follow?: (set: Setter<S>) => () => void;
  /** What to show for a state. It changes nothing and asks for nothing. */
  readonly show: (now: S, set: Setter<S>) => Filled;
}
/** A screen that somebody has opened. */
export interface Opened {
  /** What it shows right now. */
  readonly show: () => Filled;
  readonly close: () => void;
}

/** What whoever does it hears. Several pages (src/web/pages) say the same. */
export const TOO_EARLY =
  "Too early: this page still says what to show. Do it on a press, or in `follow`.";
/** `onChange` hears about every change of the state. Then it's time to call `show` again. */
export function open<S extends object>(screen: Screen<S>, onChange: () => void): Opened {
  let now = screen.start();
  let isShowing = false;
  let isOpen = true;
  const set: Setter<S> = (change) => {
    if (isShowing) {
      throw new Error(TOO_EARLY);
    }
    if (!isOpen) {
      return;
    }
    const next = { ...now, ...change(now) };
    if (Object.keys(next).some((key) => !Object.is(next[key as keyof S], now[key as keyof S]))) {
      now = next;
      onChange();
    }
  };
  const stop = screen.follow?.(set);
  return {
    show: () => {
      isShowing = true;
      try {
        return screen.show(now, set);
      } finally {
        isShowing = false;
      }
    },
    close: () => {
      isOpen = false;
      stop?.();
    },
  };
}
