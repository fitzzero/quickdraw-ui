// The same for what stands at another box, such as a menu at its button: on a page that runs, in windows of several sizes,
// and while somebody scrolls.
import type { Tree } from "#bones/tree";
import { layOut, layOutStanding } from "#engine/layout";
import type { Cell } from "#engine/page";
import { newRuler, placeAt } from "#web/ruler";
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
import { resize } from "./written";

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
  const rooms = Array.from({ length: WINDOWS }, () => ({
    wide: 280 + Math.floor(next() * 800),
    high: 240 + Math.floor(next() * 700),
  }));
  const twin = comparison.open(tree, "Page", values, 390, 844);
  const [ruler, stands] = [newRuler(twin), new Stands()];
  const all: Difference[] = [];
  for (const room of rooms) {
    const says = `${room.wide} x ${room.high}`;
    resize(twin.root, room.wide, room.high);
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
  return { ...summed(all), texts: [] };
}

const NOWHERE = [0, 0, 0, 0] as const;
/** Everything in what stands at another box, and whether one sees that at all. */
function* menusIn(twin: Twin, when: string): Generator<Difference> {
  for (const { part, at } of standing(twin)) {
    const { list, isThere, away } = part;
    const menu = list.cells[at] as Cell;
    const isAway = away.has(at);
    const isHidden = twin.elementAt(part, at).style.visibility === "hidden";
    if (isHidden !== isAway) {
      const box = `${menu.box.name}, ${when}, which is ${isHidden ? "hidden" : "seen"}`;
      yield { box, by: Infinity, browser: NOWHERE, ours: NOWHERE };
    }
    for (const cell of isAway ? [] : list.cells.slice(at, menu.end)) {
      if (isThere[cell.at] && !cell.rows) {
        const [ours, browser] = [placeOf(part, cell), placeAt(twin, part, cell.at) as Place];
        const by = Math.max(...browser.map((one, k) => Math.abs(one - (ours[k] ?? 0))));
        yield { box: `${menu.box.name}/${cell.box.name}, ${when}`, by, browser, ours };
      }
    }
  }
}
