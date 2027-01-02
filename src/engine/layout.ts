// How big every box is, and where it sits. One rule: across, a box fills the box around it. Along,
// it's as big as what is inside of it. In a row, what one presses stands in the middle
// instead (`isSmall` in place.ts, for both layouts). A size, `rest` or a place says otherwise. The twin's CSS
// says the same, and a test holds the two together. This file knows no browser. How big words are,
// it asks. How wide everything is, widths.ts says, and where a menu stands that belongs to a button, beside.ts.
import {
  choiceKit,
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
  beyond,
  cellAt,
  fine,
  gapsIn,
  gapsOf,
  givenSize,
  isRest,
  type Line,
  type Node,
  padsOf,
  slimmest,
  sum,
  takesRest,
  within,
} from "#engine/laying";
import { cutsOff } from "#engine/list";
import {
  type Cell,
  isBlock,
  isEntry,
  isHanging,
  isLifted,
  isRowList,
  isScroller,
  leastOf,
  scrollWay,
  scrollsDown,
} from "#engine/page";
import { colsIn, gridOf, isFlatList, lineHigh, rowHigh } from "#engine/row";
import type { Ruler } from "#engine/ruler";
import type { Rect } from "#engine/shape";
import { heightsOf } from "#engine/shares";
import { across, columnsAt, isInColumns, says, Widths } from "#engine/widths";

export { further } from "#engine/row";
export type { Known, Ruler } from "#engine/ruler";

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
 * enough to do it for the rows that somebody sees. All of them are equally high, whatever is in them.
 */
export function layOutRow(row: Part, ruler: Ruler, part: Part, at: number): void {
  const { list, w } = part;
  row.lined = columnsAt(part, at);
  const [layout, wide] = [new Layout(ruler), w[at] ?? 0];
  const around = cellAt(list, at);
  layout.columns = row.lined;
  const node = layout.rowOf(row, around);
  const grid = around.wraps ? gridOf(around) : undefined;
  if (grid) {
    const { gap } = around.look;
    const rows = ruler.rows(part, at);
    const count = typeof rows === "number" ? rows : rows.length;
    const cols = colsIn(wide, grid.wide, gap, count);
    const col = row.number % cols;
    const line = Math.floor(row.number / cols);
    const track = grid.isRest
      ? fine(Math.max(0, wide - (cols - 1) * gap) / cols)
      : Math.min(wide, grid.wide);
    layout.widen(node, Math.max(slimmest(node.cell, 0), track));
    row.left = grid.isRest
      ? fine((col * (wide + gap)) / cols)
      : col * (Math.min(wide, grid.wide) + gap);
    row.top = line * (around.pitch ?? 0);
  } else {
    layout.widen(node, layout.widthAcross(node, wide));
    row.left = shift(node.cell.sits[0], wide - node.wide);
  }
  layout.need(node);
  layout.place(node, 0, 0, (around.pitch ?? 0) - around.look.gap, true);
  row.isCut = cutsOff(row.list);
}
/**
 * The same only for what stands at another box, such as an open menu. When its button is scrolled, it goes along, and
 * nothing else on the page is somewhere else.
 */
export function layOutStanding(part: Part, ruler: Ruler, seen?: number): void {
  new Layout(ruler, false, seen).placeStanding(part);
}

/** Whether its height comes from outside, whatever is inside of it. A list never has one of its own. */
const isHeld = ({ cell }: Node): boolean => (cell.isShared && !cell.rows) || cell.size[1] >= 0;

class Layout extends Widths {
  private readonly isLeast: boolean;
  private readonly seenHeight: number | undefined;
  constructor(ruler: Ruler, isLeast = false, seen?: number) {
    super(ruler);
    this.isLeast = isLeast;
    this.seenHeight = seen;
  }
  /**
   * What stands in a list in a row can change without the row, and a menu in there goes along with its button. So nobody
   * keeps anything about such a row.
   */
  private keep({ part, around, natural, wide, needed, high }: Node, isSet: boolean): void {
    const { list, changes } = part;
    if (around?.rows && !list.hasStanding && !list.cells.some(({ rows }) => rows)) {
      const { columns } = this;
      this.ruler.known?.set(part, { list, changes, natural, wide, needed, high, isSet, columns });
    }
  }

  // --- then how high each box is by itself, from the inside out

