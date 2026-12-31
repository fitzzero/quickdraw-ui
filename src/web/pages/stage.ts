// Where the pages stand, one after the other: in which look, at which place, and what the browser's tab says.
import type { Filled } from "#draw/fill";
import type { Screen } from "#engine/screen";
import type { Skin } from "#skin/skin";
import { MADE } from "#twin/made";
import type { Values } from "#web/pages/address";
import { LOOK, lookOf } from "#web/pages/look";
import { type Again, again, only } from "#web/pages/taken";
import { type Loose, saying, type Visit } from "#web/pages/visit";
import type { PagePlace } from "#web/place";
import { play, type Playing, type PlayOptions } from "#web/start";

export type How = Omit<PlayOptions, "skin" | "at">;
export interface Stage {
  /** The first page is there. */
  readonly first: Promise<Playing>;
  /** Where somebody is on this page, if that's the one that they see. */
  readonly place: (visit: Visit | undefined) => PagePlace | undefined;
  /** Puts on what the pages are about to say themselves, such as a look that comes as a wave. So nobody does it twice. */
  readonly wear: Playing["wear"];
  /** Whether a page can be shown at all. It throws when that has a mistake, and nobody has seen anything of it by then. */
  readonly rehearse: (visit: Visit) => void;
  /** Shows another page, or the same one where somebody was. Without a place, whoever has just loaded it is where the HTML is. */
  readonly show: (visit: Visit, at: PagePlace | "start" | undefined) => void;
  /** Something is different on the page that is there. */
  readonly changed: () => void;
  readonly close: () => void;
}

/** Begins with the first page. Whatever stands in the element until then goes, but one that a build has written stays. */
function playIn(root: HTMLElement, screen: Turning, how: PlayOptions): Playing {
  for (const one of [...root.childNodes]) {
    if (!(one instanceof Element && one.hasAttribute(MADE))) {
      one.remove();
    }
  }
  const playing = play(root, screen, how);
  // It has written that for one look. In the browser, somebody can have chosen another one.
  const look = lookNow();
  if (look && look !== lookOf(how.skin)) {
    playing.wear(how.skin);
  }
  return playing;
}
/** Which look the page wears that a build has written. Nothing, when there is none. */
const lookNow = (): string | null | undefined =>
  document.querySelector(`style[${LOOK}]`)?.getAttribute(LOOK);
/**
 * The first page. When a build has written it into the HTML, one goes on from what stands there. The build knew no word of the address, and
 * nothing that only a browser knows. So the page says the same once more, as `ahead`, and each row finds its element by that. As soon as it
 * begins, it says what is true, and all that is still there stays.
 */
export function fromHtml(own: Visit, ahead: () => Visit, changed: () => void): Visit {
  let written: readonly [Visit, Filled] | undefined;
  const [seen] = own.look();
  try {
    const [its, filled] = lookNow() ? ahead().look() : [];
    // Another page can stand in its place by now, such as the one for whoever isn't signed in. A copy isn't that one yet. So somebody
    // comes to it from what the HTML has, as at any other time.
    written = its && filled && [its.page === seen.page ? seen : { ...seen }, filled];
  } catch {
    // It can't say anything without these words. Then it isn't in the HTML either.
  }
  return {
    ...own,
    look: () => written ?? own.look(),
    begin: () => {
      if (written) {
        written = undefined;
        changed();
      }
      own.begin();
    },
  };
}
export interface Looks {
  /** What a page wears. As long as it says the same as before, that's what somebody has put on themselves meanwhile. */
  readonly of: (visit: Visit) => Skin;
  readonly put: (skin: Skin) => void;
}
/**
 * A page wears its own look, or the usual one. An app can make that anew each time that it's asked. So nobody asks before something
 * that it has taken for it is another one, and that's only ever something that all pages share.
 */
