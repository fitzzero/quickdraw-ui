// From page to page without loading: there, back and forward. Whatever a browser would do by itself has to be right here as well.
import type { Setter } from "#engine/screen";
import { inSite, type Values, type Way, wayOf, wordsIn } from "#web/pages/address";
import type { Around, On } from "#web/pages/around";
import { codeFor, codeOf, type Entry, leaves, load, type Wish } from "#web/pages/code";
import {
  keepInStorage,
  type KeepsMap,
  keptFromStorage,
  keyFor,
  storageNow,
} from "#web/pages/device";
import type { Coming } from "#web/pages/kept";
import { type Find, handsIn, pressesIn, toStart } from "#web/pages/links";
import { type How, type Options, type Turns, turnsIn } from "#web/pages/turns";
import { type Loose, safely } from "#web/pages/visit";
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
const isThenable = (value: unknown): value is Promise<unknown> =>
  typeof value === "object" && value !== null && "then" in value;
function arrivals(find: Find, lost: Way<Entry>, turns: Turns): Arrivals {
  const { around, entries, hasBegun, prepare, open } = turns;
  let turn = 0;
  let onWay: readonly [href: string, coming?: Coming] | undefined;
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
      const isFirst = !hasBegun();
      const code = isOld ? load(wish) : codeOf(next.entry);
      // Without a promise in between, the next page is there before a press is over.
      const page: Loose | undefined = "then" in code ? await codeFor(wish, code, isFirst) : code;
      if (page && wish.isWanted()) {
        const skin = prepare(next, page, address);
        if (isThenable(skin)) {
          const ready = await codeFor(
            wish,
            skin.then(() => page),
            isFirst,
          );
          if (!ready) {
            return;
          }
        }
      }
      if (page && wish.isWanted()) {
        onWay = undefined;
        open(next, page, address, wish.coming);
      }
    } catch (error) {
      wish.waits(false);
      if (wish.isWanted() && hasBegun()) {
        entries.restore();
      }
      throw error;
    } finally {
      clearTimeout(late);
    }
  };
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

export interface Device {
  readonly scope: string;
  readonly initial: Values;
}

function listenStorage(on: On, keeps: KeepsMap | undefined, device: Device, around: Around): void {
  if (!keeps) {
    return;
  }
  const keys = new Set(
    Object.entries(keeps)
      .filter(([, allowed]) => allowed !== undefined)
      .map(([name]) => keyFor(device.scope, name)),
  );
  on(window, "storage", (raw) => {
    const event = raw as StorageEvent;
    if (event.storageArea && event.storageArea !== storageNow()) {
      return;
    }
    if (event.key !== null && !keys.has(event.key)) {
      return;
    }
    const kept = keptFromStorage(keeps, device.scope);
    const now = around.now();
    const diff: Record<string, unknown> = {};
    for (const [name, allowed] of Object.entries(keeps)) {
      if (!allowed) {
        continue;
      }
      const next = name in kept ? kept[name] : device.initial[name];
      if (!Object.is(now[name], next)) {
        diff[name] = next;
      }
    }
    if (Object.keys(diff).length > 0) {
      around.share(() => diff);
    }
  });
}

export function goIn(
  ways: readonly Way<Entry>[],
  options: Options,
  shared: Values,
  device: Device,
  root: HTMLElement,
  how: How,
): Going {
  const over = new AbortController();
  const on = listener(over.signal);
  const find: Find = (address) => ways.find((way) => wordsIn(way, address));
  const turns = turnsIn(root, options, shared, device.initial, how, on);
  const { around, entries, stage } = turns;
  const arriving = arrivals(find, wayOf("", options.nowhere), turns);
  const { arrive } = arriving;
  let stop: ReturnType<NonNullable<Options["follow"]>>;
  const share: Setter<Values> = (change) => {
    around.share(change);
    keepInStorage(options.keeps, device.scope, device.initial, around.now());
  };
  const go = (address: string, coming: Coming, link: Element | null = null): void => {
    const { href, pathname } = new URL(address, location.href);
    const isHere = pathname === location.pathname;
    void arrive(href, coming);
    if (isHere) {
      toStart(root, link);
    }
  };

  listenStorage(on, options.keeps, device, around);
  on(window, "popstate", () => {
    if (entries.isBack()) {
      arriving.stay();
      entries.changed();
    } else if (entries.isOurs() || find(location)) {
      void arrive(location.href);
    } else {
      location.reload();
    }
  });
  on(window, "beforeunload pagehide", entries.leave);
  on(window, "beforeunload", leaves);
  on(document, "visibilitychange", () => document.hidden && entries.leave());
  on(window, "pagehide", () => around.wait());
  on(root, "scroll focusin", entries.soon);
  handsIn(root, on, find, ({ entry }) => void codeOf(entry));
  return {
    begin: () => {
      const { first } = stage;
      void first.then(() =>
        pressesIn(root, on, find, (link) => go(link.href, "goes", link), entries.write),
      );
      stop = safely(() => options.follow?.(share));
      return arriving.hasBegun()
        ? first
        : Promise.race([first, arrive(location.href).then(() => first)]);
    },
    share,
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
