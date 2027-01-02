// The way through the pages, as the browser keeps it. Each entry of its history says where somebody is on its page, and where they have
// come from. The address says what they look at.
import { inSite, withoutHash } from "#web/pages/address";
import { loadNow } from "#web/pages/code";
import { type Coming, type Kept, keepAt, keptNow, newKept, relativeOf } from "#web/pages/kept";
import { newNewest } from "#web/pages/newest";
import type { PagePlace } from "#web/place";

/** Somebody comes to an address. */
export interface Come {
  readonly from: string | undefined;
  /**
   * Its page can be there now. `then` hears where they were on it, or that they begin at its start. When the browser has had enough of
   * new addresses, it loads this one for real instead.
   */
  readonly enter: (then: (at: PagePlace | "start" | undefined) => void) => void;
}
export interface Entries {
  /** The browser has led to an entry. Says whether it's that of the page that is there, also when somebody else has put one above it. */
  readonly isBack: () => boolean;
  /** Whether one of our pages has been at the entry where the browser is, or it's only another # of the page that is there. */
  readonly isOurs: () => boolean;
  /** Nothing changes before `enter`. `isSame` says that it's still the page that is there. */
  readonly come: (href: string, coming: Coming, isSame: boolean) => Come;
  /** The address says the same as the page, and its entry where somebody is there. */
  readonly write: () => void;
  /** Somebody is elsewhere on the page. */
  readonly soon: () => void;
  /** Something on the page is another one. The address only hears of that when it has to say something else then. */
  readonly changed: () => void;
  /**
   * The browser may be about to load something else, or this page again. So its entry says where somebody is right now, and the address
   * only follows if they stay after all: with another one, Chrome and Safari forget all that they keep there when it's a reload.
   */
  readonly leave: () => void;
  /** Something else that one looks at, in an entry of its own, if the browser takes it. */
  readonly step: (search: string) => void;
  /** Goes back to the page before this one, and says whether there is one. */
  readonly back: () => boolean;
  /** Brings the browser back to the active page's entry when a popstate arrival failed. */
  readonly restore: () => void;
  readonly close: () => void;
}
/**
 * So long nothing changes before the address says it. Safari takes 100 of them in ten seconds, and Chrome 200. With live data, there may
 * be no rest for hours, so it never waits longer than the second number.
 */
const [REST, LATEST] = [500, 2000];

/** Newer browsers say at which of its entries a tab is. */
const indexNow = (): number =>
  (window as { navigation?: { readonly currentEntry: { readonly index: number } | null } })
    .navigation?.currentEntry?.index ?? Number.POSITIVE_INFINITY;
const hereNow = (): string => relativeOf(location.href);

/** Calls this once somebody rests, or after a while. */
function resting(then: () => void): readonly [begin: () => void, stop: () => void] {
  let rest = 0;
  let latest = 0;
  return [
    () => {
      clearTimeout(rest);
      rest = window.setTimeout(then, REST);
      latest ||= window.setTimeout(then, LATEST);
    },
    () => {
      clearTimeout(rest);
      clearTimeout(latest);
      latest = 0;
    },
  ];
}

function stampSpot(
  one: Kept,
  base: number | undefined,
  isFirst: boolean,
  stepCount: number,
  coming: Coming,
  same: boolean,
): Kept {
  const nav = indexNow();
  const add = Number(coming === "goes");
  const spot = Number.isInteger(nav)
    ? nav + add
    : coming === "is there" && !same
      ? isFirst
        ? 0
        : undefined
      : base === undefined
        ? undefined
        : base + stepCount + add;
  return spot === undefined ? one : { ...one, spot };
}

function restoreEntry(
  kept: Kept,
  address: string,
  navSpot: number,
  isLed: boolean,
  wasGoing: boolean,
): boolean {
  if (!isLed && hereNow() === address) {
    return false;
  }
  const nav = navSpot - indexNow();
  const now = keptNow();
  const delta = Number.isInteger(nav)
    ? nav
    : kept.spot === undefined || now?.spot === undefined
      ? wasGoing
        ? kept.out
        : 0
      : kept.spot - now.spot;
  if (delta !== 0) {
    history.go(delta);
    return true;
  }
  keepAt(address, kept);
  return false;
}

