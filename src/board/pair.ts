// Something is about to stand beside a box, or beside several. This says which row they get, where those
// that are there already stand in it, and who takes the rest. wrap.ts writes that down.
import type { Sits, Way } from "#bones/place";
import { areAlike, BIGGER, fillTogether, isSmallCell, saidIn } from "#board/again";
import type { Aim } from "#board/drawn";
import { type Home, isHeld, slotIn } from "#board/home";
import { insideOf, type Kid, type Laid, pictureOf, saidBy } from "#board/lay";
import { center, end, other, type Rect, size, spanOf, start, stretch } from "#board/rect";
import { hasFree, isAtEnd, nearIn, roomIn, type Slot, type Stand, standsIn } from "#board/size";
import type { Cell } from "#engine/page";

/** One box, or several that follow each other. */
export type Run = readonly [Kid, ...Kid[]];
/** How a row stands among the others in its box. */
type Fit =
  /** It takes all the room that is left there. */
  | "whole"
  /** The two of them stand in the middle together, so it has the place that the old one had. */
  | "middle"
  /** They stand in the middle and fill the other direction. No word says that, so it gets a size. */
  | "wide"
  /** It's only as high as they are, and stands where the old one stood. */
  | "low";

/** Those that are there already, and what comes to stand beside them. */
export interface Pair {
  readonly aim: Aim;
  readonly home: Home;
  readonly run: Run;
  readonly fit: Fit;
  /** Where they are to be seen. */
  readonly picture: Rect;
  /** The new one comes behind them, and not before. */
  readonly isAfter: boolean;
  /** Nothing else is in their box. So that one becomes the row. */
  readonly isAll: boolean;
  /** Where they stand in it. */
  readonly stand: Stand;
  /** They take all the room that the new one leaves. */
  readonly isRest: boolean;
  /** The room that the new one gets. */
  readonly slot: Slot;
}

export function pairOf(aim: Aim, home: Home, run: Run): Pair {
  const { laid, rect, slack } = aim;
  const { along, inner, gap } = home;
  const way = other(along);
  const picture = pictureOfAll(laid, home, run);
  const isAfter = center(rect, way) > center(picture, way);
  const fit = fitOf(aim, home, run, picture);
  const isAll = isAlone(laid, home, run, fit);
  // Such a row is as high as its room, whatever stands in it. A box that's only as high as what is in it
  // stays that way when it becomes the row.
  const isHigh = fit === "whole" || (isAll && !home.isEndless);
  const [from, to] = isHigh ? roomFor(home, run) : [start(picture, along), end(picture, along)];
  const numbers = run.map(({ cell }) => cell.at);
  const row: Slot = {
    ...{ inner: stretch(inner, along, from, to), along: way, gap },
    ...{ isTaken: false, canGrow: !isHigh },
    // What stands in it could make it longer.
    isEndless: home.canGrow && !isHeld(laid, home.cell.at, way, numbers),
  };
  // First they get their place beside the new one, and then the new one beside them.
  const seen = { ...row, ...neighbor(!isAfter, { rect, side: isAfter ? "end" : "start" }) };
  const stand = fit === "middle" ? TOGETHER : standInRow(run, picture, seen, slack);
  const side = isAfter && stand.along !== "end" ? "start" : "end";
  const slot = { ...row, ...neighbor(isAfter, { rect: picture, side }) };
  const share = shareIn({ aim, home, run, fit, picture, isAfter, stand, slot });
  return {
    ...{ aim, home, run, fit, picture, isAfter, isAll },
    ...{ stand, isRest: share.isRest },
    slot: { ...slot, isTaken: share.isRest && !share.isShared, isFull: share.isFull },
  };
}
const neighbor = (isBefore: boolean, one: NonNullable<Slot["after"]>): Partial<Slot> =>
  isBefore ? { before: one } : { after: one };
/** The row has their place then, so they need none. */
const TOGETHER: Stand = { along: "fill", across: "fill", isFull: false };
/** Where they stand in the row. When that's only as high as they are, they keep their height. */
function standInRow([{ cell }, ...more]: Run, picture: Rect, row: Slot, slack: number): Stand {
  const { along, canGrow } = row;
  if (more.length > 0) {
    const own = standsIn(picture, row, slack);
    return { ...own, isFull: own.isFull && !canGrow };
  }
  const isSmallOne = isSmallCell(cell, along);
  const own = standsIn(picture, row, slack, isSmallOne);
  const next = alongRow(cell, own.along, picture, row, slack);
  if (isSmallOne) {
    // Where the row is only as high as what is in it, it stands in the middle of that.
    return { along: next, across: canGrow || own.isFull ? "fill" : own.across, isFull: false };
  }
  const isFull = own.isFull && !canGrow;
  // A high row is higher than what is in it. So without a height, it has to say that it stands at the top.
  const isSmall = !canGrow && !isFull && own.across === "fill" && cell.size[other(along)] < 0;
  return { along: next, across: isSmall ? "start" : own.across, isFull };
}
/** What one says along the row. `seen` is where it's to be seen there. */
function alongRow(cell: Cell, seen: Sits, picture: Rect, row: Slot, slack: number): Sits {
  const { along } = row;
  const wasSmall = isSmallCell(cell, other(along));
  // In the row that it comes from, a small one needs its word also for the top.
  const said = wasSmall ? saidBy(cell)[along] : saidIn(cell, along);
  if (wasSmall && said === "fill" && seen === "end") {
    // It stood in the middle without a word. So it only goes to the end when somebody says so.
    return "middle";
  }
  // What it said before stays where it's still true. Once the new one is gone again, it needs that.
  const isTrue = seen === "fill" && (said === "start" || !hasFree(picture, row, slack));
  return isTrue ? said : seen;
}

