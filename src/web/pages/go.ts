// From page to page without loading: there, back and forward. Whatever a browser would do by itself has to be right here as well.
import type { Setter } from "#engine/screen";
import { inSite, type Values, type Way, wayOf, wordsIn } from "#web/pages/address";
import type { On } from "#web/pages/around";
import { codeFor, codeOf, type Entry, leaves, load, type Wish } from "#web/pages/code";
import type { Coming } from "#web/pages/kept";
import { type Find, handsIn, pressesIn, toStart } from "#web/pages/links";
import type { How } from "#web/pages/stage";
import { type Options, type Turns, turnsIn } from "#web/pages/turns";
import { safely } from "#web/pages/visit";
import type { Playing } from "#web/start";

export interface Going {
  /** Shows the page of the address, and gives back what runs it as soon as the first one is there. */
  readonly begin: () => Promise<Playing>;
  readonly share: Setter<Values>;
  readonly go: (address: string, coming: Coming) => void;
  readonly back: () => boolean;
  readonly reload: () => void;
  readonly wear: Playing["wear"];
  readonly close: () => void;
}
/** Listens for as long as the app is there. */
const listener =
  (signal: AbortSignal): On =>
  (where, names, then) => {
    for (const name of names.split(" ")) {
      // Scrolling doesn't come up to the page from what scrolls in it.
      where.addEventListener(name, then, { signal, capture: name === "scroll" });
    }
  };
/** Whoever waits longer than this for the next page wonders. */
const LATE = 1000;
interface Arrivals {
  /** Shows the page of this address as soon as its code is there. Only the last address counts. */
  readonly arrive: (href: string, coming?: Coming) => Promise<void>;
  /** They stay on the page that is there. */
  readonly stay: () => void;
  /** Loads for real wherever somebody is, or goes from now on. */
  readonly reload: () => void;
  /** Whether somebody has gone anywhere yet. */
  readonly hasBegun: () => boolean;
  readonly end: () => void;
}
function arrivals(find: Find, lost: Way<Entry>, { around, hasBegun, open }: Turns): Arrivals {
  let turn = 0;
  /** The address that somebody is on the way to. */
  let onWay: readonly [href: string, coming?: Coming] | undefined;
  /** Nothing that this tab has of the app counts any more. */
  let isOld = false;
  const wishFor = (href: string, coming: Coming = "is there"): Wish => {
    const own = ++turn;
    onWay = [href, coming];
    around.wait();
    const { pathname, search } = new URL(href);
    const isWanted = (): boolean => own === turn;
    const waits = (is: boolean): void => {
      if (isWanted()) {
        onWay = is ? onWay : undefined;
        around.wait(is ? inSite(pathname) + search : undefined);
      }
    };
    return { href, coming, isWanted, waits };
  };
  const arrive: Arrivals["arrive"] = async (href, coming) => {
    const wish = wishFor(href, coming);
    const late = setTimeout(wish.waits, LATE, true);
    try {
      const address = new URL(href);
      const next = find(address) ?? lost;
      const code = isOld ? load(wish) : codeOf(next.entry);
      // Without a promise in between, the next page is there before a press is over.
      const page = "then" in code ? await codeFor(wish, code, !hasBegun()) : code;
      if (page && wish.isWanted()) {
        onWay = undefined;
        open(next, page, address, wish.coming);
      }
    } catch (error) {
      // The page before is still there, and nobody waits for this one any more.
      wish.waits(false);
      throw error;
    } finally {
      clearTimeout(late);
    }
  };
  /** Whoever is on the way to another page gets that one. */
  const anew = (): void => void arrive(...(onWay ?? [location.href]));
  return {
    arrive,
    stay: () => {
      wishFor(location.href).waits(false);
      if (isOld) {
        anew();
      }
    },
    reload: () => {
      isOld = true;
      anew();
    },
    hasBegun: () => turn > 0,
    end: () => {
      turn += 1;
    },
  };
}

export function goIn(
  ways: readonly Way<Entry>[],
  options: Options,
  shared: Values,
  root: HTMLElement,
  how: How,
): Going {
  const over = new AbortController();
  const on = listener(over.signal);
  const find: Find = (address) => ways.find((way) => wordsIn(way, address));
  const turns = turnsIn(root, options, shared, how, on);
  const { around, entries, stage } = turns;
  const arriving = arrivals(find, wayOf("", options.nowhere), turns);
  const { arrive } = arriving;
  let stop: ReturnType<NonNullable<Options["follow"]>>;
  const go = (address: string, coming: Coming, link: Element | null = null): void => {
    const { href, pathname } = new URL(address, location.href);
    const isHere = pathname === location.pathname;
    void arrive(href, coming);
    if (isHere) {
      toStart(root, link);
    }
  };

  on(window, "popstate", () => {
    if (entries.isBack()) {
      // Somebody else had an entry above ours, or one is back before the other page has come.
      arriving.stay();
    } else if (entries.isOurs() || find(location)) {
      void arrive(location.href);
    } else {
      // Another app has made this entry, before somebody changed over to this one.
      location.reload();
    }
  });
  // For a reload, only the first of these comes early enough. Safari on a phone doesn't know that one, and may say nothing after the last.
  on(window, "beforeunload pagehide", entries.leave);
  on(window, "beforeunload", leaves);
  on(document, "visibilitychange", () => document.hidden && entries.leave());
  // A browser can bring all of this back as it was, and by then nobody waits for the page that they have been to.
  on(window, "pagehide", () => around.wait());
  on(root, "scroll focusin", entries.soon);
  // The code of a page can be there by the time that somebody presses.
  handsIn(root, on, find, ({ entry }) => void codeOf(entry));
  return {
    begin: () => {
      const { first } = stage;
      // The player hears of a press before this does. Afterwards, there can be another page.
      void first.then(() =>
        pressesIn(root, on, find, (link) => go(link.href, "goes", link), entries.write),
      );
      stop = safely(() => options.follow?.(around.share));
      // That can have sent somebody elsewhere, such as to a sign-in. Then nobody asks for the page of the address. And whoever is sent
      // elsewhere right after this sees that page first.
      return arriving.hasBegun()
        ? first
        : Promise.race([first, arrive(location.href).then(() => first)]);
    },
    share: around.share,
    go,
    wear: stage.wear,
    back: entries.back,
    reload: arriving.reload,
    close: () => {
      over.abort();
      arriving.end();
      safely(() => stop?.());
      turns.close();
    },
  };
}
