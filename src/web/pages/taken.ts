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
  });
const isSame = (taken: Taken, now: Values): boolean =>
  [...taken].every(([name, value]) => Object.is(now[name], value));

/** `end` is called for the last one, before the next one comes and when all of it is over. */
export function again<T>(run: (now: Values) => T, end?: (last: T) => void): Again<T> {
  /** Out of `here`, it counts one by one: whoever only asks where somebody has come from doesn't care how wide the window is. */
  let taken: readonly [all: Taken, here: Taken] | undefined;
  let last: readonly [T] | undefined;
  const stop = (): void => {
    const before = last;
    [taken, last] = [undefined, undefined];
    if (before) {
      end?.(before[0]);
    }
  };
  return {
    end: stop,
    of: (now) => {
      const here = now["here"] as Values;
      if (!taken || !isSame(taken[0], now) || !isSame(taken[1], here)) {
        stop();
        const own = [new Map(), new Map()] as const;
        // While it runs, it can hear of something new, and that leads back to here.
        taken = own;
        const its = run(watched(now, own[0], { here: watched(here, own[1]) }));
        if (taken === own) {
          last = [its];
        } else {
          // Or it has led somebody elsewhere, and then it was over before it had begun.
          end?.(its);
        }
      }
      return last?.[0];
    },
  };
}
