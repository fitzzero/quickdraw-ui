// What the old boxes say once there is a new one among them: what is true where they stand then. Nobody
// gets a size that they didn't have. When they fill their room together, one of them takes the rest, so
// that they fill it on another screen as well.
import { isPicture, isSmall, type Sits, type Way } from "#bones/place";
import type { Draft, Says } from "#board/draft";
import type { Aim } from "#board/drawn";
import { type Home, homeAt, slotIn } from "#board/home";
import { type Kid, saidBy } from "#board/lay";
import { end, other, type Rect, size, spanOf, start, stretch } from "#board/rect";
import {
  freeAround,
  nearIn,
  placeIn,
  placeOfSmall,
  type Slot,
  type Stand,
  standsIn,
} from "#board/size";
import type { Cell } from "#engine/page";

const SIZES = ["wide", "high"] as const;

/** What a box says where it stands from now on. */
export function again(
  { box, cell }: Pick<Kid, "box" | "cell">,
  along: Way,
  { across, isFull, ...stand }: Stand,
  isRest: boolean,
  keepsSize = false,
): Says {
  const [long, wide] = [SIZES[along], SIZES[other(along)]];
  // What takes the rest has no place.
  const next = isRest ? "fill" : stand.along;
  // No word means the middle of one direction and all of the other one. So there it keeps its size.
  const isHalf = next === "middle" && across === "fill";
  // A picture without a height fills the row, so it needs none for that.
  const isSmallOne = isSmallAgain(cell, along, isFull);
  const at = isSmallOne
    ? placeOfSmall(next, across)
    : isHalf
      ? "middle"
      : placeIn(along, next, across);
  const { onlyIn } = box;
  return {
    now: {
      ...(isRest && { rest: true }),
      ...(at && { at }),
      ...(onlyIn !== undefined && { onlyIn }),
    },
    // A small one in a row only fills it by its size.
    not: [
      ...(isRest && !keepsSize ? [long] : []),
      ...(isFull && !isHalf && !isSmallOne ? [wide] : []),
    ],
  };
}
const isSmallAgain = (cell: Cell, along: Way, isFull: boolean): boolean =>
  isSmallCell(cell, along) && !(isFull && isPicture(cell.box.kind));
/** Whether it's a small one, and those around it go from left to right. What a part repeats counts as well. */
export const isSmallCell = ({ box, holds }: Cell, along: Way): boolean =>
  along === 0 && isSmall(box, holds);
/** Where a box stands from now on that keeps its place among the others in there. */
export function standsStill({ cell, rect }: Kid, slot: Slot, slack: number): Stand {
  const way = other(slot.along);
  if (isSmallCell(cell, slot.along)) {
    return { along: inLine(cell, slot.along), across: saidBy(cell)[1], isFull: false };
  }
  const { across, isFull } = standsIn(rect, slot, slack);
  const said = saidIn(cell, way);
  // Without a word, what has no size there would fill the room. So it only goes without one if it did before.
  const isOpen = across === "fill" && cell.size[way] < 0 && said !== "fill";
  return {
    along: inLine(cell, slot.along),
    across: isOpen ? (isFull ? said : "start") : across,
    isFull: isFull && !slot.canGrow,
  };
}
/** Among others, no word is needed for the start. In a column of a table, that says that it doesn't fill it. */
const inLine = (cell: Cell, way: Way): Sits => {
  const sits = saidBy(cell)[way];
  return sits === "start" && !(way === 0 && cell.column) ? "fill" : sits;
};
/**
 * What a box says across the others. There, the start only needs a word for what is as big as what is in it,
 * because that would fill the room without one. And a row that nobody drew looks the same either way.
 */
export const saidIn = (cell: Cell, way: Way): Sits =>
  cell.size[way] < 0 && !cell.isBare ? saidBy(cell)[way] : inLine(cell, way);

// --- who takes the rest

type Room = Pick<Slot, "inner" | "along" | "gap" | "isEndless" | "over">;

/** Whether these are together as big as their room. Where they stand now says nothing: that changes. */
export function fillTogether(room: Room, rects: readonly Rect[], slack: number): boolean {
  const { inner, along, gap, isEndless, over = 0 } = room;
  const all = rects.reduce((sum, rect) => sum + size(rect, along) + gap, over - gap);
  return !isEndless && Math.abs(size(inner, along) - all) <= nearIn(room, slack);
}

/** Whether they fill their room, and who takes the rest of it then. */
export interface Share {
  readonly isFull: boolean;
  /** The old ones among them. More than one of them only when all share it, the new one as well. */
  readonly takers: readonly Kid[];
}
/** About as big as each other, as somebody draws three cards or four columns. */
export const areAlike = (sizes: readonly number[]): boolean =>
  sizes.length > 1 && Math.max(...sizes) <= Math.min(...sizes) * 1.25;
/**
 * Side by side, those that are alike share it. Below each other they are a list, and that can go on, so
 * they keep their height. Of all others the biggest one takes it, and one in the middle counts double. A
 * new one among them is only a rectangle. It takes the rest unless another one is a good deal bigger,
 * because nobody likes to see an old box change for nothing.
 */
