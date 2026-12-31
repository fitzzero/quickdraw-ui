// Somebody is on a page. What is true there is one object: what all pages share, the words of the address, and what only this page
// has. When the page gives another one for its place, that one begins in here, and ends as soon as the page has something itself.
import type { Filled } from "#draw/fill";
import { type Setter, TOO_EARLY } from "#engine/screen";
import type { Skin } from "#skin/skin";
import type { Values } from "#web/pages/address";
import type { About } from "#web/pages/page";
import { again, only, untilRest } from "#web/pages/taken";

export type { About } from "#web/pages/page";

/** What ends live data. */
type Stop = (() => void) | null | undefined;
/** A page as whoever runs it sees it. Which state it has, only its own code knows. */
export interface Loose {
  readonly tab: string | ((now: Values) => string);
  /** Only a build asks for that. */
  readonly about?: string | About | ((now: Values) => string | About | undefined) | undefined;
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
/** For a page on which nobody is, because it only says what it shows at first. */
export const NOBODY: Heard = { changed: () => undefined, step: () => undefined };

/** A page says something about itself right now. */
let isSaying = false;
/** Until it has said that, nobody changes anything, nor goes anywhere. Or one would be somewhere else by half. */
export function notWhileSaying(): void {
  if (isSaying) {
    throw new Error(TOO_EARLY);
  }
}
/** Runs what a page says about itself: how it begins, what it shows, what stands in the tab, and what it wears. */
export function saying<T>(run: () => T): T {
  const before = isSaying;
  isSaying = true;
  try {
    return run();
  } finally {
    isSaying = before;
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
  let now: Values = { ...saying(() => page.start?.(around, before)), ...around };
  /** What the page gives for that. Nothing, as soon as something is different. */
  let shown: Filled | Loose | undefined;
  /** The page that stands in the place of this one, and those that did so before, for as long as they haven't come to their end. */
  let inside: Visit | undefined;
  const gone: Visit[] = [];
  let [hasBegun, isOver] = [false, false];
  const put = (change: Values): void => {
    notWhileSaying();
    if (!isOver && Object.keys(change).some((name) => !Object.is(now[name], change[name]))) {
      [now, shown] = [{ ...now, ...change }, undefined];
      follow();
      heard.changed();
    }
  };
  const set: Setter<Values> = (change) => put(change(now));
  const step: Setter<Values> = (change) => {
    notWhileSaying();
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
  const show = steady(() => saying(() => page.show(now, set, step)));
  /** What ends there can lead somebody elsewhere. So that never happens in the middle of a picture. */
  const endGone = (): void => {
    for (const one of gone.splice(0)) {
      one.end();
    }
  };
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
            endGone();
            begun = isOver ? undefined : inside;
            begun?.begin();
          },
        ),
      );
    },
    tab: steady(() => saying(() => (typeof page.tab === "string" ? page.tab : page.tab(now)))),
    look: steady(() => {
      shown ??= show();
      if (inside?.page !== shown) {
        if (inside) {
          gone.push(inside);
        }
        inside = "drawing" in shown ? undefined : visitOf(shown, around, heard);
      }
      return inside?.look() ?? ([all, shown as Filled] as const);
    }),
    end: () => {
      isOver = true;
      endGone();
      inside?.end();
      live.end();
    },
  };
  return all;
}
