// Structure out of a drawing. A hand draws a box anywhere, but the language knows rows and columns.
// This doesn't guess what the hand meant. It tries every place that the box could take, lays the page
// out each time, and compares. The best place has the box nearest to where it was drawn, and moves the
// others least.
import type { Box } from "#bones/tree";
import { stirIn } from "#board/cost";
import { homesFor, isOpen } from "#board/home";
import { type Laid, layPage, numberOf, pictureOf, rectOf } from "#board/lay";
import { Names } from "#board/names";
import type { Pull, Reading } from "#board/reading";
import { area, between, common, distance, type Rect, share, shrink, start } from "#board/rect";
import { redraw } from "#board/redraw";
import { type Drawn, onTop, triesIn, type Try } from "#board/tries";

/** A place that a drawn box could take. */
export interface Landing extends Reading {
  /** What speaks against it, in pixels. */
  readonly cost: number;
}

/** The box that a hand drew right before, when nothing else has changed since: where it was drawn, and where it landed. */
export interface Last {
  readonly drawn: Rect;
  readonly rect: Rect;
}

/**
 * All places that a new box could take, the best one first. `laid` has to be the page from when the hand
 * went down. Otherwise the boxes that make room would change the answer, and everything would tremble.
 * With `last`, two boxes that somebody draws quickly side by side also land side by side.
 */
export function land(
  laid: Laid,
  pull: Pull,
  what: Box = { name: "Box" },
  last?: Last,
): readonly Landing[] {
  const all = allPlaces(laid, pull, what);
  // A quick hand hasn't seen where its last box went. So it goes by where it drew that one.
  const others = last ? allPlaces(laid, movedLike(pull, last), what) : [];
  const [one, two] = [all[0]?.cost ?? 0, others[0]?.cost ?? Number.POSITIVE_INFINITY];
  return two < one ? others : all;
}
function movedLike({ from, to, slack }: Pull, { drawn, rect }: Last): Pull {
  const [x, y] = [rect.x - drawn.x, rect.y - drawn.y];
  return { from: [from[0] + x, from[1] + y], to: [to[0] + x, to[1] + y], slack };
}
function allPlaces(laid: Laid, { from, to, slack }: Pull, what: Box): readonly Landing[] {
  // Nobody can draw into a page that shows another one once more.
  if (!isOpen(laid, 0)) {
    return [];
  }
  const [rect, names] = [between(from, to), new Names(laid.page)];
  const box = { ...what, name: names.free(what.name) };
  const drawn = { laid, rect, what: box, names, slack, isFree: isInFree(laid, rect, slack) };
  // Whoever draws in a box means that one before the box around it.
  const tries = homesFor(laid, rect, from, slack).flatMap((home, k) =>
    triesIn(drawn, home).map((one) => ({ ...one, extra: one.extra + (k * slack) / 2 })),
  );
  return [...tries, onTop(drawn)]
    .map((one) => landingOf(drawn, one))
    .sort((one, two) => one.cost - two.cost);
}

/** Whether something was drawn where nothing is to be seen. Then nobody expects the others to move. */
function isInFree(laid: Laid, drawn: Rect, slack: number): boolean {
  const { page, part } = laid;
  const core = shrink(drawn, slack);
  // Beyond the end of the page there is no room at all.
  const isOnPage = share(core, rectOf(part, 0)) > 0.99;
  return (
    isOnPage &&
    page.cells.every(({ at, holds }) => {
      const seen = at === 0 || holds || !part.isThere[at] ? undefined : pictureOf(laid, at);
      // A corner that only just touches something doesn't count.
      return !seen || common(core, seen) <= Math.min(area(core), area(seen)) / 10;
    })
  );
}

/** Lays the page out as it would be, and says what speaks against it. */
function landingOf(drawn: Drawn, { how, changes, box, along, extra, isLoose }: Try): Landing {
  const { laid, what, names, isFree } = drawn;
  const means = how === "on top" ? { ...laid.means, over: box } : laid.means;
  const after = layPage(redraw(laid.tree, changes), laid.page.screen, means);
  const rect = rectOf(after.part, numberOf(after.page, box));
  const made = [what.name, names.row(0), names.row(1)];
  const { mean, most, tight, broken } = stirIn(laid, after, (name) => made.includes(name));
  // It doesn't matter much how far it goes up to the others, once it's a bit away from them.
  const up = isLoose ? Math.max(0, start(drawn.rect, along) - start(rect, along) - 12) : 0;
  const stir = mean / 2 + (isFree ? most : most / 10) + tight + broken;
  const cost = distance(rect, drawn.rect) - up * 0.85 + stir + extra;
  return { how, changes, box, rect, after, cost };
}
