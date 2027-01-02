// One page after the other. The next one takes the place of the one before, and the address changes with it. What was true on that one
// is kept for whoever comes back.
import type { Setter } from "#engine/screen";
import {
  inSite,
  nowAhead,
  pathWith,
  searchWith,
  type Values,
  type Way,
  wordsIn,
} from "#web/pages/address";
import { type Around, aroundWith, type Here, type On } from "#web/pages/around";
import type { Entry } from "#web/pages/code";
import type { KeepsMap } from "#web/pages/device";
import { type Entries, entriesWith } from "#web/pages/entries";
import type { Coming } from "#web/pages/kept";
import { newNewest } from "#web/pages/newest";
import {
  fromHtml,
  type How,
  isInitialBody,
  looksWith,
  type Stage,
  stageIn,
} from "#web/pages/stage";
import { type Loose, NOBODY, type Visit, visitOf } from "#web/pages/visit";

export type { How } from "#web/pages/stage";

export interface Options {
  readonly nowhere: Entry;
  readonly skin: unknown;
  readonly keeps?: KeepsMap | undefined;
  readonly widths?: readonly number[] | undefined;
  readonly start?: (() => Values) | undefined;
  readonly follow?: ((set: Setter<Values>) => (() => void) | null | undefined) | undefined;
}
export interface Turns {
  readonly around: Around;
  readonly entries: Entries;
  readonly stage: Stage;
  /** Whether a page is there already. */
  readonly hasBegun: () => boolean;
  /** Warms a lazy look and its letters before `open` shows this page, when they aren't in memory yet. */
  readonly prepare: (way: Way<Entry>, page: Loose, address: URL) => unknown;
  /** It's this page's turn. When it has a mistake, this throws, and the page before it is still there. */
  readonly open: (way: Way<Entry>, page: Loose, address: URL, coming: Coming) => void;
  readonly close: () => void;
}
type At = Pick<Here, "path" | "from">;
/** As `to` writes it, so an app can compare the two. Where no page is, nobody knows better than the browser. */
const pathOf = (way: Way<Entry>, words: Values, { pathname }: URL): string =>
  pathWith(way, words) || inSite(pathname).replace(/(.)\/+$/, "$1");

/** A phone shares the address that stands in this line of the HTML, and that's the one of the page that was loaded. */
function sharing(addressNow: () => string): () => void {
  let line = "";
  return () => {
    const address = addressNow();
    if (address !== line) {
      line = address;
      const link = document.querySelector("link[rel=canonical]");
      // A build says where the app stands, for whoever reads the HTML elsewhere.
      const [site = ""] = /^https?:\/\/[^/?#]+/i.exec(link?.getAttribute("href") ?? "") ?? [];
      link?.setAttribute("href", site + address);
    }
  };
}

function previewSkin(
  stage: Stage,
  others: Values,
  here: Here,
  next: Way<Entry>,
  page: Loose,
  address: URL,
): unknown {
  const words = wordsIn(next, address) ?? {};
  const path = pathOf(next, words, address);
  const sharedNow = { ...others, here: { ...here, path, goingTo: undefined } };
  try {
    return stage.prepare(page.skin, sharedNow);
  } catch {
    return undefined;
  }
}

function finishEnter(
  at: Parameters<Parameters<ReturnType<Entries["come"]>["enter"]>[0]>[0],
  own: Visit,
  last: Visit | undefined,
  words: Values,
  around: Around,
  stage: Stage,
  share: () => void,
  isStillCurrent: () => boolean,
): void {
  if (own !== last) {
    last?.end();
  }
  share();
  if (!last) {
    stage.show(own, at);
  }
  own.hear({ ...around.now(), ...words });
  if (!last) {
    own.begin();
  } else if (isStillCurrent() && (at || own !== last)) {
    stage.show(own, at);
  }
}

export function turnsIn(
  root: HTMLElement,
  { skin, widths = [] }: Options,
  shared: Values,
  initial: Values,
  how: How,
  on: On,
): Turns {
  let way: Way<Entry> | undefined;
  let visit: Visit | undefined;
  const befores = newNewest<Values>();
  const around = aroundWith(shared, widths, on, (change) => visit?.hear(change));
  const stage = stageIn(root, looksWith(skin, around.now), how);
  const searchNow = (more: Values, search = ""): string =>
    way && visit ? searchWith(way, { ...visit.now(), ...more }, search) : search;
  const share = sharing(() => around.now().here.path + searchNow({}));
  const entries = entriesWith(
    () => stage.place(visit),
    () => searchNow({}, location.search),
  );
  const heard = {
    changed: (): void => {
      stage.changed();
      share();
      entries.changed();
    },
    step: (change: Values): void => {
      entries.step(searchNow(change, location.search));
      visit?.hear(change);
    },
  };
  const comeTo = (next: Way<Entry>, page: Loose, words: Values, at: At): Visit => {
    const { here } = around.now();
    if (visit) {
      befores(here.path, visit.now());
    }
    const others = visit ? around.now() : shared;
    const now = { ...others, ...words, here: { ...here, ...at, goingTo: undefined } };
    const own = visitOf(page, now, heard, befores(at.path));
    const aheadShared = isInitialBody(root) ? initial : shared;
    const ahead = (): Visit =>
      visitOf(page, nowAhead(next, aheadShared, here.wide, here.isDark), NOBODY);
    return visit ? own : fromHtml(own, ahead, heard.changed);
  };
  const open: Turns["open"] = (next, page, address, coming) => {
    const [last, words] = [visit, wordsIn(next, address) ?? {}];
    const path = pathOf(next, words, address);
    const isSame = coming === "is there" && next === way && path === around.now().here.path;
    entries.write();
    const { from, enter } = entries.come(address.href, coming, isSame);
    const own = (isSame && last) || comeTo(next, page, words, { path, from });
    stage.rehearse(own);
    enter((at) => {
      [way, visit] = [next, own];
      around.move({ path, from, goingTo: undefined });
      finishEnter(at, own, last, words, around, stage, share, () => visit === own);
    });
  };
  return {
    ...{ around, entries, stage, open },
    prepare: (next, page, address) =>
      previewSkin(stage, visit ? around.now() : shared, around.now().here, next, page, address),
    hasBegun: () => visit !== undefined,
    close: () => {
      entries.close();
      visit?.end();
      stage.close();
    },
  };
}
