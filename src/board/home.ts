// Which boxes something can go into: those around what a hand draws, and the one under what it carries.
import { entryAt, isIn } from "#bones/address";
import { isUndrawn } from "#bones/names";
import type { Way } from "#bones/place";
import type { Facts, Kind } from "#bones/tree";
import { cellAt, type Kid, kidsOf, type Laid, pathOf, rectOf, stateOf } from "#board/lay";
import {
  area,
  end,
  holds,
  isDeepIn,
  other,
  type Point,
  type Rect,
  share,
  start,
} from "#board/rect";
import type { Slot } from "#board/size";
import type { Cell } from "#engine/page";
import { type Full, lookOf } from "#skin/skin";

/** A box that others can go into. */
export interface Home {
  readonly cell: Cell;
  readonly path: string;
  readonly rect: Rect;
  /** Inside of its padding. */
  readonly inner: Rect;
  readonly kids: readonly Kid[];
  /** How the boxes in it follow each other, and how far they stand apart. */
  readonly along: Way;
  readonly gap: number;
  /** Across that way, it's only as big as what is in it. */
  readonly canGrow: boolean;
}
/** `way` is how the boxes in it are going to follow each other. */
export function homeAt(laid: Laid, at: number, way = cellAt(laid.page, at).along): Home {
  const cell = cellAt(laid.page, at);
  const { x, y, wide, high } = rectOf(laid.part, at);
  const { padX, padY, gap } = lookFor(laid, cell, way);
  return {
    ...{ cell, path: pathOf(laid.page, at), rect: { x, y, wide, high } },
    inner: {
      ...{ x: x + padX, wide: Math.max(0, wide - padX * 2) },
      ...{ y: y + padY, high: Math.max(0, high - padY * 2) },
    },
    ...{ kids: kidsOf(laid, at), along: cell.along, gap, canGrow: growsAcross(laid, cell) },
  };
}
function growsAcross({ page }: Laid, { up, along, size, box }: Cell): boolean {
  const way = other(along);
  return up >= 0 && cellAt(page, up).along === way && size[way] < 0 && box.rest !== true;
}
/** An empty box looks different from one with something in it, and this is about the second one. */
function lookFor(
  { means: { skin } }: Laid,
  { box, holds: isFull, along, look }: Cell,
  way: Way,
): Full {
  if (isFull && way === along) {
    return look;
  }
  const { row: _row, ...others } = box;
  const next = way === 0 ? { ...others, row: true as const } : others;
  const around = { addresses: [], depth: 1, isInLow: false, isInOver: false };
  return lookOf(skin, { box: next, holds: true, isBare: isUndrawn(box), ...around });
}
/** The room between two boxes in there. `but` are those that are about to leave. */
export function slotIn(
  { inner, along, gap, cell, kids, canGrow }: Home,
  before?: Kid,
  after?: Kid,
  but: readonly Kid[] = [],
): Slot {
  const isTaken = kids.some((kid) => kid.cell.box.rest === true && !but.includes(kid));
  const isEndless = cell.box.scrolls === true;
  return { inner, along, gap, before, after, isTaken, isEndless, canGrow };
}

/** In a box that shows a state, whatever a hand does is meant for that state. */
export function stateIn({ page }: Laid, { cell }: Pick<Home, "cell">): Facts {
  const onlyIn = stateOf(page, cell.at);
  return onlyIn === undefined ? {} : { onlyIn };
}

const NEVER = new Set<Kind | undefined>(["title", "text", "picture", "field", "toggle", "model"]);
/** Whether others can stand in a box: in whatever says nothing itself. A card can be a button and hold some. */
export function canHold({ box: { kind, words, same }, holds: isFull }: Cell): boolean {
  const isPressed = kind === "button" || kind === "link";
  return same === undefined && words === undefined && !NEVER.has(kind) && (!isPressed || isFull);
}
/** Whether something can go into the box with this number, as the page is shown now. */
export const isOpen = ({ tree, page, part }: Laid, at: number): boolean =>
  part.isThere[at] === true &&
  canHold(cellAt(page, at)) &&
  // What stands in a part used again has no address of its own, so nobody can put anything in there.
  entryAt(tree, pathOf(page, at)) !== undefined;

