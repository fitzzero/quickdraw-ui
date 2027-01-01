// Structure out of a drawing. A hand draws a box anywhere, but the language knows rows and columns.
// This doesn't guess what the hand meant. It tries every place that the box could take, lays the page
// out each time, and compares. The best place has the box nearest to where it was drawn, and moves the
// others least.
import { change } from "#bones/change";
import type { Box } from "#bones/tree";
import { stirIn } from "#board/cost";
import type { Drawn, Try } from "#board/drawn";
import { homesFor, isOnEdge, isOpen } from "#board/home";
import { type Laid, numberOf, pictureOf, rectOf } from "#board/lay";
import { Names } from "#board/names";
import { layAfter, type Pull, type Reading } from "#board/reading";
import { area, between, common, distance, type Rect, share, shrink, start } from "#board/rect";
import { triesIn } from "#board/tries";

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
  return new Search(laid, pull, what, last).go() ?? [];
}
/** The same, a bit at a time. On a page with many boxes it takes longer than a hand wants to wait. */
export class Search {
  private readonly steps: Generator<undefined, readonly Landing[]>;
  constructor(...[laid, pull, what = { name: "Box" }, last]: Parameters<typeof land>) {
    this.steps = placesOf(laid, pull, what, last);
  }
  /** Goes on until it has all places, or until `isLate` says that it's enough for now. */
  go(isLate = (): boolean => false): readonly Landing[] | undefined {
    for (;;) {
      const { done, value } = this.steps.next();
      if (done) {
        return value;
      }
      if (isLate()) {
        return undefined;
      }
    }
  }
}
function* placesOf(
  laid: Laid,
  pull: Pull,
  what: Box,
  last?: Last,
): Generator<undefined, readonly Landing[]> {
  const all = yield* allPlaces(laid, pull, what);
  if (!last || !hasMoved(last, pull.slack)) {
    return all;
  }
  // A quick hand hasn't seen where its last box went. So it goes by where it drew that one.
  const others = yield* allPlaces(laid, movedLike(pull, last), what);
  const [one, two] = [all[0]?.cost ?? 0, others[0]?.cost ?? Number.POSITIVE_INFINITY];
  return two < one ? others : all;
}
const hasMoved = ({ drawn, rect }: Last, slack: number): boolean =>
  Math.hypot(rect.x - drawn.x, rect.y - drawn.y) > slack / 2;
function movedLike({ from, to, slack }: Pull, { drawn, rect }: Last): Pull {
  const [x, y] = [rect.x - drawn.x, rect.y - drawn.y];
  return { from: [from[0] + x, from[1] + y], to: [to[0] + x, to[1] + y], slack };
}
function* allPlaces(
  laid: Laid,
  { from, to, slack }: Pull,
  what: Box,
): Generator<undefined, readonly Landing[]> {
  // Nobody can draw into a page that shows another one once more.
  if (!isOpen(laid, 0)) {
    return [];
  }
  const [rect, names] = [between(from, to), new Names(laid.page)];
  const box = { ...what, name: names.free(what.name) };
  const drawn = { laid, rect, what: box, names, slack, isFree: isInFree(laid, rect, slack) };
  const landings: Landing[] = [];
  for (const one of triesIn(drawn, homesFor(laid, rect, from, slack))) {
    yield;
    // A plain box can go anywhere. But in a box that its own part shows, one that shows a part would be in itself without end.
    if (box.same === undefined || change(laid.tree, one.changes).wrong.length === 0) {
      landings.push(landingOf(drawn, one));
    }
  }
  return landings.sort((one, two) => one.cost - two.cost);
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
      if (at === 0 || !part.isThere[at]) {
        return true;
      }
      if (holds) {
        // In there it's free, but one can see the edge.
        return !isOnEdge(laid, at, drawn);
      }
      const seen = pictureOf(laid, at);
      // A corner that only just touches something doesn't count.
      return common(core, seen) <= Math.min(area(core), area(seen)) / 10;
    })
  );
}

/** Lays the page out as it would be, and says what speaks against it. */
function landingOf(drawn: Drawn, { how, changes, box, along, extra, isLoose }: Try): Landing {
  const { laid, what, names, isFree, slack } = drawn;
  const after = layAfter(laid, changes, how === "on top" ? box : undefined);
  const rect = rectOf(after.part, numberOf(after.page, box));
  const made = [what.name, names.row(0), names.row(1)];
  const { mean, most, tight, broken } = stirIn(laid, after, drawn.rect, (name) =>
    made.includes(name),
  );
  // It doesn't matter much how far it goes up to the others, once it's a bit away from them.
  const up = isLoose ? Math.max(0, start(drawn.rect, along) - start(rect, along) - 12) : 0;
  // In free room, nobody expects the others to move. But a hand is never exact.
  const push = isFree ? Math.max(0, most - slack) : most / 10;
  const stir = mean / 2 + push + tight + broken;
  const cost = distance(rect, drawn.rect) - up * 0.85 + stir + extra;
  return { how, changes, box, rect, after, cost };
}
