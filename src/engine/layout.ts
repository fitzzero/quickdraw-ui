// How big every box is, and where it sits. One rule: across, a box fills the box around it. Along,
// it's as big as what is inside of it. In a row, what one presses stands in the middle
// instead (`isSmall` in place.ts, for both layouts). A size, `rest` or a place says otherwise. The twin's CSS
// says the same, and a test holds the two together. This file knows no browser. How big words are,
// it asks. Where a menu stands that belongs to a button, beside.ts says.
import { isPicture, type Sits, type Way } from "#bones/place";
import {
  type Home,
  homesOf,
  leastBeside,
  placeBeside,
  roomIn,
  type Seen,
  seenAt,
  setAway,
  shift,
  type Spans,
} from "#engine/beside";
import type { Part } from "#engine/given";
import {
  type Cell,
  type Cells,
  isBlock,
  isHanging,
  isHollow,
  isLifted,
  isScroller,
  leastOf,
} from "#engine/page";
import type { Rect } from "#engine/shape";

/** What layout can't know by itself. On the web the twin answers, on iOS CoreText. */
export interface Ruler {
  /** How wide the words of a box are in one piece. */
  readonly wide: (part: Part, at: number) => number;
  /** How many lines they take in this width. */
  readonly lines: (part: Part, at: number, wide: number) => number;
  /** How many lines stand in a field that grows. Without it, nobody has written anything yet. */
  readonly typed?: (part: Part, at: number) => number;
  /** The rows of a list. Of a long one only how many it has, because each of them has its place already. */
  readonly rows: (part: Part, at: number) => readonly Part[] | number;
  /** How wide a scroll bar is. It takes no room on phones and Macs, and some on Windows and Linux. */
  readonly bar: () => number;
  /** How far a box is scrolled. Without it, nothing is. */
  readonly scrolled?: (part: Part, at: number) => number;
  /**
   * Whether something is to be seen, also when nobody sees the box that it stands at. Somebody types in it, for instance: a
   * phone makes the page smaller for its keyboard, and without the field, that would go again.
   */
  readonly stays?: (part: Part, at: number) => boolean;
  /**
   * What was found out about rows before. With this, only those are laid out again in which something has changed. It
   * belongs to the ruler, because other letters make all of them other ones.
   */
  readonly known?: WeakMap<Part, Known>;
}
/** A row as it was laid out last. */
export interface Known {
  readonly list: Cells;
  readonly changes: number;
  /** How wide it is by itself, if anybody had to know. */
  readonly natural: number | undefined;
  readonly wide: number;
  /** How high it is by itself in that width, and how high it got. */
  readonly needed: number;
  readonly high: number;
  readonly isSet: boolean;
}
/** The room for a page. */
export interface Room {
  readonly wide: number;
  readonly high: number;
  /** How high the window is above a phone's keyboard. What lies over the screen ends there. */
  readonly seen?: number | undefined;
  /** The page grows when there is more in it, as on a board: nobody can draw below a fold. */
  readonly isLeast?: boolean;
  /** It also grows wider for what is in it, as a part of a back end without a width does. */
  readonly canWiden?: boolean;
}

/** Puts the size and the place of every box into the part, and into the parts of its rows. */
export function layOut(
  part: Part,
  ruler: Ruler,
  { wide, high, seen, isLeast = false, canWiden = false }: Room,
): void {
  const layout = new Layout(ruler, isLeast, seen);
  const page = layout.read(part, cellAt(part.list, 0));
  layout.widen(page, canWiden ? Math.ceil(Math.max(wide, layout.natural(page))) : wide);
  const needed = layout.need(page);
  const isGrown = isLeast && needed > high;
  layout.place(page, 0, 0, isGrown ? needed : high, !isGrown);
}
/**
 * The same for one row of a long list, which is the box `at` of a part. The page doesn't need that. So it's
 * enough to do it for the rows that somebody sees.
 */
export function layOutRow(row: Part, ruler: Ruler, { list, w }: Part, at: number): void {
  const [layout, wide] = [new Layout(ruler), w[at] ?? 0];
  const node = layout.rowOf(row, cellAt(list, at));
  layout.widen(node, layout.widthAcross(node, wide));
  row.left = shift(node.cell.sits[0], wide - node.wide);
  layout.place(node, 0, 0, layout.need(node), true);
}
/**
 * The same only for what stands at another box, such as an open menu. When its button is scrolled, it goes along, and
 * nothing else on the page is somewhere else.
 */