function comeWith(
  keptRef: () => Kept,
  steps: () => number,
  stamp: (one: Kept, coming: Coming, same?: boolean) => Kept,
  take: (entry: Kept, isNew?: boolean) => true,
  put: (entry: Kept, href: string, coming?: Coming, isNew?: boolean) => boolean,
  places: (id: string) => PagePlace | undefined,
): Entries["come"] {
  return (href, asked, same) => {
    const kept = keptRef();
    const coming = asked === "goes" && relativeOf(href) === hereNow() ? "is there" : asked;
    const known = coming === "is there" ? keptNow() : undefined;
    const base = newKept(
      coming === "is there"
        ? same
          ? kept
          : undefined
        : coming === "goes"
          ? { from: inSite(location.pathname) + location.search, out: 1 }
          : (keptNow() ?? kept),
      coming === "is there" && same ? steps() : 0,
    );
    const entry = known ?? stamp(base, coming, same);
    return {
      from: entry.from,
      enter: (then) => {
        const isNew = coming === "goes" || steps() > 0;
        const isIn = known ? take(known) : put(entry, href, coming, isNew);
        if (isIn || (coming === "is there" && take(entry, isNew))) {
          then(asked === "is there" ? (places(entry.id) ?? entry.at) : "start");
        } else {
          loadNow({ href, coming });
        }
      },
    };
  };
}

function navWith(
  write: () => void,
  soon: () => void,
  places: (id: string, value?: PagePlace) => PagePlace | undefined,
) {
  let kept = newKept();
  let [address, most, navSpot] = ["", 0, indexNow()];
  let [isGoing, isLed, isReturning] = [false, false, false];
  const isSame = (): boolean => withoutHash(hereNow()) === withoutHash(address);
  const steps = (): number => Number(address !== "" && hereNow() !== address);
  const isAt = (): boolean => (keptNow() ?? (isLed ? undefined : kept))?.id === kept.id;
  const take = (entry: Kept, isNew = false): true => {
    most = Math.max(isNew ? 0 : most, entry.out);
    kept = entry;
    address = hereNow();
    navSpot = indexNow();
    isLed = isReturning = isGoing = false;
    return true;
  };
  const put = (entry: Kept, href: string, coming?: Coming, isNew = coming === "goes"): boolean =>
    keepAt(href, entry, coming) && take(entry, isNew);
  const save = (at: PagePlace | undefined, search: string): void => {
    const here = isAt();
    isGoing &&= !here;
    places(kept.id, at);
    if (at && here && !put({ ...kept, at }, location.pathname + search + location.hash)) {
      soon();
    }
  };
  const stamp = (one: Kept, coming: Coming, same = false): Kept =>
    stampSpot(one, kept.spot, address === "", steps(), coming, same);
  const nav: Pick<Entries, "isBack" | "isOurs" | "come" | "step" | "back" | "restore"> = {
    isBack: () => {
      const now = keptNow();
      const navDelta = navSpot - indexNow();
      const isOwn =
        now?.id === kept.id ||
        (now === undefined &&
          isReturning &&
          (Number.isInteger(navDelta) ? navDelta === 0 : isSame()));
      isLed = !isOwn;
      isReturning = false;
      isGoing &&= !isOwn;
      return isOwn;
    },
    isOurs: () => keptNow() !== undefined || isSame(),
    come: comeWith(() => kept, steps, stamp, take, put, places),
    step: (search) => {
      write();
      if (isAt() && search !== location.search) {
        put(stamp(newKept(kept, 1), "goes"), location.pathname + search, "goes");
        soon();
      }
    },
    back: () => {
      const hasFrom = kept.from !== undefined && most < history.length && kept.out <= indexNow();
      if (hasFrom && !isGoing) {
        write();
        isGoing = true;
        soon();
        history.go(-kept.out);
      }
      return hasFrom;
    },
    restore: () => {
      isReturning = restoreEntry(kept, address, navSpot, isLed, isGoing);
      isGoing = false;
      if (!isReturning) {
        isLed = false;
        soon();
      }
    },
  };
  return [save, nav] as const;
}

/** `placeNow` and `searchNow` ask the page that is there. */
export function entriesWith(
  placeNow: () => PagePlace | undefined,
  searchNow: () => string,
): Entries {
  let next: string | undefined;
  const places = newNewest<PagePlace>();
  const { scrollRestoration } = history;
  history.scrollRestoration = "manual";
  const keep = (search: string): void => {
    stop();
    next = undefined;
    save(placeNow(), search);
  };
  const write = (): void => keep(searchNow());
  const [soon, stop] = resting(write);
  const [save, nav] = navWith(write, soon, places);
  return {
    ...nav,
    write,
    soon,
    changed: () => {
      const search = searchNow();
      if (search !== (next ?? (keptNow() && location.search))) {
        next = search;
        soon();
      }
    },
    leave: () => (keep(location.search), soon()),
    close: () => (write(), stop(), void (history.scrollRestoration = scrollRestoration)),
  };
}