// --- around what a hand draws

/** Nobody could mean more of them than this. */
const MOST = 3;
/**
 * The boxes that a drawn one could go into, the innermost first. Those further out only count when it
 * was drawn near an edge of the innermost one.
 */
export function homesFor(laid: Laid, drawn: Rect, from: Point, slack: number): readonly Home[] {
  const homes = laid.page.cells
    .filter(({ at }) => isOpen(laid, at) && (at === 0 || isMeant(laid, at, drawn, from, slack)))
    .map(({ at }) => homeAt(laid, at))
    .reverse();
  const [inmost] = homes;
  const isDeep = inmost && isDeepIn(drawn, inmost.rect, halfPadding(inmost.cell));
  return homes.slice(0, isDeep ? 1 : MOST);
}
const halfPadding = ({ look }: Cell): Point => [look.padX / 2, look.padY / 2];
/** It holds most of what was drawn, or the hand began in it. */
function isMeant(
  { page, part }: Laid,
  at: number,
  drawn: Rect,
  from: Point,
  slack: number,
): boolean {
  const rect = rectOf(part, at);
  // Over its lower end it may go. Then the box grows.
  const isBegun =
    holds(rect, from, slack) &&
    start(drawn, 0) > start(rect, 0) - slack &&
    end(drawn, 0) < end(rect, 0) + slack * 2;
  // Something as big as an empty box doesn't go into it.
  const isSmaller = cellAt(page, at).holds || area(drawn) < area(rect) * 0.92;
  return isSmaller && (isBegun || share(drawn, rect) >= 0.72);
}

// --- under what a hand carries

/** The hand is on the edge of a box. So what it holds goes before that box or after it, and not in there. */
export interface Edge {
  readonly at: number;
  readonly isAfter: boolean;
}
/** The box under a hand. The carried one, and all that is in it, don't count. */
export function homeUnder(
  laid: Laid,
  hand: Point,
  slack: number,
  carried: string,
): { readonly home: Home; readonly edge?: Edge } {
  const { page } = laid;
  const isUnder = (at: number): boolean =>
    isOpen(laid, at) && !isIn(pathOf(page, at), carried) && holds(reachOf(laid, at), hand);
  let at = page.cells.filter((cell) => isUnder(cell.at)).at(-1)?.at ?? 0;
  let edge: Edge | undefined;
  for (let next = edgeUnder(laid, at, hand, slack); next; next = edgeUnder(laid, at, hand, slack)) {
    edge = next;
    at = cellAt(page, at).up;
  }
  const home = homeAt(laid, at);
  const kids = home.kids.filter(({ path }) => path !== carried);
  return { home: { ...home, kids }, ...(edge && { edge }) };
}
/** Beside a box, up to the edge of the one around it, there is no gap to go to. So that belongs to the box. */
function reachOf({ page, part }: Laid, at: number): Rect {
  const { x, y, wide, high } = rectOf(part, at);
  const { up } = cellAt(page, at);
  if (up < 0) {
    return { x, y, wide, high };
  }
  const { along, look } = cellAt(page, up);
  return along === 0
    ? { x, wide, y: y - look.padY, high: high + look.padY * 2 }
    : { y, high, x: x - look.padX, wide: wide + look.padX * 2 };
}
function edgeUnder({ page, part }: Laid, at: number, hand: Point, slack: number): Edge | undefined {
  const { up, holds: isFull, look } = cellAt(page, at);
  if (up < 0) {
    return undefined;
  }
  const { along } = cellAt(page, up);
  const rect = rectOf(part, at);
  const [first, last] = [start(rect, along), end(rect, along)];
  const [before, after] = [hand[along] - first, last - hand[along]];
  // With something in the box, the first gap in there begins soon behind its edge.
  const thick = isFull
    ? (along === 0 ? look.padX : look.padY) / 3
    : Math.min(slack * 1.6, (last - first) / 4);
  return Math.min(before, after) < thick ? { at, isAfter: after < before } : undefined;
}