export function layOutStanding(part: Part, ruler: Ruler): void {
  new Layout(ruler).placeStanding(part);
}

/** A box that is there right now, with those in it. Rows are boxes like any other. */
interface Node {
  readonly part: Part;
  readonly cell: Cell;
  /** The one it stands in, which for a row is its list. */
  readonly around: Cell | undefined;
  kids: readonly Node[];
  /** A row in which nothing has changed since the last time. Nobody has read the boxes in it yet. */
  last: Known | undefined;
  /** How high all rows of a long list are together. They aren't among the kids. */
  readonly total: number | undefined;
  /**
   * Where it goes along the way of the one around it. A box in the middle or at the end takes
   * everything behind it along, also while it isn't there. So nothing jumps when it comes.
   */
  readonly side: Sits;
  natural: number | undefined;
  wide: number;
  needed: number;
  high: number;
}
/** What nobody knows about a box before it's laid out. */
const NEW = { last: undefined, natural: undefined, wide: 0, needed: 0, high: 0 } as const;

const cellAt = ({ cells }: Cells, at: number): Cell => cells[at] as Cell;
const within = (least: number, size: number, most: number): number =>
  Math.min(most, Math.max(least, size));
const sum = (list: readonly number[]): number => list.reduce((all, one) => all + one, 0);
const most = (list: readonly number[]): number => list.reduce((all, one) => Math.max(all, one), 0);
/** Browsers count in 64ths of a pixel, and so does this. Then sums are the same to the last digit. */
const fine = (size: number): number => Math.floor(size * 64 + 0.001) / 64;

const padsOf = ({ look }: Cell, way: Way): number =>
  way === 0 ? look.padX * 2 + look.lead : look.padY * 2;
/** No box gets smaller than its padding, unless that stands one step further in. */
const slimmest = (cell: Cell, way: Way): number => (isHollow(cell) ? 0 : padsOf(cell, way));
/** The size that the drawing gives it, but no less than its padding. */
const givenSize = (cell: Cell, way: Way): number => Math.max(cell.size[way], slimmest(cell, way));
const gapsOf = ({ cell, kids }: Node): number => cell.look.gap * Math.max(0, kids.length - 1);
const isRest = ({ cell: { box } }: Node): boolean => box.rest === true;
const takesRest = ({ cell, around }: Node, way: Way): boolean =>
  cell.box.rest === true && !isLifted(cell) && around?.along === way;
/**
 * Whether it shows words of its own. Those of a field say nothing about its size: somebody types them. And a picture's are
 * only heard.
 */
const says = ({ part, cell: { at, box, holds, rows } }: Node): boolean =>
  !rows && !holds && box.kind !== "field" && !isPicture(box.kind) && part.words[at] !== "";

/** Whether its height comes from outside, whatever is inside of it. A list never has one of its own. */
const isHeld = ({ cell }: Node): boolean => (cell.isShared && !cell.rows) || cell.size[1] >= 0;

export const further = (one: Sits, other: Sits): Sits =>
  [one, other].includes("end") ? "end" : [one, other].includes("middle") ? "middle" : "start";

class Layout {
  private readonly ruler: Ruler;
  private readonly bar: number;
  private readonly isLeast: boolean;
  private readonly seenHeight: number | undefined;
  constructor(ruler: Ruler, isLeast = false, seen?: number) {
    this.ruler = ruler;
    this.bar = ruler.bar();
    this.isLeast = isLeast;
    this.seenHeight = seen;
  }