  need(node: Node): number {
    return (node.high = node.needed = node.last?.needed ?? this.neededBy(node));
  }
  private neededBy(node: Node): number {
    const { cell, kids, total } = node;
    const sizes = kids.map((kid) => this.need(kid));
    const inside = total ?? (cell.along === 1 ? sum(sizes) + gapsOf(node) : rowHigh(node));
    const pads = padsOf(cell, 1) - beyond(cell, 1);
    const needed = pads + this.wordsHigh(node) + inside;
    const isRestDown = takesRest(node, 1);
    if (isRestDown && cell.holds && cell.wants !== undefined) {
      // Something scrolls in there. So it only has the room that it gets, whatever is in it.
      return Math.max(slimmest(cell, 1), cell.wants);
    }
    const isOpen = isRowList(cell) || isRestDown || (isLifted(cell) && cell.holds);
    return isOpen
      ? Math.max(needed, isRestDown ? (cell.wants ?? 0) : 0)
      : cell.size[1] >= 0
        ? givenSize(cell, 1)
        : Math.max(leastOf(cell, 1), needed);
  }
  private wordsHigh(node: Node): number {
    const { part, cell, wide } = node;
    const { line } = cell.look.words;
    if (isEntry(cell)) {
      if (cell.box.several === true) {
        return Math.max(line, (this.ruler.typed?.(part, cell.at) ?? 0) - padsOf(cell, 1));
      }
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
    if (cell.table) {
      // It scrolls sideways, so it's as high as its room, whoever says that. Its head keeps its height then, and only the rest gives way.
      this.inside(node, () => this.placeDown(node, true));
    } else if (isInColumns(cell)) {
      this.placeInColumns(node, isSet);
    } else if (cell.along === 0) {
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
    const { cell, kids, lines, cols, high } = node;
    const { padY, gap } = cell.look;
    const isAcross = cell.box.scrolls !== undefined && scrollWay(cell) === 0;
    const inner = !isScroller(cell) || isAcross ? 0 : rowHigh(node);
    const room = Math.max(inner, high - padY * 2);
    if (!cell.wraps) {
      const line = { kids: [...kids], sides: kids.map(({ side }) => side) };
      // What scrolls sideways is as high as its room, and so it holds back what is in it.
      this.placeLine(node, line, padY, room, isSet || isAcross);
      return;
    }
    standFlatLists(node);
    const startTop = padY + before(cell, high - padsOf(cell, 1) - rowHigh(node));
    if (cols !== undefined) {
      this.placeGrid(node, cols, startTop);
      return;
    }
    const spare = cell.box.wraps
      ? 0
      : Math.max(0, room - rowHigh(node)) / Math.max(1, lines.length);
    let top = startTop;
    for (const line of lines) {
      const own = lineHigh(line) + spare;
      this.placeLine(node, line, top, own, false);
      top += own + gap;
    }
  }
  private placeGrid(node: Node, cols: number, startTop: number): void {
    const { part, cell, lines, wide } = node;
    const { padX, gap } = cell.look;
    const grid = gridOf(cell, part.list);
    const innerWide = Math.max(0, wide - this.sidesOf(cell));
    let top = startTop;
    for (const line of lines) {
      const own = lineHigh(line);
      for (const [col, kid] of line.kids.entries()) {
        const offset = grid?.isRest
          ? fine((col * (innerWide + gap)) / cols)
          : col * (Math.min(innerWide, grid?.wide ?? 0) + gap);
        this.putAcross(node, kid, padX + offset, top, own, false);
      }
      top += own + gap;
    }
  }
  /** The boxes of a row in a table. */
  private placeInColumns(node: Node, isSet: boolean): void {
    const { cell, high } = node;
    const { padY } = cell.look;
    const room = Math.max(0, high - padY * 2);
    const before = cell.lined?.before ?? 0;
    for (const [kid, start, own] of this.seatsIn(node)) {
      const left = before + start + shift(kid.cell.sits[0], own - kid.wide);
      this.putAcross(node, kid, left, padY, room, isSet);
    }
  }
  /** What stands beside each other in a row. */
  private placeLine(node: Node, line: Line, top: number, room: number, isSet: boolean): void {
    const { cell, wide } = node;
    const { kids, sides } = line;
    const { padX, gap } = cell.look;
    const rest = wide - this.sidesOf(cell) - sum(kids.map((kid) => kid.wide)) - gapsIn(cell, kids);
    const spare = kids.some(isRest) ? 0 : Math.max(0, rest);
    let left = padX + (cell.wraps ? 0 : before(cell, rest));
    for (const [k, kid] of kids.entries()) {
      this.putAcross(node, kid, left + shift(sides[k] ?? "start", spare), top, room, isSet);
      left += kid.wide + gap;
    }
  }
  /** Puts a box into a row that is so high, or into a line of it. */
  private putAcross(
    node: Node,
    kid: Node,
    left: number,
    top: number,
    room: number,
    isSet: boolean,
  ): void {
    const { cell, high } = kid;
    const own = across(cell, 1, room, high, isSet && !cell.grows);
    const isFixed = isHeld(kid) || cell.sits[1] === "fill";
    this.put(node, kid, left, top + shift(cell.sits[1], room - own), own, isFixed);
  }
  /** The boxes of a column. */
  private placeDown(node: Node, isSet: boolean): void {
    const { cell, kids, wide, high } = node;
    const { padX, padY, gap } = cell.look;
    const room = node.inner ?? Math.max(0, wide - this.sidesOf(cell));
    // What scrolls has no end, so nobody knows how high all of it is. But whoever counts from its end has to know that.
    const isKnown = isHanging(cell) || (isSet && !scrollsDown(cell));
    const sizes = heightsOf(node, isKnown);
    const rest = high - padsOf(cell, 1) - sum(sizes) - gapsOf(node);
    const spare = kids.some(isRest) ? 0 : Math.max(0, rest);
    const isSetInside = isKnown && !isBlock(cell);
    let top = padY + before(cell, rest);
    for (const [k, kid] of kids.entries()) {
      const size = sizes[k] ?? 0;
      const left = padX + shift(kid.cell.sits[0], room - kid.wide);
      // What keeps some room in a page that scrolls has that much, whatever is in it.
      const isKept = kid.cell.holds && kid.cell.wants !== undefined && takesRest(kid, 1);
      const isOwn = isSetInside || isHeld(kid) || isKept;
      // What scrolls below the head of a table goes beyond its place, on all sides.
      const [x, y] = kid.cell.isBelow ? [kid.cell.look.padX, kid.cell.look.padY] : [0, 0];
      const own = size + beyond(kid.cell, 1);
      this.put(node, kid, left - x, top + shift(kid.side, spare) - y, own, isOwn);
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
    if (cell.rows || kid.around?.rows) {
      [kid.part.left, kid.part.top, kid.part.isCut] = [left, top, false];
      kid.part.lined = this.columns;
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
    const { size, target } = this.standingSizeOf(cell, node, boxes, area, high);
    const [left, top] = placeBeside(target, boxes, [node.wide, size], area);
    const isFixed = !this.isLeast && !cell.holds && cell.size[1] >= 0;
    this.place(node, (part.x[up] ?? 0) + left, (part.y[up] ?? 0) + top, size, isFixed);
  }
  private standingSizeOf(
    cell: Cell,
    node: Node,
    boxes: readonly Spans[],
    area: Spans,
    high: number,
  ): { readonly size: number; readonly target: Cell } {
    const lowest = Math.max(leastOf(cell, 1), slimmest(cell, 1));
    const chosen = cell.isOptions ? choiceKit().cells?.optionsRoom(cell, boxes, area) : undefined;
    if (!chosen) {
      return {
        size: this.overHigh(cell, roomIn(high), this.need(node), lowest, false),
        target: cell,
      };
    }
    return {
      size: this.overHigh(cell, chosen.cap, this.need(node), Math.min(lowest, chosen.cap), false),
      target: chosen.cell,
    };
  }
  private seen(homes: readonly Home[]): readonly Seen[] {
    const { ruler } = this;
    return homes.length === 0 ? [] : [seenAt(homes, (part, at) => ruler.scrolled?.(part, at) ?? 0)];
  }
}

/** How far before a box begins what is in it. `rest` says how much room is left, and it's below zero when there's too much. */
const before = (cell: Cell, rest: number): number => (isHanging(cell) ? Math.min(0, rest) : 0);

function standFlatLists({ part, cell, kids }: Node): void {
  const [x, y] = [part.x[cell.at] ?? 0, part.y[cell.at] ?? 0];
  for (const kid of kids) {
    if (isFlatList(kid.cell, cell)) {
      stand(part, kid.cell.at, { x, y, wide: 0, high: 0 });
    }
  }
}

/** Writes down where a box stands. Whoever drew the part has to know whether anything in it moved. */
function stand(part: Part, at: number, rect: Rect): void {
  const { x, y, w, h } = part;
  if (x[at] !== rect.x || y[at] !== rect.y || w[at] !== rect.wide || h[at] !== rect.high) {
    [x[at], y[at], w[at], h[at]] = [rect.x, rect.y, rect.wide, rect.high];
    part.moves++;
  }
}
