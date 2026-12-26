// Every place that a drawn box could take, and the changes that lead there: in one of the boxes around
// it, or on top of the page. Which one is the best isn't decided here.
import { type Sits, sitsAt, type Way } from "#bones/place";
import type { Box, Facts } from "#bones/tree";
import { Draft } from "#board/draft";
import { canHold, type Home, slotIn, stateIn } from "#board/home";
import { type Kid, type Laid, pictureOf, rectOf } from "#board/lay";
import type { Names } from "#board/names";
import type { Reading } from "#board/reading";
import { center, end, meet, other, type Rect, share, size, start } from "#board/rect";
import { handedOver, makeRow, moveInto, pairOf, type Run } from "#board/row";
import { factsFor, fitsIn, inSteps, placeFor, sizeIn, type Slot } from "#board/size";

/** What somebody has drawn, and where. */
export interface Drawn {
  readonly laid: Laid;
  readonly rect: Rect;
  /** The new box, before anything is known about its size and its place. */
  readonly what: Box;
  readonly names: Names;
  /** How far off a hand may be. */
  readonly slack: number;
  /** Nothing is to be seen where it was drawn. */
  readonly isFree: boolean;
}
/** One place, and what it takes to get there. */
export interface Try extends Pick<Reading, "how" | "changes" | "box"> {
  /** How the box and its neighbors follow each other there. */
  readonly along: Way;
  /** What speaks for it or against it from the start, in pixels. */
  readonly extra: number;
  /** It goes up to the others through free room. How far, that matters little. */
  readonly isLoose?: boolean;
}

/** All places in one box. */
export const triesIn = (drawn: Drawn, home: Home): readonly Try[] => [
  ...betweenTwo(drawn, home),
  ...runsBeside(drawn, home).map((run) => beside(drawn, home, run)),
  ...around(drawn, home),
];

// --- between two others, or at an end

function betweenTwo(drawn: Drawn, home: Home): readonly Try[] {
  const { rect, slack, what, laid } = drawn;
  const { kids, along, path } = home;
  const box = { ...what, ...stateIn(laid, home) };
  const extra = sticksOut(drawn, home) + lost(drawn, home);
  return Array.from({ length: kids.length + 1 }, (_, k) => [kids[k - 1], kids[k]] as const)
    .filter(([before, after]) => isBetween(drawn, along, before, after))
    .map(([before, after]) => {
      const slot = slotIn(home, before, after);
      const facts = factsFor(rect, slot, slack);
      const draft = new Draft();
      const place = before ? { after: before.path } : after ? { before: after.path } : "last";
      const to = draft.add(path, { ...box, ...facts }, place);
      const isLoose = goesUp(facts, rect, slot);
      return { how: "inside", changes: draft.changes, box: to, along, extra, isLoose };
    });
}
/** Whether it begins, ends or has its middle between the middles of these two. All other gaps are too far away. */
const isBetween = ({ rect, slack }: Drawn, along: Way, before?: Kid, after?: Kid): boolean =>
  [start, center, end].some((edge) => {
    const at = edge(rect, along);
    return (
      (!before || center(before.rect, along) < at + slack) &&
      (!after || center(after.rect, along) > at - slack)
    );
  });
/** It goes up to the others, unless its place says that it stands somewhere else. */
const goesUp = ({ at }: Facts, rect: Rect, slot: Slot): boolean =>
  !["middle", "end"].includes(sitsAt(at, slot.along)) && fitsIn(rect, slot);

/** A box that has a height of its own, or nothing in it, doesn't grow. So nothing should stick out of it. */
function sticksOut({ rect, slack }: Drawn, { cell, rect: own }: Home): number {
  const canGrow = cell.holds && cell.size[1] < 0;
  return canGrow ? 0 : Math.max(0, end(rect, 1) - end(own, 1) - slack) * 2;
}
/** Something low in a high row would get a whole column for itself. */
const lost = ({ rect, slack }: Drawn, { along, inner }: Pick<Slot, "along" | "inner">): number =>
  along === 0 && inner.high > 120 && rect.high < inner.high / 3 ? slack * 2 : 0;

// --- beside one or several: they get a row together, or a column