  /** What is there right now. */
  read(part: Part, cell: Cell, around?: Cell, side: Sits = "start"): Node {
    const rows = cell.rows && this.ruler.rows(part, cell.at);
    const isLong = typeof rows === "number";
    const total = isLong ? rows * (cell.pitch ?? 0) - cell.look.gap : undefined;
    const kids = isLong
      ? []
      : (rows?.map((row) => this.rowOf(row, cell)) ?? this.kidsOf(part, cell));
    return { ...NEW, part, cell, around, kids, total, side };
  }
  rowOf(row: Part, list: Cell): Node {
    const cell = cellAt(row.list, 0);
    const last = this.ruler.known?.get(row);
    return last?.list === row.list && last.changes === row.changes
      ? { ...NEW, part: row, cell, around: list, kids: [], total: undefined, side: "start", last }
      : this.read(row, cell, list);
  }
  /** It's another one than last time after all. So everything in it counts again. */
  private open(node: Node): void {
    if (node.last) {
      node.last = undefined;
      node.kids = this.kidsOf(node.part, node.cell);
    }
  }
  /**
   * What stands in a list in a row can change without the row, and a menu in there goes along with its button. So nobody
   * keeps anything about such a row.
   */
  private keep({ part, around, natural, wide, needed, high }: Node, isSet: boolean): void {
    const { list, changes } = part;
    if (around?.rows && !list.hasStanding && !list.cells.some(({ rows }) => rows)) {
      this.ruler.known?.set(part, { list, changes, natural, wide, needed, high, isSet });
    }
  }
  private kidsOf(part: Part, cell: Cell): readonly Node[] {
    const kids: Node[] = [];
    let side: Sits = "start";
    for (let at = cell.at + 1; at < cell.end; at = cellAt(part.list, at).end) {
      const kid = cellAt(part.list, at);
      if (isLifted(kid)) {
        continue;
      }
      side = further(side, kid.sits[cell.along]);
      if (part.isThere[at]) {
        kids.push(this.read(part, kid, cell, side));
      }
    }
    return kids;
  }

  // --- first all widths, from the outside in

  /** Its padding across, and the scroll bar, which takes room there too. */
  private sidesOf(cell: Cell): number {
    const hasBar = cell.box.scrolls !== undefined && cell.holds && cell.along === 1;
    return padsOf(cell, 0) + (hasBar ? this.bar : 0);
  }
  /** How wide a box is by itself. */
  natural(node: Node): number {
    const known = node.last?.natural;
    if (known === undefined) {
      this.open(node);
    }
    return (node.natural = known ?? this.naturalOf(node));
  }
  private naturalOf(node: Node): number {
    const { part, cell, kids } = node;
    const isOpen = takesRest(node, 0);
    if (!isOpen && cell.size[0] >= 0) {
      return givenSize(cell, 0);
    }
    const least = isOpen || cell.rows ? 0 : cell.look.wide;
    if (!cell.holds && !cell.rows) {
      const words = says(node) ? this.ruler.wide(part, cell.at) : 0;
      return Math.max(least, words + padsOf(cell, 0));
    }
    const sizes = kids.map((kid) => this.natural(kid));
    const inside = cell.along === 0 ? sum(sizes) + gapsOf(node) : most(sizes);
    return Math.max(cell.least ?? 0, this.sidesOf(cell) + inside);
  }
  widthAcross(node: Node, room: number): number {
    const { cell } = node;
    const isOwn = cell.size[0] >= 0 || cell.sits[0] !== "fill";
    return across(cell, 0, room, isOwn ? this.natural(node) : 0);
  }
  widen(node: Node, wide: number): void {
    node.wide = wide;
    if (node.last?.wide === wide) {
      return;
    }
    this.open(node);
    const { cell, kids } = node;
    const room = Math.max(0, wide - this.sidesOf(cell));
    if (cell.along === 1) {
      for (const kid of kids) {
        this.widen(kid, this.widthAcross(kid, room));
      }
      return;
    }
    let left = room - gapsOf(node);
    for (const kid of kids.filter((one) => !isRest(one))) {
      this.widen(kid, this.natural(kid));
      left -= kid.wide;
    }
    const rests = kids.filter(isRest);
    const share = fine(Math.max(0, left) / Math.max(1, rests.length));
    for (const kid of rests) {
      this.widen(kid, Math.max(share, slimmest(kid.cell, 0)));
    }
  }

  // --- then how high each box is by itself, from the inside out

