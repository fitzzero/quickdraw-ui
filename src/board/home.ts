// Which boxes something can go into: those around what a hand draws, and the one under what it carries.
import { entryAt, isIn } from "#bones/address";
import { isUndrawn } from "#bones/names";
import type { Way } from "#bones/place";
import { type Facts, isPart, type Kind } from "#bones/tree";
import {
  cellAt,
  insideOf,
  isShort,
  type Kid,
  kidsOf,
  type Laid,
  pathOf,
  rectOf,
  saidOfColumn,
  stateAt,
} from "#board/lay";
import type { Carry } from "#board/reading";
import {
  area,
  center,
  end,
  holds,
  isDeepIn,
  meet,
  other,
  type Point,
  type Rect,
  share,
  size,
  start,
} from "#board/rect";
import type { Slot } from "#board/size";
import { type Cell, scrollWay } from "#engine/page";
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
  /** It scrolls, or it's as long as what is in it. So nothing can take the rest of its room. In a table, only a column can. */
  readonly isEndless: boolean;
  /** So much longer than its screen a page is, because of what is in it. */
  readonly over: number;
}
/** `way` is how the boxes in it are going to follow each other. */
export function homeAt(laid: Laid, at: number, way = cellAt(laid.page, at).along): Home {
  const cell = cellAt(laid.page, at);
  const { x, y, wide, high } = rectOf(laid.part, at);
  const { padX, padY, gap } = lookFor(laid, cell, way);
  // All rows of a table begin and end where the one with the most room around it does.
  const { before = padX, after = padX } = cell.lined ?? {};
  return {
    ...{ cell, path: pathOf(laid.page, at), rect: { x, y, wide, high } },
    inner: {
      ...{ x: x + before, wide: Math.max(0, wide - before - after) },
      ...{ y: y + padY, high: Math.max(0, high - padY * 2) },
    },
    ...{
      kids: kidsOf(laid, at),
      along: cell.along,
      gap,
      canGrow: grows(laid, cell, other(cell.along)),
    },
    isEndless: cell.lined !== undefined || hasNoEnd(laid, cell, cell.along),
    over: cell.up < 0 && cell.along === 1 ? high - (laid.least.high || high) : 0,
  };
}
/** Whether its room has no end in this direction. Then nobody in it can take the rest of that. */
export const hasNoEnd = (laid: Laid, cell: Cell, way: Way): boolean =>
  (cell.box.scrolls !== undefined && scrollWay(cell) === way) || grows(laid, cell, way);
/**
 * Whether it's only as big in this direction as what is in it. In a row, a box is as high as the row. So that
 * depends on the row, and on whether somebody else in there holds it that high.
 */
