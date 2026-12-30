// Every place that a drawn box could take, and the changes that lead there: in one of the boxes around
// it, or on top of the page. Which one is the best isn't decided here.
import { betweenTwo, goesUp, lost, sticksOut } from "#board/between";
import { Draft } from "#board/draft";
import type { Drawn, Try } from "#board/drawn";
import { aroundSome, isCovered, onTop } from "#board/frame";
import { canHold, type Home, isOnEdge, stateIn } from "#board/home";
import { isAsTable, type Kid, pictureOf } from "#board/lay";
import { pairOf, type Run } from "#board/pair";
import { center, end, meet, other, type Rect, share, size, start, type Way } from "#board/rect";
import { factsFor } from "#board/size";
import { makeRow } from "#board/wrap";

/** All of them. `homes` are the boxes around it, the innermost first. */
export function triesIn(drawn: Drawn, homes: readonly Home[]): readonly Try[] {
  const { laid, rect, slack } = drawn;
  // Whoever draws in a box means that one before the box around it. A box that nobody drew isn't meant, and
  // neither is one that somebody drew right on the edge of.
  const isMeant = ({ cell }: Home): boolean => !cell.isBare && !isOnEdge(laid, cell.at, rect);
  const inHomes = homes.flatMap((home, k) => {
    const out = homes.slice(0, k).filter(isMeant).length;
    const all = [
      ...betweenTwo(drawn, home),
      ...runsBeside(drawn, home).map((run) => beside(drawn, home, run)),
      ...aroundSome(drawn, home),
    ];
    return all.map((one) => ({ ...one, extra: one.extra + (out * slack) / 2 }));
  });
  return [...inHomes, onTop(drawn)];
}

/** Each one that it was drawn beside, and all of those at once, as a picture stands beside two lines. */
function runsBeside(drawn: Drawn, home: Home): readonly Run[] {
  const { along } = home;
  // A row is as wide as its table, so nothing stands beside it.
  const kids = home.kids.filter(({ cell }) => !isAsTable(cell));
  const single = kids.filter((kid) => isBeside(drawn, home, kid)).map((kid): Run => [kid]);
  const [first, ...more] = kids.filter(
    ({ rect }) => meet(drawn.rect, rect, along) > size(rect, along) / 2,
  );
  if (!first || more.length === 0 || [first, ...more].some((kid) => isCovered(drawn, kid))) {
    return single;
  }
  return [...single, [first, ...more]];
}
function isBeside(drawn: Drawn, { along }: Home, kid: Kid): boolean {
  const { rect, laid } = drawn;
  const both = Math.min(size(rect, along), size(kid.rect, along));
  // What lies in a box that can hold it goes in there.
  const { cell } = kid;
  const isIn = canHold(cell) && share(rect, kid.rect) > 0.5 && !isOnEdge(laid, cell.at, rect);
  return (
    !isIn &&
    !isCovered(drawn, kid) &&
    meet(rect, kid.rect, along) >= both * 0.4 &&
    !isInMiddleOf(rect, pictureOf(laid, cell.at), other(along))
  );
}
/** Somebody drew over something that is to be seen, and not at one of its ends. */
function isInMiddleOf(rect: Rect, picture: Rect, way: Way): boolean {
  const [before, after] = [
    start(rect, way) - start(picture, way),
    end(picture, way) - end(rect, way),
  ];
  const isAtEnd = Math.min(before, after) < size(picture, way) / 5;
  const isSmall = size(rect, way) < size(picture, way) / 2;
  return share(rect, picture) > 0.9 && !(isAtEnd && isSmall);
}

function beside(drawn: Drawn, home: Home, run: Run): Try {
  const { laid, rect, slack, what, names, isFree } = drawn;
  const pair = pairOf(drawn, home, run);
  const { along } = pair.slot;
  const draft = new Draft();
  const { path, place } = makeRow(draft, pair, names);
  const facts = factsFor(rect, pair.slot, slack, what);
  const state = pair.isAll ? stateIn(laid, home) : {};
  const box = draft.add(path, { ...what, ...state, ...facts }, place);
  // In free room, or in line with them, that's what one means.
  const isMeant = isFree || isInLine(rect, home.along, run);
  const news = pair.isAll ? (along === 0 ? 4 : 14) : slack * (isMeant ? 0.5 : 1.5);
  // Below a button in a low row there is no room, although nothing would have to move for it.
  const out = along === 1 ? sticksOut(drawn, home) : 0;
  const extra = news + lost(drawn, pair.slot) + out;
  const isLoose = goesUp(facts, rect, pair.slot);
  return { how: "beside", changes: draft.changes, box, along, extra, isLoose };
}

/** Whether the middle of what was drawn is near the middle of theirs. */
function isInLine(rect: Rect, along: Way, run: Run): boolean {
  const [first, last] = [start(run[0].rect, along), end((run.at(-1) ?? run[0]).rect, along)];
  return Math.abs(center(rect, along) - (first + last) / 2) < (last - first) / 4;
}