  need(node: Node): number {
    return (node.high = node.needed = node.last?.needed ?? this.neededBy(node));
  }
  private neededBy(node: Node): number {
    const { cell, kids, total } = node;
    const sizes = kids.map((kid) => this.need(kid));
    const inside = total ?? (cell.along === 1 ? sum(sizes) + gapsOf(node) : most(sizes));
    const needed = cell.look.padY * 2 + this.wordsHigh(node) + inside;
    const isOpen = cell.rows !== undefined || takesRest(node, 1) || (isLifted(cell) && cell.holds);
    return isOpen
      ? needed
      : cell.size[1] >= 0
        ? givenSize(cell, 1)
        : Math.max(leastOf(cell, 1), needed);
  }
  private wordsHigh(node: Node): number {
    const { part, cell, wide } = node;
    const { line } = cell.look.words;
    if (!cell.holds && cell.box.kind === "field") {
      const { upTo = 1 } = cell;
      return upTo > 1 ? within(1, this.ruler.typed?.(part, cell.at) ?? 1, upTo) * line : line;
    }
    return says(node) ? this.ruler.lines(part, cell.at, wide - padsOf(cell, 0)) * line : 0;
  }

  // --- last where each of them stands

  /** `isSet` says that the height comes from outside, and doesn't follow from what is inside. */
  place(node: Node, left: number, top: number, high: number, isSet: boolean): void {
    if (node.last) {
      if (node.last.high === high && node.last.isSet === isSet) {
        return;
      }
      this.open(node);
      this.widen(node, node.wide);
      this.need(node);
    }
    const { part, cell, wide } = node;
    node.high = high;
    stand(part, cell.at, { x: left, y: top, wide, high });
    if (cell.along === 0) {
      this.placeAcross(node, isSet);
    } else {
      this.placeDown(node, isSet);
    }
    if (cell.holds) {
      this.placeOver(node);
    }
    if (cell.at === 0) {
      // By now, everything else in this part has its place.
      this.placeStanding(part);
    }
    this.keep(node, isSet);
  }
  /** The boxes of a row. */
  private placeAcross(node: Node, isSet: boolean): void {
    const { cell, kids, wide, high } = node;
    const { padX, padY, gap } = cell.look;
    const isAcross = cell.box.scrolls !== undefined;
    const inner = !isScroller(cell) || isAcross ? 0 : most(kids.map((kid) => kid.high));
    const room = Math.max(inner, high - padY * 2);
    const rest = wide - this.sidesOf(cell) - sum(kids.map((kid) => kid.wide)) - gapsOf(node);
    const spare = kids.some(isRest) ? 0 : Math.max(0, rest);
    let left = padX + before(cell, rest);
    for (const kid of kids) {
      const { sits } = kid.cell;
      // What scrolls sideways is as high as its room, and so it holds back what is in it.
      const own = across(kid.cell, 1, room, kid.high, isSet || isAcross);
      const top = padY + shift(sits[1], room - own);
      this.put(
        node,
        kid,
        left + shift(kid.side, spare),
        top,
        own,
        isHeld(kid) || sits[1] === "fill",
      );
      left += kid.wide + gap;
    }
  }
  /** The boxes of a column. */
  private placeDown(node: Node, isSet: boolean): void {
    const { cell, kids, wide, high } = node;
    const { padX, padY, gap } = cell.look;
    const room = Math.max(0, wide - this.sidesOf(cell));
    // What scrolls has no end, so nobody knows how high all of it is. But whoever counts from its end has to know that.
    const isKnown = isHanging(cell) || (isSet && !isScroller(cell));
    const sizes = heightsOf(node, isKnown);
    const rest = high - padY * 2 - sum(sizes) - gapsOf(node);
    const spare = kids.some(isRest) ? 0 : Math.max(0, rest);
    const isSetInside = isKnown && !isBlock(cell);
    let top = padY + before(cell, rest);
    for (const [k, kid] of kids.entries()) {
      const size = sizes[k] ?? 0;
      const left = padX + shift(kid.cell.sits[0], room - kid.wide);
      this.put(node, kid, left, top + shift(kid.side, spare), size, isHeld(kid) || isSetInside);
      top += size + gap;
    }
  }
  /** `left` and `top` count from the box around it. A row counts its own boxes from itself, so it can move as a whole. */
  private put(
    { part, cell }: Node,
    kid: Node,
    left: number,
    top: number,
    high: number,
    isSet: boolean,
  ): void {
    if (cell.rows) {
      [kid.part.left, kid.part.top] = [left, top];
      this.place(kid, 0, 0, high, isSet);
    } else {
      this.place(kid, (part.x[cell.at] ?? 0) + left, (part.y[cell.at] ?? 0) + top, high, isSet);
    }
  }
  /** What lies over a box has all of it to fill. */
  private placeOver({ part, cell, wide, high }: Node): void {
    const room = this.roomAt(cell.at, high);
    for (let at = cell.at + 1; at < cell.end; at = cellAt(part.list, at).end) {
      const over = cellAt(part.list, at);
      if (!isLifted(over) || over.stands || !part.isThere[at]) {
        continue;
      }
      const node = this.read(part, over);
      this.widen(node, this.widthAcross(node, wide));
      const own = this.need(node);
      const isFull = over.size[1] < 0 && over.sits[1] === "fill";
      const least = Math.max(leastOf(over, 1), slimmest(over, 1));
      const size = this.overHigh(over, room, own, least, isFull);
      const left = (part.x[cell.at] ?? 0) + shift(over.sits[0], wide - node.wide);
      const top = (part.y[cell.at] ?? 0) + shift(over.sits[1], Math.max(0, room - size));
      this.place(node, left, top, size, !this.isLeast);
    }
  }
  private roomAt(at: number, high: number): number {
    return at === 0 && this.seenHeight !== undefined ? Math.min(high, this.seenHeight) : high;
  }
  private overHigh(over: Cell, room: number, own: number, least: number, isFull: boolean): number {
    if (this.isLeast) {
      const given = over.size[1] >= 0 ? givenSize(over, 1) : 0;
      return Math.max(least, given, isFull ? Math.max(room, own) : own);
    }
    const limit = over.holds && over.size[1] >= 0 ? Math.min(room, givenSize(over, 1)) : room;
    return Math.max(least, isFull ? limit : Math.min(limit, own));
  }
  /** What stands at another box, such as a menu at its button. It's wherever one sees that box right now. */
  placeStanding(part: Part): void {
    for (const at of part.list.standing) {
      if (part.isThere[at]) {
        this.placeOne(part, cellAt(part.list, at));
      }
    }
  }
  private placeOne(part: Part, cell: Cell): void {
    const { at, up, stands = [] } = cell;
    const seen = stands.flatMap((one) => this.seen(homesOf(part, at, one.at)));
    const isSeen = seen.length === stands.length && seen.every((one) => one.isSeen);
    setAway(part, at, !isSeen && !this.ruler.stays?.(part, at));
    const [below] = this.seen([[part, up]]);
    if (part.away.has(at) || !below) {
      return;
    }
    const boxes = seen.map(({ box }) => box);
    const [wide, high] = [part.w[up] ?? 0, this.roomAt(up, part.h[up] ?? 0)];
    const area: Spans = [
      below.box[0],
      [below.box[1][0], Math.min(below.box[1][1], below.box[1][0] + high)],
    ];
    const node = this.read(part, cell);
    this.widen(
      node,
      Math.max(leastBeside(cell, boxes, wide), this.widthAcross(node, roomIn(wide))),
    );
    const lowest = Math.max(leastOf(cell, 1), slimmest(cell, 1));
    const size = this.overHigh(cell, roomIn(high), this.need(node), lowest, false);
    const [left, top] = placeBeside(cell, boxes, [node.wide, size], area);
    const isFixed = !this.isLeast && !cell.holds && cell.size[1] >= 0;
    this.place(node, (part.x[up] ?? 0) + left, (part.y[up] ?? 0) + top, size, isFixed);
  }
  private seen(homes: readonly Home[]): readonly Seen[] {
    const { ruler } = this;
    return homes.length === 0 ? [] : [seenAt(homes, (part, at) => ruler.scrolled?.(part, at) ?? 0)];
  }
}

