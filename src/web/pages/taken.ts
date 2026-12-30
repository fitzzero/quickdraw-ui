// What a function has taken out of an object. When none of that is another one, it needn't run again.
import type { Values } from "#web/pages/address";

export interface Again<T> {
  /** What it gives for this. It only runs when something that it has taken is another one by now. Until it has come to its end, that's nothing. */
  readonly of: (now: Values) => T | undefined;
  /** The last one is over. */
  readonly end: () => void;
}
/** What somebody has taken, by its name. */
type Taken = Map<string, unknown>;
/** No value has this name. Whoever takes all that is there also has to hear of a name that only comes later. */
const NAMES = "";
const namesOf = (values: Values): string => String(Object.keys(values));

/** Writes down what somebody takes out of this. What stands in `apart` does that by itself. */
const watched = (values: Values, taken: Taken, apart: Values = {}): Values =>
  new Proxy(values, {
    get: (_, name: string) => {
      if (name in apart) {
        return apart[name];
      }
      taken.set(name, values[name]);
      return values[name];
    },
    ownKeys: () => {
      taken.set(NAMES, namesOf(values));
      return Object.keys(values);
    },
  });
const isSame = (taken: Taken, now: Values): boolean =>
  [...taken].every(([name, value]) => Object.is(name === NAMES ? namesOf(now) : now[name], value));

/** What stands below these names by now, and nothing else. So a function that takes all of it has taken no more than its type promises. */
export const only = (names: Values, now: Values): Values =>
  Object.fromEntries(Object.keys(names).map((name) => [name, now[name]]));

/** Goes on until nothing is left to do. Whoever changes what they go by themselves comes to rest long before that number, or never. */
export function untilRest(isDone: () => boolean, goOn: () => void): void {
  for (let left = 100; !isDone(); left -= 1) {
    if (!left) {
      throw new Error("This never comes to rest: each `follow` changes what it goes by");
    }
    goOn();
  }
}
/**
 * `end` is called for the last one, before the next one comes and when all of it is over. While one of them runs or ends, it can change
 * something itself. The next one hears of that, once this one has come to its end.
 */
export function again<T>(run: (now: Values) => T, end?: (last: T) => void): Again<T> {
  /** Out of `here`, it counts one by one: whoever only asks where somebody has come from doesn't care how wide the window is. */
  let taken: readonly [all: Taken, here: Taken] | undefined;
  let last: readonly [T] | undefined;
  /** What is true by now. */
  let newest: Values = {};
  let [isBusy, isOver] = [false, false];
  const hereNow = (): Values => newest["here"] as Values;
  const isRight = (): boolean =>
    taken !== undefined && isSame(taken[0], newest) && isSame(taken[1], hereNow());
  const stop = (): void => {
    const before = last;
    last = undefined;
    if (before) {
      end?.(before[0]);
    }
  };
  const runAgain = (): void => {
    stop();
    // To end the last one can have led somebody elsewhere.
    if (!isOver) {
      taken = [new Map(), new Map()];
      last = [run(watched(newest, taken[0], { here: watched(hereNow(), taken[1]) }))];
    }
  };
  return {
    of: (now) => {
      newest = now;
      if (!isBusy) {
        isBusy = true;
        try {
          untilRest(() => isOver || isRight(), runAgain);
        } finally {
          isBusy = false;
          if (isOver || !isRight()) {
            stop();
          }
        }
      }
      return last?.[0];
    },
    end: () => {
      isOver = true;
      stop();
    },
  };
}
