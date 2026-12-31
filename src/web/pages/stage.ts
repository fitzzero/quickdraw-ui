// Where the pages stand, one after the other: in which look, at which place, and what the browser's tab says.
import type { Filled } from "#draw/fill";
import type { Screen } from "#engine/screen";
import type { Skin } from "#skin/skin";
import { MADE } from "#twin/made";
import type { Values } from "#web/pages/address";
import { LOOK, lookOf, surround } from "#web/pages/look";
import type { Visit } from "#web/pages/visit";
import { isPromise, type Looks, pressOriginIn } from "#web/pages/wear";
import type { PagePlace } from "#web/place";
import { play, type Playing, type PlayOptions } from "#web/start";

export { isInitialBody, type Looks, looksWith } from "#web/pages/wear";

export type How = Omit<PlayOptions, "skin" | "at">;
export interface Stage {
  readonly first: Promise<Playing>;
  readonly place: (visit: Visit | undefined) => PagePlace | undefined;
  readonly wear: Playing["wear"];
  readonly prepare: (pageSkin: unknown, sharedNow: Values) => Skin | Promise<Skin>;
  readonly rehearse: (visit: Visit) => void;
  readonly show: (visit: Visit, at: PagePlace | "start" | undefined) => void;
  readonly changed: () => void;
  readonly close: () => void;
}

function playIn(root: HTMLElement, screen: Turning, how: PlayOptions): Playing {
  for (const one of [...root.childNodes]) {
    if (!(one instanceof Element && one.hasAttribute(MADE))) {
      one.remove();
    }
  }
  surround(how.skin);
  const playing = play(root, screen, how);
  const look = lookNow();
  if (look && look !== lookOf(how.skin)) {
    playing.wear(how.skin);
  }
  return playing;
}
const lookNow = (): string | null | undefined =>
  document.querySelector(`[${LOOK}]`)?.getAttribute(LOOK);

export function fromHtml(own: Visit, ahead: () => Visit, changed: () => void): Visit {
  let written: readonly [Visit, Filled] | undefined;
  const [seen] = own.look();
  try {
    const [its, filled] = lookNow() ? ahead().look() : [];
    written = its && filled && [its.page === seen.page ? seen : { ...seen }, filled];
  } catch {}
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

type Turning = Screen<{ readonly times: number }>;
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
function name(now: Visit): void {
  const tab = now.tab();
  if (document.title !== tab) {
    document.title = tab;
  }
}
function runReady(ready: Skin | Promise<Skin>, then: (skin: Skin) => void): void {
  if (isPromise(ready)) {
    void ready.then(then, reportError);
  } else {
    then(ready);
  }
}
function firstPlaying(): readonly [first: Promise<Playing>, begin: (first: Playing) => void] {
  let begin = (_first: Playing): void => undefined;
  return [
    new Promise<Playing>((then) => {
      begin = then;
    }),
    (playing) => begin(playing),
  ];
}
function showOrPlay(
  playing: Playing | undefined,
  root: HTMLElement,
  screen: Turning,
  how: How,
  skin: Skin,
  at: PagePlace | "start" | undefined,
  begin: (first: Playing) => void,
): Playing {
  if (playing) {
    surround(skin);
    playing.show(screen, { at: at ?? "start", skin });
    return playing;
  }
  const created = playIn(root, screen, { ...how, skin, at: at === "start" ? undefined : at });
  begin(created);
  return created;
}
function rehearseVisit(looks: Looks, next: Visit): void {
  const [now] = next.look();
  now.tab();
  looks.of(now);
}
function changedIn(turn: () => void, active: () => Visit | undefined): void {
  turn();
  if (document.hidden) {
    queueMicrotask(() => {
      const current = active();
      if (current) {
        name(current.look()[0]);
      }
    });
  }
}

export function stageIn(root: HTMLElement, looks: Looks, how: How): Stage {
  let playing: Playing | undefined;
  const [first, begin] = firstPlaying();
  const origin = pressOriginIn(root);
  let pendingFrom: ReturnType<typeof origin.take>;
  let [hasFrom, wearTurn] = [false, 0];
  let [visit, seen]: (Visit | undefined)[] = [];
  let last: Filled | undefined;
  let worn: Skin | undefined;
  const places = new WeakMap<Visit, PagePlace | undefined>();
  const wearSkin = (skin: Skin, as?: Parameters<Playing["wear"]>[1]): void => {
    worn = skin;
    surround(skin);
    playing?.wear(skin, as);
  };
  const put = (at?: PagePlace | "start"): void => {
    const own = visit;
    if (!own) {
      return;
    }
    if (playing) {
      own.begin();
    }
    if (visit !== own) {
      return;
    }
    const [now] = own.look();
    [seen, last, worn] = [now, undefined, looks.of(now)];
    name(now);
    playing = showOrPlay(playing, root, screen, how, worn, at, begin);
  };
  const settle = (): void => {
    const [now] = (visit as Visit).look();
    const [from, myTurn] = [pendingFrom, (wearTurn += 1)];
    [pendingFrom, hasFrom] = [undefined, false];
    const prev = seen && now !== seen ? seen : undefined;
    runReady(looks.resolve(now), (skin) => {
      if (myTurn === wearTurn) {
        if (prev) {
          places.set(prev, playing?.place());
          put(places.get(now));
        } else if (skin !== worn) {
          wearSkin(skin, { from });
        }
      }
    });
  };
  const [screen, turn] = screenWith(() => {
    const [now, filled] = (visit as Visit).look();
    if (now === seen) {
      last = filled;
      name(now);
    }
    if (now !== seen || looks.resolve(now) !== worn) {
      if (!hasFrom) {
        [pendingFrom, hasFrom] = [origin.take(), true];
      }
      queueMicrotask(settle);
    }
    return last ?? filled;
  });
  return {
    first,
    place: (one) => (one === visit ? playing?.place() : undefined),
    wear: (skin, as) => (wearTurn++, looks.put(skin), wearSkin(skin, as)),
    prepare: (pageSkin, sharedNow) => looks.warm(pageSkin, sharedNow),
    rehearse: (next) => rehearseVisit(looks, next),
    show: (next, at) => ((wearTurn++, (visit = next)), put(at)),
    changed: () => changedIn(turn, () => visit),
    close: () => (wearTurn++, origin.close(), playing?.close()),
  };
}