/** How far before a box begins what is in it. `rest` says how much room is left, and it's below zero when there's too much. */
const before = (cell: Cell, rest: number): number => (isHanging(cell) ? Math.min(0, rest) : 0);

/** Writes down where a box stands. Whoever drew the part has to know whether anything in it moved. */
function stand(part: Part, at: number, rect: Rect): void {
  const { x, y, w, h } = part;
  if (x[at] !== rect.x || y[at] !== rect.y || w[at] !== rect.wide || h[at] !== rect.high) {
    [x[at], y[at], w[at], h[at]] = [rect.x, rect.y, rect.wide, rect.high];
    part.moves++;
  }
}

/** How much of the room across it a box takes. Nothing is held back where that room follows from what is inside. */
function across(cell: Cell, way: Way, room: number, own: number, isSet = true): number {
  const limit = isSet ? room : own;
  if (cell.size[way] >= 0) {
    return Math.max(slimmest(cell, way), Math.min(limit, own));
  }
  const least = Math.max(cell.rows ? 0 : leastOf(cell, way), slimmest(cell, way));
  return Math.max(least, cell.sits[way] === "fill" ? room : Math.min(limit, own));
}
const takesShare = (kid: Node): boolean => isRest(kid) || kid.cell.shrinks;
const leastHigh = ({ cell }: Node): number =>
  Math.max(cell.box.rest ? 0 : leastOf(cell, 1), slimmest(cell, 1));

