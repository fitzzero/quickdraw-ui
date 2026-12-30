// Somebody is on a page. What is true there is one object: what all pages share, the words of the address, and what only this page
// has. When the page gives another one for its place, that one begins in here, and ends as soon as the page has something itself.
import type { Filled } from "#draw/fill";
import { type Setter, TOO_EARLY } from "#engine/screen";
import type { Skin } from "#skin/skin";
import type { Values } from "#web/pages/address";
import { again, only, untilRest } from "#web/pages/taken";

/** What ends live data. */
type Stop = (() => void) | null | undefined;
/** A page as whoever runs it sees it. Which state it has, only its own code knows. */
export interface Loose {
  readonly tab: string | ((now: Values) => string);
  readonly skin?: Skin | ((now: Values) => Skin) | undefined;
  readonly start?: ((now: Values, before: Values | undefined) => Values) | undefined;
  readonly follow?: ((set: Setter<Values>, now: Values) => Stop) | undefined;
  readonly show: (now: Values, set: Setter<Values>, step: Setter<Values>) => Filled | Loose;
}
export interface Visit {
  readonly page: Loose;
  /** All that is true on this page. */
  readonly now: () => Values;
  /** Something around the page is another one now. Whatever stands in its place hears of it, too. */
  readonly hear: (change: Values) => void;
  /** Its live data begins, unless it has, and that of whatever stands in its place. */
  readonly begin: () => void;
  /** What stands in the browser's tab. */
  readonly tab: () => string;
  /** What one sees, and whose that is. */
  readonly look: () => readonly [seen: Visit, filled: Filled];
  readonly end: () => void;
}
/** Who hears of what happens on a page. */
export interface Heard {
  /** Something is different now. */
  readonly changed: () => void;
  /** What stands behind the `?` has to change, in an entry of the history of its own. */
  readonly step: (change: Values) => void;
}

/** A page says right now what to show. */
let isShowing = false;
/** Until it has said that, nobody changes anything, nor goes anywhere. Or one would be somewhere else by half. */
export function notInShow(): void {
  if (isShowing) {
    throw new Error(TOO_EARLY);
  }
}
/** Live data that has a mistake costs nobody the page. The browser hears of it. */
export function safely<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch (error) {
    reportError(error);
    return undefined;
  }
}
/** When this fails, what it has given last still counts, as with any screen. Whoever has never got anything hears of it themselves. */
function steady<T>(run: () => T): () => T {
  let last: readonly [T] | undefined;
  return () => {
    try {
      last = [run()];
    } catch (error) {
      if (!last) {
        throw error;
      }
      reportError(error);
    }
    return last[0];
  };
}

export function visitOf(page: Loose, around: Values, heard: Heard, before?: Values): Visit {
  // A page may give back all that was true before. What is around it by now is stronger.
  let now: Values = { ...page.start?.(around, before), ...around };
  /** What the page gives for that. Nothing, as soon as something is different. */
  let shown: Filled | Loose | undefined;
  /** The page that stands in the place of this one. */
  let inside: Visit | undefined;
  let [hasBegun, isOver] = [false, false];
  const put = (change: Values): void => {
    notInShow();
    if (!isOver && Object.keys(change).some((name) => !Object.is(now[name], change[name]))) {
      [now, shown] = [{ ...now, ...change }, undefined];
      follow();
      heard.changed();
    }
  };
  const set: Setter<Values> = (change) => put(change(now));
  const step: Setter<Values> = (change) => {
    notInShow();
    if (!isOver) {
      heard.step(change(now));
    }
  };
  const live = again<Stop>(
    (own) => safely(() => page.follow?.(set, own)),
    (stop) => safely(() => stop?.()),
  );
  const follow = (): void => {
    if (hasBegun) {
      // None of its own state, as its type says. Whoever takes all the rest there would begin anew with each answer.
      safely(() => live.of(only(around, now)));
    }
  };
  const show = steady(() => {
    isShowing = true;
    try {
      return page.show(now, set, step);
    } finally {
      isShowing = false;
    }
  });
  const all: Visit = {
    page,
    now: () => now,
    hear: (change) => {
      around = { ...around, ...change };
      inside?.hear(change);
      put(change);
    },
    begin: () => {
      hasBegun = true;
      follow();
      // What that has changed can lead to another page in the place of this one, whose live data can do the same.
      let begun: Visit | null | undefined = null;
      safely(() =>
        untilRest(
          () => isOver || (all.look() && inside === begun),
          () => {
            begun = inside;
            begun?.begin();
          },
        ),
      );
    },
    tab: steady(() => (typeof page.tab === "string" ? page.tab : page.tab(now))),
    look: steady(() => {
      shown ??= show();
      if (inside?.page !== shown) {
        inside?.end();
        inside = "drawing" in shown ? undefined : visitOf(shown, around, heard);
      }
      return inside?.look() ?? ([all, shown as Filled] as const);
    }),
    end: () => {
      isOver = true;
      inside?.end();
      live.end();
    },
  };
  return all;
}