function grows(laid: Laid, cell: Cell, way: Way): boolean {
  const { at, up, size: own, sits, box } = cell;
  if (up < 0) {
    // A page has a size. Only a part that others use, or one of a back end, can go without one.
    return way === 0 ? isPart(box.kind) && own[0] < 0 : isShort(laid);
  }
  if (own[way] >= 0) {
    return false;
  }
  const around = cellAt(laid.page, up);
  if (around.lined && way === 0) {
    // One without a word gets as wide as the widest thing in it.
    return sits[0] !== "fill" || saidOfColumn(laid.page, laid.part, cell) === undefined;
  }
  if (around.along === way) {
    return box.rest !== true;
  }
  return sits[way] !== "fill" || (grows(laid, around, way) && !isHeld(laid, up, way, [at]));
}
/** Whether one of the others in there is as big by itself in this direction as these are now. */
export function isHeld(
  { page, part }: Laid,
  up: number,
  way: Way,
  but: readonly number[],
): boolean {
  const most = Math.max(...but.map((at) => size(rectOf(part, at), way)));
  return insideOf(page, up).some(
    ({ at, size: own }) => part.isThere[at] === true && !but.includes(at) && own[way] > most - 1,
  );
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
/** The boxes of a wrapping row grouped into visual lines, from top to bottom. */
export interface VisualLine {
  readonly kids: readonly Kid[];
  readonly top: number;
  readonly bottom: number;
}
export function linesOfKids(kids: readonly Kid[]): readonly VisualLine[] {
  const lines: { kids: Kid[]; top: number; bottom: number }[] = [];
  let prevRight = Number.NEGATIVE_INFINITY;
  for (const kid of kids) {
    const [left, right] = [start(kid.rect, 0), end(kid.rect, 0)];
    const [top, bottom] = [start(kid.rect, 1), end(kid.rect, 1)];
    const current = lines.at(-1);
    if (!current || left < prevRight - 1 || top >= current.bottom - 1) {
      lines.push({ kids: [kid], top, bottom });
    } else {
      current.kids.push(kid);
      current.top = Math.min(current.top, top);
      current.bottom = Math.max(current.bottom, bottom);
    }
    prevRight = right;
  }
  return lines;
}
/** The room between two boxes on a single visual line of a wrapping row. */
export function lineSlotIn(
  home: Home,
  line: VisualLine | undefined,
  before?: Kid,
  after?: Kid,
  but: readonly Kid[] = [],
): Slot {
  const { inner, along, gap, isEndless, over, kids } = home;
  const last = line ? undefined : linesOfKids(kids).at(-1);
  const top = line ? line.top : last ? last.bottom + gap : inner.y;
  const high = line
    ? Math.max(0, line.bottom - line.top)
    : last
      ? Math.max(last.bottom - last.top, end(inner, 1) - top)
      : inner.high;
  const isTaken = line
    ? line.kids.some((kid) => kid.cell.box.rest === true && !but.includes(kid))
    : false;
  return {
    inner: { ...inner, y: top, high },
    along,
    gap,
    before,
    after,
    isTaken,
    isEndless,
    isLined: false,
    over,
    canGrow: true,
  };
}
/** The room between two boxes in there. `but` are those that are about to leave. */
export function slotIn(
  { cell, inner, along, gap, isEndless, over, kids, canGrow }: Home,
  before?: Kid,
  after?: Kid,
  but: readonly Kid[] = [],
): Slot {
  const isLined = cell.lined !== undefined;
  const isTaken = isLined || kids.some((kid) => kid.cell.box.rest === true && !but.includes(kid));
  return { inner, along, gap, before, after, isTaken, isEndless, isLined, over, canGrow };
}

/**
 * In a box that shows a state, whatever a hand does is meant for that state. `from` is where a box was before. One that
 * only gets another place in there keeps its own.
 */
export function stateIn(
  { tree, part }: Laid,
  { cell, path }: Pick<Home, "cell" | "path">,
  from = "",
): Facts {
  const was = entryAt(tree, from);
  const onlyIn = was?.parent?.path === path ? was.box.onlyIn : stateAt(part, cell.at);
  return onlyIn === undefined ? {} : { onlyIn };
}

const NEVER = new Set<Kind | undefined>([
  ...(["title", "text", "picture", "field", "choice", "toggle", "tick", "slider"] as const),
  "model",
]);
/** Whether others can stand in a box: in whatever says nothing itself. A card can be a button and hold some. */
export function canHold({
  box: { kind, words, same },
  holds: isFull,
}: Pick<Cell, "box" | "holds">): boolean {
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
/** So much of a side counts as all of it. And so much of the page makes a bar or a sidebar. */
const [WHOLE, LONG] = [0.8, 0.6];
/**
 * Whether somebody drew a bar or a sidebar right on the edge of this box, along a whole side of it. One can
 * see that edge. So whoever does that doesn't mean a place in the box, but one beside it.
 */
export function isOnEdge({ page, part }: Laid, at: number, drawn: Rect): boolean {
  const cell = cellAt(page, at);
  if (!cell.holds || cell.isBare) {
    return false;
  }
  const [rect, all, pad] = [rectOf(part, at), rectOf(part, 0), halfPadding(cell)];
  const isAlong = (way: Way): boolean => {
    const both = meet(drawn, rect, other(way));
    const [before, after] = [
      start(drawn, way) - start(rect, way),
      end(rect, way) - end(drawn, way),
    ];
    return (
      both > size(rect, other(way)) * WHOLE &&
      both > size(all, other(way)) * LONG &&
      meet(drawn, rect, way) > 0 &&
      // Only at one of the two ends. Whoever draws over the whole box means something else.
      before < pad[way] !== after < pad[way]
    );
  };
  return isAlong(0) || isAlong(1);
}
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
  return isSmaller(drawn, cellAt(page, at), rect) && (isBegun || share(drawn, rect) >= 0.72);
}
/** Something as big as an empty box doesn't go into it. */
const isSmaller = (one: Rect, { holds: isFull }: Cell, rect: Rect): boolean =>
  isFull || area(one) < area(rect) * 0.92;

// --- under what a hand carries

/** The hand is on the edge of a box. So what it holds goes before that box or after it, and not in there. */
export interface Edge {
  readonly at: number;
  readonly isAfter: boolean;
}
/** A hand is a bit off. So what goes into an empty box may be so much longer or higher than that. */
const ABOUT = 1.15;
/**
 * Whether something fits into a box, across it and down. One with others in it makes room, and so does one that
 * is as large as what is in it. And across that box, a carried one without a size gets as large as there is room.
 */
function fits(laid: Laid, home: Cell, { box, rect }: Carry): boolean {
  const [own, room] = [entryAt(laid.tree, box)?.box, rectOf(laid.part, home.at)];
  const isWide = (way: Way): boolean => {
    const isLoose = way !== home.along && (way === 0 ? own?.wide : own?.high) === undefined;
    return isLoose || size(rect, way) < size(room, way) * ABOUT || grows(laid, home, way);
  };
  return home.holds || (isWide(0) && isWide(1));
}
/** The box under a hand. The carried one, and all that is in it, don't count. */
export function homeUnder(laid: Laid, carry: Carry): { readonly home: Home; readonly edge?: Edge } {
  const { page, part } = laid;
  const { box: carried, at: hand, rect } = carry;
  const under = page.cells.filter(
    ({ at }) =>
      isOpen(laid, at) && !isIn(pathOf(page, at), carried) && holds(reachOf(laid, at), hand),
  );
  const inmost = under
    .filter((cell) => isSmaller(rect, cell, rectOf(part, cell.at)) && fits(laid, cell, carry))
    .at(-1);
  let edge = besideAlike(laid, under.at(-1)?.at ?? 0, carry);
  let at = edge ? cellAt(page, edge.at).up : (inmost?.at ?? 0);
  for (let next = edgeUnder(laid, at, carry); next; next = edgeUnder(laid, at, carry)) {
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
  const parent = cellAt(page, up);
  const { along, look } = parent;
  const padY = parent.wraps ? Math.min(look.padY, look.gap / 2) : look.padY;
  return along === 0
    ? { x, wide, y: y - padY, high: high + padY * 2 }
    : { y, high, x: x - look.padX, wide: wide + look.padX * 2 };
}
function edgeUnder(laid: Laid, at: number, carry: Carry): Edge | undefined {
  const { page, part } = laid;
  const { at: hand, slack } = carry;
  const { up, holds: isFull, look, isBare } = cellAt(page, at);
  if (up < 0) {
    return undefined;
  }
  const { along } = cellAt(page, up);
  const rect = rectOf(part, at);
  const [first, last] = [start(rect, along), end(rect, along)];
  const [before, after] = [hand[along] - first, last - hand[along]];
  const isAfter = after < before;
  if (isBare && isAtEnd(laid, rect, along, isAfter, carry)) {
    return { at, isAfter };
  }
  // With something in the box, the first gap in there begins soon behind its edge.
  const thick = isFull
    ? (along === 0 ? look.padX : look.padY) / 3
    : Math.min(slack * 1.6, (last - first) / 4);
  return Math.min(before, after) < thick ? { at, isAfter } : undefined;
}
/**
 * Over a box that is about as large as the carried one, its outer quarters count as beside it. That's how the
 * cards of a list get another order, whatever is in them. The hand comes first. Whoever holds a card somewhere
 * in its middle goes by the picture of the card. So that counts, too, for the box that it covers most.
 */
function besideAlike(laid: Laid, inmost: number, carry: Carry): Edge | undefined {
  const { page, part } = laid;
  const { at: hand, rect } = carry;
  for (let at = inmost; at > 0; at = cellAt(page, at).up) {
    const edge = isAlike(laid, at, rect) && quarterOf(laid, at, hand);
    if (edge) {
      return edge;
    }
  }
  const from = pathOf(page, inmost);
  const covered = page.cells
    .filter(({ at, up }) => {
      // Not in another part of the page than the hand.
      const isHere = isIn(pathOf(page, at), from) || (up >= 0 && isIn(from, pathOf(page, up)));
      return (
        isOpen(laid, at) && isAlike(laid, at, rect) && isHere && !isIn(pathOf(page, at), carry.box)
      );
    })
    .map(({ at }) => ({ at, much: share(rect, rectOf(part, at)) }))
    .sort((one, two) => two.much - one.much);
  const [most] = covered;
  return most && most.much > 0.25
    ? quarterOf(laid, most.at, [center(rect, 0), center(rect, 1)])
    : undefined;
}
/** Somebody drew it, and no side of one is more than twice as long as that of the other. */
function isAlike({ page, part }: Laid, at: number, rect: Rect): boolean {
  const { up, isBare } = cellAt(page, at);
  const own = rectOf(part, at);
  return (
    up >= 0 &&
    !isBare &&
    ([0, 1] as const).every((way) => {
      const times = size(rect, way) / size(own, way);
      return times > 0.5 && times < 2;
    })
  );
}
/** Whether a point is in one of the outer quarters of a box, or beyond it, in the way in which it follows others. */
function quarterOf({ page, part }: Laid, at: number, point: Point): Edge | undefined {
  const { along } = cellAt(page, cellAt(page, at).up);
  const own = rectOf(part, at);
  const [before, after] = [point[along] - start(own, along), end(own, along) - point[along]];
  return Math.min(before, after) < size(own, along) / 4
    ? { at, isAfter: after < before }
    : undefined;
}
/**
 * A row or a column that nobody drew has no edge that one could see. So what is about as high as such a
 * column goes beside it once it reaches one of its ends. Anything else does so only at the far end, because
 * lines begin at the other one. And whatever somebody pulls straight down in a column stays in there.
 */
function isAtEnd(laid: Laid, own: Rect, way: Way, isAfter: boolean, carry: Carry): boolean {
  const { at: hand, rect, slack } = carry;
  const [first, last] = [start(rect, way) - start(own, way), end(own, way) - end(rect, way)];
  const isAsHigh = size(rect, other(way)) > size(own, other(way)) * ALIKE;
  const isShorter = size(rect, way) < size(own, way) * ALIKE;
  const isFar = isAfter && way === 0 && end(own, way) - hand[way] < size(own, way) / 5;
  return (
    goesTo(laid, carry, way, isAfter) &&
    (isFar || (isAsHigh && isShorter && (isAfter ? last : first) < slack * 3))
  );
}
/** Whether a box has moved toward this end. Whoever pulls one straight down past others doesn't mean their ends. */
export function goesTo(
  { page, part }: Laid,
  { box, rect, slack }: Carry,
  way: Way,
  isAfter: boolean,
): boolean {
  // From another page, it can have come from anywhere.
  const from = page.cells.find(({ at }) => pathOf(page, at) === box);
  const moved = from ? start(rect, way) - start(rectOf(part, from.at), way) : Infinity;
  return !from || (isAfter ? moved : -moved) > slack;
}
/** From so much of a size on, two boxes are about as large. */
const ALIKE = 0.75;