export function looksWith(usual: Loose["skin"], shared: () => Values): Looks {
  let asked: readonly [own: unknown, skins: Again<Skin>] | undefined;
  let [said, worn]: (Skin | undefined)[] = [];
  return {
    of: ({ page, now }) => {
      let own = page.skin ?? usual;
      if (typeof own === "function") {
        asked = asked?.[0] === own ? asked : [own, again(own)];
        const [, skins] = asked;
        // After a mistake, nothing comes back until something is different. So nobody changes until then.
        own = saying(() => skins.of(only(shared(), now()))) ?? said;
      }
      [said, worn] = [own, own === said ? worn : own];
      return worn as Skin;
    },
    put: (skin) => {
      worn = skin;
    },
  };
}
type Turning = Screen<{ readonly times: number }>;
/** For the player, all pages are this one screen. So each change is one picture, as everywhere. `turn` says that something is different. */
function screenWith(show: () => Filled): readonly [screen: Turning, turn: () => void] {
  let turn = (): void => undefined;
  const screen: Turning = {
    start: () => ({ times: 0 }),
    follow: (set) => {
      turn = () => set(({ times }) => ({ times: times + 1 }));
      return () => undefined;
    },
    show,
  };
  return [screen, () => turn()];
}
/** What stands in the browser's tab. */
function name(now: Visit): void {
  const tab = now.tab();
  if (document.title !== tab) {
    document.title = tab;
  }
}

export function stageIn(root: HTMLElement, looks: Looks, how: How): Stage {
  let playing: Playing | undefined;
  let begin: (first: Playing) => void;
  const first = new Promise<Playing>((then) => {
    begin = then;
  });
  let visit: Visit;
  /** Whose page one sees: that of the address, or the one in its place. */
  let seen: Visit | undefined;
  let last: Filled | undefined;
  let worn: Skin | undefined;
  /** Where somebody was on a page when another one came in its place. */
  const places = new WeakMap<Visit, PagePlace | undefined>();
  const [screen, turn] = screenWith(() => {
    const [now, filled] = visit.look();
    const isSeen = now === seen;
    if (isSeen) {
      last = filled;
      name(now);
    }
    if (!isSeen || looks.of(now) !== worn) {
      // The player is in the middle of its work. Another page, or another look, comes right after that.
      queueMicrotask(settle);
    }
    return last ?? filled;
  });
  /** Shows whose turn it is by now. */
  const put = (at?: PagePlace | "start"): void => {
    const own = visit;
    if (playing) {
      // What an app knows already is there with the first picture. For what a build has written, that comes later.
      own.begin();
    }
    if (visit !== own) {
      // That has led somebody elsewhere, and they are there by now.
      return;
    }
    const [now] = own.look();
    [seen, last, worn] = [now, undefined, looks.of(now)];
    name(now);
    if (playing) {
      playing.show(screen, { at: at ?? "start", skin: worn });
    } else {
      const place = at === "start" ? undefined : at;
      playing = playIn(root, screen, { ...how, skin: worn, at: place });
      begin(playing);
    }
  };
  /** What is true by now has led to another page in the place of the one that is there, or to another look. */
  const settle = (): void => {
    const [now] = visit.look();
    if (seen && now !== seen) {
      places.set(seen, playing?.place());
      put(places.get(now));
    } else if (looks.of(now) !== worn) {
      worn = looks.of(now);
      playing?.wear(worn);
    }
  };
  return {
    first,
    place: (one) => (one === visit ? playing?.place() : undefined),
    wear: (skin, as) => {
      looks.put(skin);
      worn = skin;
      playing?.wear(skin, as);
    },
    rehearse: (next) => {
      const [now] = next.look();
      now.tab();
      looks.of(now);
    },
    show: (next, at) => {
      visit = next;
      put(at);
    },
    changed: () => {
      turn();
      if (document.hidden) {
        // The browser draws no pictures of a tab that nobody sees. But they read what stands on it.
        queueMicrotask(() => name(visit.look()[0]));
      }
    },
    close: () => playing?.close(),
  };
}