/** All the room that the others leave, from where these begin. */
function roomFor(home: Home, run: Run): readonly [from: number, to: number] {
  const { inner, along, gap, kids } = home;
  const [from] = roomIn(slotFor(home, run));
  const others = kids.filter((kid) => !run.includes(kid));
  const taken = others.reduce((sum, { rect }) => sum + size(rect, along) + gap, 0);
  return [from, from + size(inner, along) - taken];
}
/** The room between those before and behind them. */
export function slotFor(home: Home, run: Run): Slot {
  const { kids } = home;
  const at = kids.indexOf(run[0]);
  return slotIn(home, kids[at - 1], kids[at + run.length], run);
}
function fitOf(aim: Aim, home: Home, run: Run, picture: Rect): Fit {
  const { along, inner, gap } = home;
  const way = other(along);
  const sits = saidBy(run[0].cell);
  const isSingle = run.length === 1;
  if (isSingle && sits[way] === "middle" && !isUpToEdge(aim, home, picture)) {
    return "middle";
  }
  if (takeAll(aim, home, run, picture)) {
    return "whole";
  }
  if (!isSingle || sits[along] !== "middle") {
    return "low";
  }
  const isWide = fillTogether({ inner, along: way, gap }, [picture, aim.rect], aim.slack);
  return isWide ? "wide" : "middle";
}
/** Whoever draws up to the edge of the room doesn't mean its middle. */
function isUpToEdge({ rect, slack }: Aim, { along, inner }: Home, picture: Rect): boolean {
  const way = other(along);
  const isAfter = center(rect, way) > center(picture, way);
  const left = isAfter ? end(inner, way) - end(rect, way) : start(rect, way) - start(inner, way);
  return left <= nearIn({ inner, along: way }, slack);
}
/** Whether no room is left in their box, once the new one is beside them. */
function takeAll({ rect, slack }: Aim, home: Home, run: Run, picture: Rect): boolean {
  const others = home.kids.filter((kid) => !run.includes(kid)).map((kid) => kid.rect);
  const isFull = fillTogether(slotIn(home), [...others, spanOf([picture, rect])], slack);
  return run.some(({ box }) => box.rest) || (isFull && !slotFor(home, run).isTaken);
}
/** Whether a box can go the other way, because nothing else is in there. A table never does. */
const isAlone = ({ page }: Laid, { cell }: Home, run: Run, fit: Fit): boolean =>
  insideOf(page, cell.at).length === run.length &&
  !(cell.box.scrolls ?? cell.table) &&
  // One at the end of the free room gets a row down there. Otherwise nothing could come above it.
  (run.length > 1 || run[0].side === "start" || fit === "whole");

/** Whether they fill the row together with the new one, and whether they take the rest of it. */
function shareIn(pair: Omit<Pair, "isAll" | "isRest">): {
  readonly isFull: boolean;
  readonly isRest: boolean;
  /** The new one takes some of the rest, too. */
  readonly isShared?: boolean;
} {
  const { aim, home, run, fit, picture, isAfter, stand, slot } = pair;
  const { rect, slack } = aim;
  const way = slot.along;
  const isFull = fit === "middle" || fillTogether(slot, [picture, rect], slack);
  const isBigger = isFull && fit !== "middle" && size(picture, way) > size(rect, way) * BIGGER;
  // No word means the rest of one way and the middle of the other. Then nobody takes it.
  const isStuck = isBigger && run.length === 1 && stand.across === "middle";
  const share = { isFull: isFull && !isStuck, isRest: isBigger && !isStuck };
  if (isFull && isHalf(pair)) {
    return { isFull, isRest: true, isShared: true };
  }
  if (!run.some((kid) => fillsRoom(kid, way, run.length === 1))) {
    return share;
  }
  // What fills its room gives some of it up. For words, the room of their letters is enough, unless
  // the new one stands at the far end.
  const isShort = size(picture, way) < size(home.inner, way) - slack * 4;
  return { ...share, isRest: !isShort || !isAfter || isAtEnd(rect, slot, slack) };
}
/** Side by side and about as wide as each other, both take the rest. Words are as wide as what they say. */
function isHalf({ aim, run, fit, picture, stand, slot }: Omit<Pair, "isAll" | "isRest">): boolean {
  const { cell } = run[0];
  const canTake = run.length > 1 || cell.size[0] >= 0 || cell.isBare;
  const isPlaced = fit === "middle" || stand.across === "middle";
  const isAlike = areAlike([picture, aim.rect].map(({ wide }) => wide));
  return slot.along === 0 && canTake && !isPlaced && isAlike;
}
/** Whether it needs all the room across. In a group of several, a place there needs it as well. */
function fillsRoom({ cell: { sits, size: own } }: Kid, way: Way, isSingle: boolean): boolean {
  const isPlaced = sits[way] === "middle" || sits[way] === "end";
  return isPlaced ? !isSingle : sits[way] === "fill" && own[way] < 0;
}
/** Across, where they are to be seen. Along, from the first one to the last one. */
function pictureOfAll(laid: Laid, { along, inner }: Home, run: Run): Rect {
  const way = other(along);
  const [whole, seen] = [
    spanOf(run.map(({ rect }) => rect)),
    spanOf(run.map(({ cell }) => pictureOf(laid, cell.at))),
  ];
  const band = stretch(inner, along, start(whole, along), end(whole, along));
  return stretch(band, way, start(seen, way), end(seen, way));
}
