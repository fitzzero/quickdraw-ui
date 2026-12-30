// From page to page without loading: there, back and forward. Whatever a browser would do by itself has to be right here as well.
import type { Setter } from "#engine/screen";
import { type Values, type Way, wayOf, wordsIn } from "#web/pages/address";
import type { On } from "#web/pages/around";
import { codeFor, codeOf, type Entry, load, type Wish } from "#web/pages/code";
import type { Coming } from "#web/pages/entries";
import { type Find, handsIn, pressesIn, toStart } from "#web/pages/links";
import type { How } from "#web/pages/stage";
import { type Options, turnsIn } from "#web/pages/turns";
import { notInShow, safely } from "#web/pages/visit";
import type { Playing } from "#web/start";

export interface Going {
  /** Shows the page of the address, and gives back what runs it as soon as the first one is there. */
  readonly begin: () => Promise<Playing>;
  readonly share: Setter<Values>;
  readonly go: (address: string, coming?: Coming) => void;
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
  const lost = wayOf("", options.nowhere);
  const { around, entries, stage, hasBegun, open, close } = turnsIn(root, options, shared, how, on);
  let stop: ReturnType<NonNullable<Options["follow"]>>;
  let turn = 0;
  /** Somebody wants to be there, and nowhere else. Only the last one counts. */
  const wishFor = (href: string): Wish => {
    const own = ++turn;
    around.wait();
    const { pathname, search } = new URL(href);
    const isWanted = (): boolean => own === turn;
    const waits = (is: boolean): void => {
      if (isWanted()) {
        around.wait(is ? pathname + search : undefined);
      }
    };
    return { href, isWanted, waits };
  };
  const arrive = async (href: string, coming: Coming = "is there"): Promise<void> => {
    const [wish, address] = [wishFor(href), new URL(href)];
    const next = find(address) ?? lost;
    const code = codeOf(next.entry);
    // Without a promise in between, the next page is there before a press is over.
    const page = "then" in code ? await codeFor(wish, code, !hasBegun()) : code;
    if (page && wish.isWanted()) {
      open(next, page, address, coming);
    }
  };
  const go = (address: string, coming: Coming = "goes", link: Element | null = null): void => {
    notInShow();
    const { href, pathname } = new URL(address, location.href);
    const isHere = pathname === location.pathname;
    void arrive(href, coming);
    if (isHere) {
      toStart(root, link);
    }
  };

  on(window, "popstate", () => {
    if (entries.isAt()) {
      // Somebody else had an entry above ours, or one is back before the other page has come.
      wishFor(location.href);
    } else if (entries.isOurs() || find(location)) {
      void arrive(location.href);
    } else {
      // Another app has made this entry, before somebody changed over to this one.
      location.reload();
    }
  });
  // For a reload, only the first of these comes early enough. Safari on a phone doesn't know that one, and may say nothing after the last.
  on(window, "beforeunload pagehide", entries.leave);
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
      return turn ? first : Promise.race([first, arrive(location.href).then(() => first)]);
    },
    share: around.share,
    go,
    wear: stage.wear,
    back: entries.back,
    reload: () => void load(wishFor(location.href), false),
    close: () => {
      over.abort();
      turn += 1;
      safely(() => stop?.());
      close();
    },
  };
}