/** Each one that it was drawn beside, and all of those at once, as a picture stands beside two lines. */
function runsBeside(drawn: Drawn, home: Home): readonly Run[] {
  const { kids, along } = home;
  const [first, ...more] = kids.filter(
    ({ rect }) => meet(drawn.rect, rect, along) > size(rect, along) / 2,
  );
  const isAny = first && more.length > 0 && ![first, ...more].some((kid) => isCovered(drawn, kid));
  return [
    ...kids.filter((kid) => isBeside(drawn, home, kid)).map((kid): Run => [kid]),
    ...(isAny ? [[first, ...more] as const] : []),
  ];
}
function isBeside(drawn: Drawn, { along }: Home, kid: Kid): boolean {
  const { rect, laid } = drawn;
  const both = Math.min(size(rect, along), size(kid.rect, along));
  // What lies in a box that can hold it goes in there.
  const isIn = canHold(kid.cell) && share(rect, kid.rect) > 0.5;
  return (
    !isIn &&
    !isCovered(drawn, kid) &&
    meet(rect, kid.rect, along) >= both * 0.4 &&
    !isInMiddleOf(rect, pictureOf(laid, kid.cell.at), other(along))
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
/** Whether it was drawn over most of a box. Nobody who does that means a place beside it. */
const isCovered = (drawn: Drawn, { rect }: Kid): boolean => share(rect, drawn.rect) > 0.6;

function beside(drawn: Drawn, home: Home, run: Run): Try {
  const { laid, rect, slack, what, names, isFree } = drawn;
  const pair = pairOf(laid, home, run, rect, slack);
  const { along } = pair.slot;
  const draft = new Draft();
  const { path, place } = makeRow(draft, pair, names);
  const facts = factsFor(rect, pair.slot, slack);
  const state = pair.isAll ? stateIn(laid, home) : {};
  const box = draft.add(path, { ...what, ...state, ...facts }, place);
  // In free room, or in line with them, that's what one means.
  const isMeant = isFree || isInLine(rect, home.along, run);
  const news = pair.isAll ? (along === 0 ? 4 : 14) : slack * (isMeant ? 0.5 : 1.5);
  const extra = news + lost(drawn, pair.slot);
  const isLoose = goesUp(facts, rect, pair.slot);
  return { how: "beside", changes: draft.changes, box, along, extra, isLoose };
}

/** Whether the middle of what was drawn is near the middle of theirs. */
function isInLine(rect: Rect, along: Way, run: Run): boolean {
  const [first, last] = [start(run[0].rect, along), end((run.at(-1) ?? run[0]).rect, along)];
  return Math.abs(center(rect, along) - (first + last) / 2) < (last - first) / 4;
}

// --- around some: they go into the new box

function around(drawn: Drawn, home: Home): readonly Try[] {
  const { kids, along, path, cell } = home;
  const [first, ...more] = kids.filter((kid) => isCovered(drawn, kid));
  // Around everything that is in a box, there is a box already. Only a page is none.
  if (!first || (more.length + 1 === kids.length && cell.up >= 0)) {
    return [];
  }
  const run = [first, ...more] as const;
  const row = along === 0 && { row: true as const };
  const draft = new Draft();
  const box = { ...drawn.what, ...row, ...factsAround(drawn, home, run) };
  const to = moveInto(draft, run, path, box, { before: first.path });
  const extra = missing(drawn, run) * 2 - drawn.slack * 2;
  return [{ how: "around", changes: draft.changes, box: to, along, extra }];
}
function factsAround({ rect, slack }: Drawn, home: Home, run: Run): Facts {
  const { kids, along, gap } = home;
  const last = run.at(-1) ?? run[0];
  const slot = slotIn(home, kids[kids.indexOf(run[0]) - 1], kids[kids.indexOf(last) + 1], run);
  const own = factsFor(rect, slot, slack);
  const { at: _at, ...handed } = handedOver(run, along);
  const long = end(last.rect, along) - start(run[0].rect, along);
  const filled = run.reduce((sum, kid) => sum + size(kid.rect, along) + gap, 0);
  if (long > filled + slack * 2) {
    // There is free room between them. Without its size, they would all move together.
    const { rest: _rest, ...others } = handed;
    return { ...own, ...others };
  }
  // As big as what is in it, that's what one means. Nobody draws that exactly.
  const { rest: _own, [along === 0 ? "wide" : "high"]: _size, at, ...others } = own;
  // No word means the middle of one direction and all of the other one.
  const isLost = handed.rest === true && at?.includes("middle") === true;
  return { ...others, ...(at && !isLost && { at }), ...handed };
}
/**
 * Whoever draws around something stays a bit away from it on all four sides, and does that for nothing
 * else. So this counts what is missing there.
 */
function missing({ rect }: Drawn, run: Run): number {
  const sides = ([0, 1] as const).flatMap((way) => [
    Math.min(...run.map((kid) => start(kid.rect, way))) - start(rect, way),
    end(rect, way) - Math.max(...run.map((kid) => end(kid.rect, way))),
  ]);
  return sides.reduce((sum, side) => sum + Math.max(0, 8 - side), 0);
}

// --- on top of the page

/** Nothing ever has to move for that, so it would always win. That's why it costs something. */
export function onTop({ laid, rect, what }: Drawn): Try {
  const { page, part } = laid;
  const all = rectOf(part, 0);
  const isFull = (way: Way): boolean => size(rect, way) > size(all, way) * 0.9;
  const sitsIn = (way: Way): Sits => {
    const [before, after] = [start(rect, way) - start(all, way), end(all, way) - end(rect, way)];
    const isMiddle = Math.abs(before - after) < size(all, way) * 0.16;
    return isFull(way) ? "fill" : isMiddle ? "middle" : before < after ? "start" : "end";
  };
  const at = placeFor(sitsIn(0), sitsIn(1));
  const facts: Facts = {
    over: page.screen,
    ...(!isFull(0) && sizeIn(0, inSteps(rect.wide))),
    ...(!isFull(1) && sizeIn(1, inSteps(rect.high))),
    ...(at && { at }),
  };
  const draft = new Draft();
  const box = draft.add(page.screen, { ...what, ...facts });
  return { how: "on top", changes: draft.changes, box, along: 1, extra: 130 };
}
