// The way through the pages, as the browser keeps it. Each entry of its history says where somebody is on its page, and where they have
// come from. The address says what they look at.
import { inSite, withoutHash } from "#web/pages/address";
import { loadNow } from "#web/pages/code";
import { type Coming, type Kept, keepAt, keptNow, newKept } from "#web/pages/kept";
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
  readonly close: () => void;
}
/**
 * So long nothing changes before the address says it. Safari takes 100 of them in ten seconds, and Chrome 200. With live data, there may
 * be no rest for hours, so it never waits longer than the second number.
 */
const [REST, LATEST] = [500, 2000];

/** The entry of the page that is there. The browser can be at another one, when somebody has gone back and that page hasn't come yet. */
interface Own {
  readonly kept: () => Kept;
  /** Whether the browser is there. When somebody else has written that entry anew, nothing of ours is in it, and it's still this one. */
  readonly isAt: () => boolean;
  /** The browser has led to an entry, and this says whether it's this one. */
  readonly isBack: () => boolean;
  /** Whether the address says the same as there, but for the #. */
  readonly isSame: () => boolean;
  /** So many entries the browser has made by itself since then: one for another #. With the same one once more, it has only emptied this one. */
  readonly steps: () => number;
  /** Whether the browser still has the entry of the page before. */
  readonly hasFrom: () => boolean;
  /** This is its entry from now on, and the browser is there. Nothing is ahead of a new one. */
  readonly take: (next: Kept, isNew?: boolean) => true;
  /** Writes it into the entry where the browser is, or into one right after that. Says whether the browser has taken it. */
  readonly put: (next: Kept, href: string, coming?: Coming, isNew?: boolean) => boolean;
}
/** Newer browsers say at which of its entries a tab is. */
const indexNow = (): number =>
  (window as { navigation?: { readonly currentEntry: { readonly index: number } | null } })
    .navigation?.currentEntry?.index ?? Number.POSITIVE_INFINITY;

function newOwn(): Own {
  let [kept, address, isLed] = [newKept(), "", false];
  /** The furthest that somebody has been from the page before. All of that can still be ahead. */
  let most = 0;
  const take = (next: Kept, isNew = false): true => {
    most = Math.max(isNew ? 0 : most, next.out);
    [kept, address, isLed] = [next, location.href, false];
    return true;
  };
  return {
    kept: () => kept,
    isAt: () => (keptNow() ?? (isLed ? undefined : kept))?.id === kept.id,
    isBack: () => {
      isLed = keptNow()?.id !== kept.id;
      return !isLed;
    },
    isSame: () => withoutHash(location.href) === withoutHash(address),
    steps: () => Number(location.href !== address),
    // A browser only keeps the last fifty or a hundred entries, and going further back does nothing. So after as many steps, that page is
    // gone, however far somebody has come back since. Whoever has loaded this one anew meanwhile only has the number of the browser, and
    // the one of Firefox is too large until then.
    hasFrom: () => kept.from !== undefined && most < history.length && kept.out <= indexNow(),
    take,
    put: (next, href, coming, isNew = coming === "goes") =>
      keepAt(href, next, coming) && take(next, isNew),
  };
}

/** What is kept with an address that somebody comes to for the first time. `own` is the page that is there. */
function newFor({ kept, steps }: Own, coming: Coming, isSame: boolean): Kept {
  if (coming !== "is there") {
    const from = inSite(location.pathname) + location.search;
    return newKept(coming === "goes" ? { from, out: 1 } : (keptNow() ?? kept()));
  }
  return isSame ? newKept(kept(), steps()) : newKept();
}
/** `places` are where somebody was at each entry when they left it. */
const comesTo =
  (own: Own, places: (id: string) => PagePlace | undefined): Entries["come"] =>
  (href, asked, isSame) => {
    // Whoever presses the link of the page that they are on makes no entry of its own.
    const coming = asked === "goes" && href === location.href ? "is there" : asked;
    const known = coming === "is there" ? keptNow() : undefined;
    const next = known ?? newFor(own, coming, isSame);
    return {
      from: next.from,
      enter: (then) => {
        // For another #, the browser has made one by itself.
        const isNew = coming === "goes" || own.steps() > 0;
        const isIn = known ? own.take(known) : own.put(next, href, coming, isNew);
        // Whoever is there already needs nothing more of the browser. It hears of that later.
        if (isIn || (coming === "is there" && own.take(next, isNew))) {
          then(asked === "is there" ? (places(next.id) ?? next.at) : "start");
        } else {
          loadNow({ href, coming });
        }
      },
    };
  };

/** Calls this once somebody rests, or after a while. */
function resting(then: () => void): Readonly<Record<"begin" | "stop", () => void>> {
  let [rest, latest] = [0, 0];
  return {
    begin: () => {
      clearTimeout(rest);
      rest = window.setTimeout(then, REST);
      latest ||= window.setTimeout(then, LATEST);
    },
    stop: () => {
      clearTimeout(rest);
      clearTimeout(latest);
      latest = 0;
    },
  };
}

/** `placeNow` and `searchNow` ask the page that is there. */
export function entriesWith(
  placeNow: () => PagePlace | undefined,
  searchNow: () => string,
): Entries {
  const own = newOwn();
  const { kept, isAt, isBack, put } = own;
  /** What the address is about to say behind the `?`. */
  let next: string | undefined;
  /** Somebody has asked for the way back a moment ago, and a browser takes a while for that. */
  let isGoing = false;
  /** Whoever has gone back leaves an entry that no script reaches any more. */
  const places = newNewest<PagePlace>();
  const { scrollRestoration } = history;
  // Each page scrolls by itself, and gets back to its place by itself.
  history.scrollRestoration = "manual";

  const keep = (search: string): void => {
    later.stop();
    [next, isGoing] = [undefined, false];
    const [at, { origin, pathname, hash }] = [placeNow(), location];
    places(kept().id, at);
    if (at && isAt() && !put({ ...kept(), at }, origin + pathname + search + hash)) {
      // So the address says all of it a bit later.
      later.begin();
    }
  };
  const write = (): void => keep(searchNow());
  const later = resting(write);
  return {
    isBack,
    isOurs: () => keptNow() !== undefined || own.isSame(),
    write,
    soon: later.begin,
    changed: () => {
      const search = searchNow();
      // Live data can come all the time, and mustn't put off what somebody has typed. And an entry that somebody else has written anew
      // gets back what we keep there.
      if (search !== (next ?? (keptNow() && location.search))) {
        next = search;
        later.begin();
      }
    },
    leave: () => {
      keep(location.search);
      later.begin();
    },
    come: comesTo(own, places),
    step: (search) => {
      write();
      if (isAt() && search !== location.search) {
        // When the browser doesn't take it, one sees it all the same, and the address says so later. Only Back doesn't take it back.
        put(newKept(kept(), 1), location.origin + location.pathname + search, "goes");
        // Where somebody is on the page then also belongs to this one.
        later.begin();
      }
    },
    back: () => {
      const hasFrom = own.hasFrom();
      if (hasFrom && !isGoing) {
        // Once the browser has gone, nobody can write into this entry any more.
        write();
        // Whoever presses twice leaves one page, and not two.
        isGoing = true;
        later.begin();
        history.go(-kept().out);
      }
      return hasFrom;
    },
    close: () => {
      write();
      later.stop();
      history.scrollRestoration = scrollRestoration;
    },
  };
}