/**
 * How high the boxes of a column get. Those that take the rest get equal shares where the height
 * comes from outside. When there is too little room, what scrolls gives up equal shares as well.
 */
function heightsOf(node: Node, isEqual: boolean): readonly number[] {
  const { cell, kids, high } = node;
  if (!kids.some(takesShare)) {
    return kids.map((kid) => kid.high);
  }
  const leasts = kids.map((kid) => (takesShare(kid) ? leastHigh(kid) : kid.high));
  const goal = high - cell.look.padY * 2 - gapsOf(node);
  const rests = kids.filter(isRest);
  if (rests.length > 0 && !isEqual) {
    const taken = sum(kids.map((kid) => kid.high));
    const left = isScroller(cell) ? Math.max(0, goal - taken) : goal - taken;
    const share = fine(Math.max(0, left) / rests.length);
    if (left >= 0) {
      return kids.map((kid, k) =>
        isRest(kid) ? Math.max(leasts[k] ?? 0, kid.high + share) : kid.high,
      );
    }
  }
  const settled =
    isEqual && rests.length > 0 ? growEqual(kids, leasts, goal) : kids.map((k) => k.high);
  return !isScroller(cell) && sum(settled) > goal
    ? shrinkSome(kids, settled, leasts, goal)
    : settled;
}
function settleShares(
  sizes: number[],
  leasts: readonly number[],
  free: Set<number>,
  step: () => (k: number) => number,
): readonly number[] {
  while (free.size > 0) {
    const next = step();
    const frozen = [...free].filter((k) => next(k) < (leasts[k] ?? 0));
    if (frozen.length === 0) {
      for (const k of free) {
        sizes[k] = next(k);
      }
      break;
    }
    for (const k of frozen) {
      sizes[k] = leasts[k] ?? 0;
      free.delete(k);
    }
  }
  return sizes;
}
const growEqual = (
  kids: readonly Node[],
  leasts: readonly number[],
  goal: number,
): readonly number[] => {
  const sizes = kids.map((kid) => (isRest(kid) ? 0 : kid.high));
  const free = new Set(kids.flatMap((kid, k) => (isRest(kid) ? [k] : [])));
  return settleShares(sizes, leasts, free, () => {
    const share = fine(Math.max(0, goal - sum(sizes)) / free.size);
    return () => share;
  });
};
const innerPad = ({ cell }: Node): number => (isHollow(cell) ? 0 : cell.look.padY * 2);
const shrinkSome = (
  kids: readonly Node[],
  start: readonly number[],
  leasts: readonly number[],
  goal: number,
): readonly number[] => {
  const sizes = [...start];
  const bases = start.map((size, k) => Math.max(0, size - innerPad(kids[k] as Node)));
  const free = new Set(
    kids.flatMap((kid, k) => (takesShare(kid) && (sizes[k] ?? 0) > (leasts[k] ?? 0) ? [k] : [])),
  );
  return settleShares(sizes, leasts, free, () => {
    const deficit = Math.max(0, sum(sizes) - goal);
    const total = sum([...free].map((k) => bases[k] ?? 0));
    const weight = total > 0 ? total : free.size;
    return (k) => (start[k] ?? 0) - (deficit * (total > 0 ? (bases[k] ?? 0) : 1)) / weight;
  });
};
