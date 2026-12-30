// The way into an app of several pages. Nothing here asks a browser before somebody calls `play`. So a build can ask the same app what
// each of its pages shows at first.
import { pathWith, searchWith, type Values, type Way, wayOf, waysOf } from "#web/pages/address";
import type { Entry } from "#web/pages/code";
import { goIn, type Going } from "#web/pages/go";
import type { Coming } from "#web/pages/kept";
import type { Pages, PagesOptions, Table } from "#web/pages/page";
import type { How } from "#web/pages/stage";
import type { Options } from "#web/pages/turns";
import { notWhileSaying, saying } from "#web/pages/visit";
import type { Playing } from "#web/start";

/** What an app has said about its pages, for whoever makes files of it. They ask in Node, before any browser does. */
export const saidBy = new WeakMap<
  object,
  { readonly ways: readonly Way<Entry>[]; readonly options: Options }
>();

/**
 * All pages of an app: which one stands at which address, and what they share. In an address, `[id]` can be anything, and what
 * stands behind the `?` can be there: "/dish/[id]?week".
 */
export function pages<Shared extends object, const Address extends `/${string}`>(
  table: Table<Shared, Address>,
  options: PagesOptions<Shared>,
): Pages<Shared, Address> {
  const own = options as unknown as Options;
  const ways = waysOf(table as unknown as Readonly<Record<string, Entry>>);
  let going: Going | undefined;
  let shared: Values | undefined;
  /** What they share begins with `play`, or with the first one who changes something before that. A build only reads this file. */
  const begun = (): Values => (shared ??= saying(() => own.start?.()) ?? {});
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
        shared = { ...begun(), ...change(begun()) };
      }
    },
    reload: () => going?.reload(),
    play: async (root: HTMLElement, how: How = {}): Promise<Omit<Playing, "show" | "place">> => {
      const its = goIn(ways, own, begun(), root, how);
      going = its;
      return {
        ...(await its.begin()),
        wear: its.wear,
        close: () => {
          if (going === its) {
            going = shared = undefined;
          }
          its.close();
        },
      };
    },
  };
  saidBy.set(all, { ways, options: own });
  return all as unknown as Pages<Shared, Address>;
}
