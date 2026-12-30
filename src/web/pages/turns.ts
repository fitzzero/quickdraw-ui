// One page after the other. The next one takes the place of the one before, and the address changes with it. What was true on that one
// is kept for whoever comes back.
import type { Setter } from "#engine/screen";
import type { Skin } from "#skin/skin";
import { inSite, pathWith, searchWith, type Values, type Way, wordsIn } from "#web/pages/address";
import { type Around, aroundWith, type Here, type On } from "#web/pages/around";
import type { Entry } from "#web/pages/code";
import { type Coming, type Entries, entriesWith } from "#web/pages/entries";
import { newNewest } from "#web/pages/newest";
import { type How, looksWith, type Stage, stageIn } from "#web/pages/stage";
import { type Loose, type Visit, visitOf } from "#web/pages/visit";

export interface Options {
  readonly nowhere: Entry;
  readonly skin: Skin | ((now: Values) => Skin);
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
  /** It's this page's turn. When it has a mistake, this throws, and the page before it is still there. */
  readonly open: (way: Way<Entry>, page: Loose, address: URL, coming: Coming) => void;
  readonly close: () => void;
}
/** As `to` writes it, so an app can compare the two. Where no page is, nobody knows better than the browser. */
const pathOf = (way: Way<Entry>, words: Values, { pathname }: URL): string =>
  pathWith(way, words) || inSite(pathname).replace(/(.)\/+$/, "$1");

export function turnsIn(
  root: HTMLElement,
  { skin, widths = [] }: Options,
  shared: Values,
  how: How,
  on: On,
): Turns {
  let way: Way<Entry> | undefined;
  let visit: Visit | undefined;
  /** What was true at the addresses that somebody has left. */
  const befores = newNewest<Values>();
  const around = aroundWith(shared, widths, on, (change) => visit?.hear(change));
  const stage = stageIn(root, looksWith(skin, around.now), how);
  const searchNow = (more: Values, search = ""): string =>
    way && visit ? searchWith(way, { ...visit.now(), ...more }, search) : search;
  /** A phone shares this address, and the HTML has the one of the page that was loaded. */
  const share = (): void => {
    const link = document.querySelector("link[rel=canonical]");
    link?.setAttribute("href", around.now().here.path + searchNow({}));
  };
  const entries = entriesWith(stage.place, () => {
    share();
    return searchNow({}, location.search);
  });
  const heard = {
    changed: (): void => {
      stage.changed();
      if (way?.asks.length) {
        entries.soon();
      }
    },
    step: (change: Values): void => {
      entries.step(searchNow(change, location.search));
      visit?.hear(change);
    },
  };
  /** Somebody comes to a page. What is true on the one before is kept first, because that can be the same page. */
  const comeTo = (page: Loose, words: Values, at: Pick<Here, "path" | "from">): Visit => {
    const { here } = around.now();
    if (visit) {
      befores(here.path, visit.now());
    }
    // A build may have written the first page, and it only knows what is true at the start.
    const others = visit ? around.now() : shared;
    const now = { ...others, ...words, here: { ...here, ...at, goingTo: undefined } };
    return visitOf(page, now, heard, befores(at.path));
  };
  const open: Turns["open"] = (next, page, address, coming) => {
    const [last, words] = [visit, wordsIn(next, address) ?? {}];
    const path = pathOf(next, words, address);
    // Back over a step on the same page, or to another #. All else on it goes on.
    const isSame = coming === "is there" && next === way && path === around.now().here.path;
    entries.write();
    const { from, enter } = entries.come(address.href, coming, isSame);
    const own = (isSame && last) || comeTo(page, words, { path, from });
    stage.rehearse(own);
    enter((at) => {
      if (own !== last) {
        last?.end();
      }
      [way, visit] = [next, own];
      around.move({ path, from, goingTo: undefined });
      share();
      if (!last) {
        stage.show(own, at);
      }
      own.hear({ ...around.now(), ...words });
      if (!last) {
        own.begin();
      } else if (visit === own && (at || own !== last)) {
        // Or it has led somebody elsewhere by now, because of other words in its address.
        stage.show(own, at);
      }
    });
  };
  return {
    ...{ around, entries, stage, open },
    hasBegun: () => visit !== undefined,
    close: () => {
      entries.close();
      visit?.end();
      stage.close();
    },
  };
}
