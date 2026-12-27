// The same for what stands at another box, such as a menu at its button: in windows of several sizes, and while somebody
// scrolls. First it's a page on which nothing runs, and after that one that runs.
import type { Tree } from "#bones/tree";
import { layOut, layOutStanding } from "#engine/layout";
import type { Cell } from "#engine/page";
import { newRuler } from "#web/ruler";
import { standing, Stands } from "#web/stands";
import type { Twin } from "#web/twin";
import {
  type Compared,
  type Comparison,
  type Difference,
  type Place,
  placeOf,
  summed,
} from "./compare";

/** In so many windows, one after the other. */
const WINDOWS = 5;
/** So far it scrolls at most, in both directions. */
const FAR = 300;

export function compareMenus(
  comparison: Comparison,
  tree: Tree,
  values: unknown,
  next: () => number,
): Compared {
  const sizes = Array.from({ length: WINDOWS + 1 }, () => ({
    wide: 280 + Math.floor(next() * 800),
    high: 240 + Math.floor(next() * 700),
  }));
  const [first = { wide: 390, high: 844 }, ...others] = sizes;
  const twin = comparison.open(tree, "Page", values, first.wide, first.high);
  const [ruler, stands] = [newRuler(twin), new Stands()];
  layOut(twin.part, ruler, first);
  const all = [...menusIn(twin, STILL)];
  for (const room of others) {
    const says = `${room.wide} x ${room.high}`;
    comparison.resize(room.wide, room.high);
    stands.settle(twin);
    layOut(twin.part, ruler, room);
    all.push(...menusIn(twin, says));
    const views = [...twin.root.querySelectorAll(".v")];
    for (const view of views) {
      const isAcross = getComputedStyle(view).overflowX === "auto";
      view[isAcross ? "scrollLeft" : "scrollTop"] = next() * FAR;
    }
    const scrolled = (): string => views.map((one) => one.scrollLeft + one.scrollTop).join();
    // When there is less in it than before, a browser scrolls back by itself. A page hears of that, and does this again.
    for (let before = ""; before !== scrolled(); ) {
      before = scrolled();
      stands.settle(twin);
    }
    layOutStanding(twin.part, ruler);
    all.push(...menusIn(twin, `${says}, scrolled`));
  }
  stands.letGo();
  return { ...summed(all), texts: [] };
}

const STILL = "nothing runs";
const NOWHERE = [0, 0, 0, 0] as const;
/** Everything in what stands at another box, and whether one sees that at all. */
function* menusIn(twin: Twin, when: string): Generator<Difference> {
  for (const { part, at } of standing(twin)) {
    const { list, isThere, away } = part;
    const menu = list.cells[at] as Cell;
    // Where nothing runs, a browser hides it by itself and tells nobody.
    const isAway = away.has(at);
    const isHidden =
      when === STILL ? isAway : twin.elementAt(part, at).style.visibility === "hidden";
    if (isHidden !== isAway) {
      const box = `${menu.box.name}, ${when}, which is ${isHidden ? "hidden" : "seen"}`;
      yield { box, by: Infinity, browser: NOWHERE, ours: NOWHERE };
    }
    for (const cell of isAway ? [] : list.cells.slice(at, menu.end)) {
      if (isThere[cell.at] && !cell.rows) {
        const [ours, browser] = [placeOf(part, cell), twin.placeAt(part, cell.at) as Place];
        const by = Math.max(...browser.map((one, k) => Math.abs(one - (ours[k] ?? 0))));
        yield { box: `${menu.box.name}/${cell.box.name}, ${when}`, by, browser, ours };
      }
    }
  }
}