export function shareOf(room: Room, line: readonly (Kid | Rect)[], slack: number): Share {
  const rects = line.map((one) => (isKid(one) ? one.rect : one));
  const isFull = fillTogether(room, rects, slack);
  if (!isFull || line.some((one) => isKid(one) && one.box.rest)) {
    return { isFull, takers: [] };
  }
  const kids = line.filter(isKid);
  if (areAlike(rects.map((rect) => size(rect, room.along)))) {
    const isShared = room.along === 0 && kids.every((kid) => canTake(kid, room, slack));
    if (isShared || line.length > 2) {
      return { isFull: isShared, takers: isShared ? kids : [] };
    }
  }
  const weights = line.map((one, at) => {
    const isInner = at > 0 && at < line.length - 1;
    const { rect, by } = isKid(one) ? { rect: one.rect, by: 1 } : { rect: one, by: BIGGER };
    return size(rect, room.along) * by * (isInner ? 2 : 1);
  });
  const best = line[weights.indexOf(Math.max(...weights))];
  if (!best || !isKid(best)) {
    return { isFull, takers: [] };
  }
  // Where the biggest one can't take it, a small one shouldn't either.
  const isTaken = canTake(best, room, slack);
  return { isFull: isTaken, takers: isTaken ? [best] : [] };
}
/** So much bigger has to be whoever takes the rest away from a new box. */
export const BIGGER = 1.5;
const isKid = (one: Kid | Rect): one is Kid => "cell" in one;
/** Words are as big as what they say. And no word means the rest of one way and the middle of the other. */
const canTake = ({ cell, rect }: Kid, room: Room, slack: number): boolean =>
  (cell.size[room.along] >= 0 || cell.isBare) &&
  (isSmallCell(cell, room.along) ||
    standsIn(rect, { ...room, isTaken: false }, slack).across !== "middle");

/** It takes the rest from now on, and needs no size for that. */
export function giveRest(draft: Draft, aim: Aim, home: Home, kid: Kid): void {
  const says = again(kid, home.along, standsStill(kid, slotIn(home), aim.slack), true);
  draft.settle(kid.path, kid.box, says);
  loosen(draft, aim, kid, kid.path, says);
}

// --- who stands in the middle

/**
 * What stands in the middle of the free room takes those behind it along. With a new one right beside it,
 * they can reach one end of that room. Then they aren't in the middle any more, and stay where they are.
 */
export function askAgain(
  draft: Draft,
  { rect, slack }: Aim,
  home: Home,
  kid?: Kid,
): Kid | undefined {
  const { along, gap, kids, cell } = home;
  // In a table, that's the middle of its column.
  if (kid?.cell.sits[along] !== "middle" || cell.lined || kids.some(({ box }) => box.rest)) {
    return kid;
  }
  const at = kids.indexOf(kid);
  const group = kids.slice(at).filter(({ side }) => side === "middle");
  const slot = slotIn(home, kids[at - 1], kids[at + group.length]);
  const near = nearIn(slot, slack);
  const [old, all] = [group, [...group, { rect }]].map((some) =>
    spanOf(some.map((one) => one.rect)),
  );
  if (!old || !all || size(all, along) - size(old, along) > size(rect, along) + gap + near) {
    // The new one is somewhere else.
    return kid;
  }
  const [first, last] = freeAround(all, slot);
  if (first > near && last > near) {
    return kid;
  }
  const isAtEnd = first > near;
  const stand = { ...standsStill(kid, slot, slack), along: isAtEnd ? "end" : "fill" } as const;
  draft.settle(kid.path, kid.box, again(kid, along, stand, false));
  return { ...kid, side: isAtEnd ? "end" : "start" };
}

// --- those in a row that nobody drew

/** Such a row is as big as what is in it. When it needs no size any more, those in it don't either. */
export function loosen(
  draft: Draft,
  aim: Aim,
  { cell, rect }: Kid,
  path: string,
  says: Says,
): void {
  for (const way of cell.isBare ? ([0, 1] as const) : []) {
    if (says.not?.includes(SIZES[way])) {
      letGo(draft, aim, { at: cell.at, path }, way, size(rect, way));
    }
  }
}
/** Such a row gives room to a new box. Then those in it can be as big as what is left. */
export function fitIn(draft: Draft, aim: Aim, { along, gap, kids }: Home): void {
  const row = kids.find(({ box, cell }) => box.rest && cell.isBare);
  if (row) {
    const isBehind = start(aim.rect, along) > start(row.rect, along);
    const room = isBehind
      ? start(aim.rect, along) - start(row.rect, along)
      : end(row.rect, along) - end(aim.rect, along);
    letGo(draft, aim, { at: row.cell.at, path: row.path }, along, room - gap);
  }
}
/**
 * Whoever is as big as the row they stand in fills it from now on, and needs no size and no place for that.
 * It can be all that kept one of them from taking the rest the other way.
 */
function letGo(
  draft: Draft,
  { laid, slack }: Aim,
  row: { readonly at: number; readonly path: string },
  way: Way,
  room: number,
): void {
  const home = homeAt(laid, row.at);
  const { along, kids, inner } = home;
  const fills = ({ box, rect, cell }: Kid): boolean =>
    (!isSmallCell(cell, along) || isPicture(cell.box.kind)) &&
    box[SIZES[way]] !== undefined &&
    size(rect, way) > room - slack * 3;
  const [from, to] = [start(inner, way), end(inner, way)];
  const line = kids.map((kid) =>
    fills(kid) ? { ...kid, rect: stretch(kid.rect, way, from, to) } : kid,
  );
  const takers = along === way ? [] : shareOf(slotIn(home), line, slack).takers;
  for (const kid of along === way ? [] : kids) {
    const [isTaker, isFull] = [takers.some(({ path }) => path === kid.path), fills(kid)];
    if (isFull || isTaker) {
      const across = isFull ? "fill" : saidIn(kid.cell, way);
      const stand = { along: inLine(kid.cell, along), across, isFull };
      const says = again(kid, along, stand, isTaker || kid.box.rest === true);
      draft.settle(`${row.path}.${kid.box.name}`, kid.box, says);
    }
  }
}
