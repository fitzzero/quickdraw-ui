// What the browser keeps of a way through the pages. Each entry of its history says where somebody is on its page, and where they have
// come from. The address says what they look at. Others can keep things of their own in there, such as a board, so all of that stays.
import { inSite, withoutHash } from "#web/pages/address";
import { loadNow } from "#web/pages/code";
import { newNewest } from "#web/pages/newest";
import type { PagePlace } from "#web/place";

/** What we keep with an address. A small script in the HTML can read `at`, before any code of the app has come. */
interface Kept {
  readonly id: string;
  /** The address of the page before this one, and so many entries back it is. Each step on this page is one more. */
  readonly from: string | undefined;
  readonly out: number;
  /** Where somebody was on the page when they were there last. */
  readonly at?: PagePlace | undefined;
}
/** How somebody comes to a page: the browser is there already, or they go there, or that's in the place of the one they are on. */
export type Coming = "is there" | "goes" | "replaces";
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
  /** Whether the browser is at the entry of the page that is there, also when somebody else has put one above it. */
  readonly isAt: () => boolean;
  /** Whether one of our pages has been at the entry where the browser is, or it's only another # of the page that is there. */
  readonly isOurs: () => boolean;
  /** Nothing changes before `enter`. `isSame` says that it's still the page that is there. */
  readonly come: (href: string, coming: Coming, isSame: boolean) => Come;
  /** The address says the same as the page, and its entry where somebody is there. */
  readonly write: () => void;
  readonly soon: () => void;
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
const OURS = "quickdraw-page";
/** So long nothing changes before the address says it. Safari takes 100 of them in ten seconds, and Chrome 200. */
const REST = 500;

const stateNow = (): Readonly<Record<string, unknown>> => {
  const state: unknown = history.state;
  return typeof state === "object" && state !== null ? { ...state } : {};
};
const keptNow = (): Kept | undefined => stateNow()[OURS] as Kept | undefined;
const NOWHERE = { from: undefined, out: 1 };
/** An entry that is new, so many steps after this one on its page. Two are never called the same, also after a reload. */
const newKept = ({ from, out }: Pick<Kept, "from" | "out"> = NOWHERE, steps = 0): Kept => ({
  ...{ id: String(Math.random()), from, out: out + steps },
});
/** The entry of the page that is there. The browser can be at another one, when somebody has gone back and that page hasn't come yet. */
interface Own {
  readonly kept: () => Kept;
  readonly isAt: () => boolean;
  /** Whether the address says the same as there, but for the #. */
  readonly isSame: () => boolean;
  /** So many entries the browser has made by itself since then: one for another #. With the same one once more, it has only emptied this one. */
  readonly steps: () => number;
  /** This is its entry from now on, and the browser is there. */
  readonly take: (next: Kept) => true;
  /** Writes it into the entry where the browser is, or into one right after that. Says whether the browser has taken it. */
  readonly put: (next: Kept, href: string, isNew?: boolean) => boolean;
}
function newOwn(): Own {
  let [kept, address] = [newKept(), ""];
  const take = (next: Kept): true => {
    [kept, address] = [next, location.href];
    return true;
  };
  return {
    kept: () => kept,
    isAt: () => keptNow()?.id === kept.id,
    isSame: () => withoutHash(location.href) === withoutHash(address),
    steps: () => Number(location.href !== address),
    take,
    put: (next, href, isNew = false) => {
      const state = { ...(isNew ? {} : stateNow()), [OURS]: next };
      try {
        history[isNew ? "pushState" : "replaceState"](state, "", href);
      } catch {
        // That was too often. Safari says so, and Chrome only leaves it. Both take some again after a while.
      }
      return location.href === href && keptNow()?.id === next.id && take(next);
    },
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
        const isNew = coming === "goes";
        if (known ? own.take(known) : own.put(next, href, isNew)) {
          then(asked === "is there" ? (places(next.id) ?? next.at) : "start");
        } else {
          loadNow({ href, isNew });
        }
      },
    };
  };

/** `placeNow` and `searchNow` ask the page that is there. */
export function entriesWith(
  placeNow: () => PagePlace | undefined,
  searchNow: () => string,
): Entries {
  const own = newOwn();
  const { kept, isAt, put } = own;
  let later = 0;
  /** Somebody has asked for the way back a moment ago, and a browser takes a while for that. */
  let isGoing = false;
  /** Whoever has gone back leaves an entry that no script reaches any more. */
  const places = newNewest<PagePlace>();
  const { scrollRestoration } = history;
  // Each page scrolls by itself, and gets back to its place by itself.
  history.scrollRestoration = "manual";

  const keep = (search: string): void => {
    clearTimeout(later);
    isGoing = false;
    const [at, { origin, pathname, hash }] = [placeNow(), location];
    places(kept().id, at);
    if (at && isAt() && !put({ ...kept(), at }, origin + pathname + search + hash)) {
      // So the address says all of it a bit later.
      soon();
    }
  };
  const write = (): void => keep(searchNow());
  const soon = (): void => {
    clearTimeout(later);
    later = window.setTimeout(write, REST);
  };
  return {
    isAt,
    isOurs: () => keptNow() !== undefined || own.isSame(),
    write,
    soon,
    leave: () => {
      keep(location.search);
      soon();
    },
    come: comesTo(own, places),
    step: (search) => {
      write();
      if (isAt() && search !== location.search) {
        // When the browser doesn't take it, one sees it all the same, and the address says so later. Only Back doesn't take it back.
        put(newKept(kept(), 1), location.origin + location.pathname + search, true);
      }
    },
    back: () => {
      const { from, out } = kept();
      if (from !== undefined && !isGoing) {
        // Whoever presses twice leaves one page, and not two.
        isGoing = true;
        soon();
        history.go(-out);
      }
      return from !== undefined;
    },
    close: () => {
      write();
      clearTimeout(later);
      history.scrollRestoration = scrollRestoration;
    },
  };
}
