// A sidebar, or a bar at the top or the bottom: as long as its page, and much less wide. Whoever brings one means a side of the
// page, and not a place among the boxes that are there. So it goes beside all of them, and is as long as the page again.
import type { Box } from "#bones/tree";
import { type Landing, Search } from "#board/land";
import { cellAt, type Laid, rectOf } from "#board/lay";
import { readingOf, type Reading } from "#board/reading";
import { distance, end, other, type Rect, size, start, type Way } from "#board/rect";

/** From so much of a page's length on, it is one, and up to so much of its width. */
const [LONG, WIDE] = [0.75, 0.5];

export interface Rail {
  /** Which side of the page it is. */
  readonly side: string;
  /** All of that side, as wide as the rail. */
  readonly rect: Rect;
  /** It's thin in this direction, and so the page goes on beside it. */
  readonly way: Way;
}
/** Nothing comes back for anything else, or as long as it covers no side of the page. */
export function railOn({ page, part }: Laid, rect: Rect): Rail | undefined {
  const [{ look }, all] = [cellAt(page, 0), rectOf(part, 0)];
  const room = {
    ...{ x: look.padX, y: look.padY },
    ...{ wide: all.wide - look.padX * 2, high: all.high - look.padY * 2 },
  };
  for (const way of [0, 1] as const) {
    const [long, wide] = [other(way), way].map((one) => size(rect, one) / size(room, one));
    const [before, after] = [start(rect, way) - start(room, way), end(room, way) - end(rect, way)];
    const isThere = Math.min(before, after) < size(rect, way) / 2;
    if (long !== undefined && long > LONG && wide !== undefined && wide < WIDE && isThere) {
      const isAfter = after < before;
      const from = isAfter ? end(room, way) - size(rect, way) : start(room, way);
      return {
        ...{ way, side: `${way} ${isAfter ? "after" : "before"}` },
        rect:
          way === 0 ? { ...room, x: from, wide: rect.wide } : { ...room, y: from, high: rect.high },
      };
    }
  }
  return undefined;
}
/** Looks for the place, a bit at a time. */
export const searchFor = (laid: Laid, { rect }: Rail, box: Box, slack: number): Search =>
  new Search(
    laid,
    { from: [rect.x, rect.y], to: [rect.x + rect.wide, rect.y + rect.high], slack },
    box,
  );
/** The place at which it's most like that. There it fills the side by itself, and needs no word for how long it is. */
export function bestFor(
  laid: Laid,
  { rect, way }: Rail,
  box: Box,
  landings: readonly Landing[],
): Reading | undefined {
  const long = way === 0 ? "high" : "wide";
  const all = landings
    .filter(({ how }) => how === "inside" || how === "beside")
    .filter(({ changes }) =>
      changes.every((one) => one.do !== "add" || one.box[long] === undefined),
    )
    .map((one) => ({ one, far: Math.round(distance(one.rect, rect)) }))
    .sort((a, b) => a.far - b.far || a.one.cost - b.one.cost);
  const best = all[0]?.one;
  if (!best) {
    return undefined;
  }
  // What its part says about its size, it needn't say itself.
  const changes = best.changes.map((change) => {
    if (change.do !== "add" || change.box.same !== box.same) {
      return change;
    }
    const { wide: _wide, high: _high, ...own } = change.box;
    return { ...change, box: own };
  });
  const plain = readingOf(laid, best.how, changes, best.box);
  return plain && distance(plain.rect, best.rect) < 2 ? plain : best;
}
