// The way into an app of several pages. Nothing here asks a browser before somebody calls `play`. So a build can ask the same app what
// each of its pages shows at first.
import { tell } from "#code-of";
import { pathWith, searchWith, type Values, wayOf, waysOf } from "#web/pages/address";
import type { Entry } from "#web/pages/code";
import { keepInStorage, keptFromStorage, scopeIn } from "#web/pages/device";
import { goIn, type Going } from "#web/pages/go";
import type { Coming } from "#web/pages/kept";
import type { Pages, PagesOptions, Skin, Table } from "#web/pages/page";
import type { How, Options } from "#web/pages/turns";
import { notWhileSaying, saying } from "#web/pages/visit";

/**
 * All pages of an app: which one stands at which address, and what they share. In an address, `[id]` can be anything, and what
 * stands behind the `?` can be there: "/dish/[id]?week".
 */
export function pages<Shared extends object, const Address extends `/${string}`, Look = Skin>(
  table: Table<Shared, Address, Look>,
  options: PagesOptions<Shared, Look>,
): Pages<Shared, Address> {
  const own = options as unknown as Options;
  const ways = waysOf(table as unknown as Readonly<Record<string, Entry>>);
  let going: Going | undefined;
  let initial: Values | undefined;
  let shared: Values | undefined;
  let scope: string | undefined;
  const scopeNow = (): string => (scope ??= scopeIn(ways));
  const initialNow = (): Values => (initial ??= saying(() => own.start?.()) ?? {});
  /** What they share begins with `play`, or with the first one who changes something before that. A build only reads this file. */
  const begun = (): Values =>
    (shared ??= { ...initialNow(), ...keptFromStorage(own.keeps, scopeNow()) });
  const to = (address: string, words: Values = {}): string => {
    const way = ways.find(({ path }) => path === address) ?? wayOf(address, own.nowhere);
    return pathWith(way, words) + searchWith(way, words);
  };
  const goes =
    (coming: Coming) =>
    (address: string, words?: Values): void => {
      notWhileSaying();
      going?.go(to(address, words), coming);
    };
  const all = {
    to,
    go: goes("goes"),
    replace: goes("replaces"),
    back: () => {
      notWhileSaying();
      return going?.back() ?? false;
    },
    set: (change: (now: Values) => Values) => {
      if (going) {
        going.share(change);
      } else {
        const current = begun();
        shared = { ...current, ...change(current) };
        keepInStorage(own.keeps, scopeNow(), initialNow(), shared);
      }
    },
    reload: () => going?.reload(),
    play: async (root: HTMLElement, how: How = {}): ReturnType<Pages<Shared, Address>["play"]> => {
      const start = begun();
      const its = goIn(ways, own, start, { scope: scopeNow(), initial: initialNow() }, root, how);
      going = its;
      return {
        ...(await its.begin()),
        wear: its.wear,
        close: () => {
          if (going === its) {
            going = shared = initial = scope = undefined;
          }
          its.close();
        },
      };
    },
  };
  tell(all, { ways, options: own });
  return all as unknown as Pages<Shared, Address>;
}
