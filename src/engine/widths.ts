// How wide every box is, from the outside in. This is the first half of a layout: how high a box gets follows from how many lines
// its words need in there (layout.ts). A table asks what is in all of its rows first, and tells each of them its columns.
import type { Sits, Way } from "#bones/place";
import { looksLikeField } from "#bones/tree";
import {
  areSame,
  besideIn,
  type Columns,
  columnsIn,
  fitsClampIn,
  isLow,
  leastBy,
  type Measured,
  type Says,
  saysOf,
  spanOf,
  startOf,
  wantedBy,
} from "#engine/columns";
import type { Part } from "#engine/given";
import {
  beyond,
  cellAt,
  fine,
  gapsIn,
  gapsOf,
  givenSize,
  hasBar,
  isRest,
  leastRest,
  type Line,
  most,
  NEW,
  type Node,
  padsOf,
  slimmest,
  sum,
  takesRest,
} from "#engine/laying";
import { type Cell, isHollow, isLifted, isRowList, leastOf, showsWords } from "#engine/page";
import { colsIn, further, type Grid, gridOf, isFlatList, linesIn } from "#engine/row";
import type { Ruler } from "#engine/ruler";
import { shareOut, shrinkTo } from "#engine/shares";

/** Whether its own words say how large it is. */
export const says = ({ part, cell }: Node): boolean =>
  showsWords(cell) && part.words[cell.at] !== "";

const NO_COLUMNS: Columns = { wide: [], left: [], counts: new Map() };
/** The columns of a table. As long as nothing about them is new, they're the same ones. So nobody lays out its rows again. */
function kept(part: Part, at: number, columns: Columns): Columns {
  part.columns ??= new Map();
  const before = part.columns.get(at);
  if (before && areSame(before, columns)) {
    return before;
  }
  part.columns.set(at, columns);
  return columns;
}
/** The columns of the table that a box stands in. That can be in the row of another list, further out. */
export function columnsAt({ list, columns, lined }: Part, at: number): Columns | undefined {
  for (let up = at; up >= 0; up = cellAt(list, up).up) {
    if (cellAt(list, up).table) {
      return columns?.get(up);
    }
  }
  return lined;
}
/** The boxes of a row that are there, by the column that they stand in. Mostly that's one, or none. */
function inColumns(
  { cell, kids }: Pick<Node, "cell" | "kids">,
  { counts }: Pick<Measured, "counts">,
): ReadonlyMap<number, readonly Node[]> {
  const found = new Map<number, readonly Node[]>();
  const add = (nth: number, kid: Node): void =>
    void found.set(nth, [...(found.get(nth) ?? []), kid]);
  for (const [k, kid] of kids.entries()) {
    // In a list, each of its rows has a column.
    add(isRowList(cell) ? k : startOf(kid.cell, counts), kid);
  }
  return found;
}
/** Whether what is in a box stands in the columns of a table: in a row, or in a list there. */
export const isInColumns = (cell: Cell): boolean =>
  cell.lined !== undefined || (isRowList(cell) && cell.column !== undefined);

/** Where a box begins in its row, and how much room it has there. */
type Seat = readonly [kid: Node, left: number, room: number];
/** Several boxes that stand in one column share it. */
function* sharesOf(
  cell: Cell,
  kids: readonly Node[],
  start: number,
  wide: number,
): Generator<Seat> {
  const none = kids.map(() => 0);
  const shares = shareOut(wide - gapsIn(cell, kids), none);
  let at = start;
  for (const [k, kid] of kids.entries()) {
    const own = shares[k] ?? 0;
    yield [kid, at, own];
    at += own + cell.look.gap;
  }
}
/** So much room there is in so many columns, from one of them on. */
function roomOf({ wide, left }: Columns, nth: number, count: number): number {
  const last = nth + count - 1;
  return count < 1 ? 0 : Math.max(0, (left[last] ?? 0) + (wide[last] ?? 0) - (left[nth] ?? 0));
}

/** How much of the room across it a box takes. Nothing is held back where that room follows from what is inside. */
export function across(cell: Cell, way: Way, room: number, own: number, isSet = true): number {
  const limit = isSet ? room : own;
  if (cell.size[way] >= 0) {
    return Math.max(slimmest(cell, way), Math.min(limit, own));
  }
  const least = Math.max(cell.rows ? 0 : leastOf(cell, way), slimmest(cell, way));
  return Math.max(least, cell.sits[way] === "fill" ? room : Math.min(limit, own));
}

export class Widths {
  /** Those of the table around the boxes that are laid out right now. */
  columns: Columns | undefined;
  protected readonly ruler: Ruler;
  /** So wide such a table is when each column has all the room that it wants. */
  private wanted = 0;
  private readonly bar: number;
  constructor(ruler: Ruler) {
    this.ruler = ruler;
    this.bar = ruler.bar();
  }

  /** What is there right now. */
  read(part: Part, cell: Cell, around?: Cell, side: Sits = "start"): Node {
    const rows = cell.rows && this.ruler.rows(part, cell.at);
    const isLong = typeof rows === "number";
    const count = isLong ? rows : undefined;
    const total = isLong ? (rows === 0 ? 0 : rows * (cell.pitch ?? 0) - cell.look.gap) : undefined;
    const kids = isLong
      ? []
      : (rows?.map((row) => this.rowOf(row, cell)) ?? this.kidsOf(part, cell));
    return { ...NEW, part, cell, around, kids, count, total, side };
  }
  rowOf(row: Part, list: Cell): Node {
    const cell = cellAt(row.list, 0);
    const last = this.ruler.known?.get(row);
    return last?.list === row.list && last.changes === row.changes
      ? { ...NEW, part: row, cell, around: list, kids: [], total: undefined, side: "start", last }
      : this.read(row, cell, list);
  }
  /** It's another one than last time after all. So everything in it counts again. */
  protected open(node: Node): void {
    if (node.last) {
      node.last = undefined;
      node.kids = this.kidsOf(node.part, node.cell);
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
        const one = this.read(part, kid, cell, side);
        const isHiddenEmpty =
          (cell.box.wraps === true || kid.box.wraps === true) &&
          isRowList(kid) &&
          one.kids.length === 0 &&
          one.total === undefined;
        if (!isHiddenEmpty) {
          kids.push(one);
        }
      }
    }
    return kids;
  }

  protected sidesOf(cell: Cell): number {
    return padsOf(cell, 0) + (hasBar(cell) ? this.bar : 0);
  }
  /** How wide a box is by itself. */
  natural(node: Node): number {
    const { lined, isBetween } = node.cell;
    if (lined) {
      return lined.before + this.wanted + lined.after + lined.bars * this.bar;
    }
    const known = isBetween ? undefined : node.last?.natural;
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
    const before = this.wanted;
    this.wanted = cell.table ? this.wantedIn(node) : before;
    const sizes = kids.map((kid) => this.natural(kid) - beyond(kid.cell, 0));
    this.wanted = before;
    const inside = cell.along === 0 ? sum(sizes) + gapsOf(node) : most(sizes);
    return Math.max(cell.least ?? 0, this.sidesOf(cell) + inside);
  }
  private slimLeaf(node: Node, isRestHere: boolean): number {
    const { part, cell } = node;
    const base = isRestHere ? 0 : cell.look.wide;
    if (cell.clamp !== undefined) return Math.max(base, slimmest(cell, 0));
    const { word = this.ruler.wide } = this.ruler;
    const words = says(node) ? word(part, cell.at) : 0;
    return Math.max(base, words + padsOf(cell, 0));
  }
  /** How narrow a box can get before a word in it has no room. In a row, only some of its boxes give way. */
  private slim(node: Node): number {
    this.open(node);
    const { cell, kids } = node;
    const isRestHere = takesRest(node, 0);
    if ((!isRestHere && cell.size[0] >= 0) || cell.lined) return this.natural(node);
    if (!cell.holds && !cell.rows) return this.slimLeaf(node, isRestHere);
    const isInOne = cell.along === 0 && !cell.wraps;
    const isOpen = cell.box.scrolls !== undefined && cell.along === 0;
    const sizes = kids.map((kid) =>
      isOpen || (isInOne && !isRest(kid) && !kid.cell.gives) ? this.natural(kid) : this.slim(kid),
    );
    const inside = isInOne ? sum(sizes) + gapsOf(node) : most(sizes);
    const columns = cell.table ? this.leastIn(node) : 0;
    return Math.max(cell.least ?? 0, this.sidesOf(cell) + Math.max(inside, columns));
  }

  // --- the columns of a table

  /** What stands in them, and what the drawing says about each. */
  private lookAt(node: Node): readonly [Measured, readonly Says[]] {
    const { part, cell } = node;
    node.measured ??= this.ruler.columns?.(part, cell.at) ?? this.measure([...this.rowsIn(node)]);
    return [node.measured, saysOf(part, cell, node.measured.counts)];
  }
  /** All rows of a table that are there, also those in other boxes. */
  private *rowsIn(node: Node): Generator<Node> {
    for (const kid of node.kids) {
      const { lined, rows, isBetween } = kid.cell;
      if (lined) {
        this.open(kid);
        yield kid;
      } else if (rows ?? isBetween) {
        yield* this.rowsIn(kid);
      }
    }
  }
  private measure(rows: readonly Node[]): Measured {
    const counts = new Map<number, number>();
    for (const { cell, kids } of rows.flatMap((row) => row.kids)) {
      if (isRowList(cell)) {
        counts.set(cell.id, Math.max(counts.get(cell.id) ?? 0, kids.length));
      }
    }
    const [widest, longest]: [number[], number[]] = [[], []];
    const add = (row: Cell, nth: number, kids: readonly Node[]): void => {
      const gaps = gapsIn(row, kids);
      const own = most(kids.map((kid) => this.natural(kid))) * kids.length + gaps;
      const least = sum(kids.map((kid) => this.slim(kid))) + gaps;
      widest[nth] = Math.max(widest[nth] ?? 0, own);
      const canClamp =
        kids.length > 0 && kids.every((kid) => fitsClampIn(row, kid.cell, kid.part.list.cells));
      longest[nth] = Math.max(longest[nth] ?? 0, isLow(row) && !canClamp ? own : least);
    };
    for (const { cell, kids: all } of rows) {
      for (const [nth, kids] of inColumns({ cell, kids: all }, { counts })) {
        const [first] = kids;
        if (first && isRowList(first.cell)) {
          first.kids.forEach((kid, k) => add(cell, nth + k, [kid]));
        } else {
          add(cell, nth, kids);
        }
      }
    }
    const count = Math.max(widest.length, longest.length);
    const all = (sizes: readonly number[]): readonly number[] =>
      Array.from({ length: count }, (_, nth) => sizes[nth] ?? -1);
    return { most: all(widest), least: all(longest), counts };
  }
  private wantedIn(node: Node): number {
    const { gap = 0 } = node.cell.table ?? {};
    return wantedBy(...this.lookAt(node), gap);
  }
  /** What stands beside its columns. Without any, that's nothing. */
  private edgesOf({ cell, measured }: Node): number {
    return measured ? besideIn(cell, measured, this.bar) - padsOf(cell, 0) : 0;
  }
  private leastIn(node: Node): number {
    const { gap = 0 } = node.cell.table ?? {};
    return leastBy(...this.lookAt(node), gap) + this.edgesOf(node);
  }
  /** With too little room for its columns, a table is wider inside than one sees. */
  private widenTable(node: Node, room: number): void {
    const { part, cell, kids } = node;
    const { gap = 0 } = cell.table ?? {};
    const inner = Math.max(room, this.leastIn(node));
    const columns = columnsIn(inner - this.edgesOf(node), ...this.lookAt(node), gap);
    [node.inner, node.columns] = [inner, kept(part, cell.at, columns)];
    this.inside(node, () => {
      for (const kid of kids) {
        this.widen(kid, this.widthAcross(kid, inner) + beyond(kid.cell, 0));
      }
    });
  }
  /** Does something with what stands in a table. */
  protected inside({ columns }: Node, act: () => void): void {
    const before = this.columns;
    this.columns = columns;
    act();
    this.columns = before;
  }
  /** Where the boxes of a row stand in its columns, or those of a list in such a row. */
  protected *seatsIn(node: Node): Generator<Seat> {
    const { cell } = node;
    const { columns = NO_COLUMNS } = this;
    const { wide, left, counts } = columns;
    const first = isRowList(cell) ? startOf(cell, counts) : 0;
    for (const [nth, kids] of inColumns(node, columns)) {
      const [kid] = kids;
      const start = (left[first + nth] ?? 0) - (left[first] ?? 0);
      if (kids.length > 1) {
        yield* sharesOf(cell, kids, start, wide[first + nth] ?? 0);
      } else if (kid) {
        yield [kid, start, roomOf(columns, first + nth, spanOf(kid.cell, counts))];
      }
    }
  }
  widthAcross(node: Node, room: number): number {
    const { cell } = node;
    const { size, sits, over } = cell;
    const isOwn = size[0] >= 0 || sits[0] !== "fill";
    const limit = over && size[0] >= 0 ? Math.max(over.drawn, room - over.free) : room;
    return across(cell, 0, Math.min(room, limit), isOwn ? this.natural(node) : 0);
  }
  widen(node: Node, wide: number): void {
    node.wide = wide;
    if (node.last?.wide === wide && node.last.columns === this.columns) {
      return;
    }
    this.open(node);
    const { part, cell, kids } = node;
    const room = Math.max(0, wide - this.sidesOf(cell));
    const grid = gridOf(cell, part.list);
    if (cell.table) {
      this.widenTable(node, room);
    } else if (isInColumns(cell)) {
      for (const [kid, , own] of this.seatsIn(node)) {
        this.widen(kid, this.widthAcross(kid, own));
      }
    } else if (cell.along === 1) {
      for (const kid of kids) {
        this.widen(kid, this.widthAcross(kid, room) + beyond(kid.cell, 0));
      }
    } else if (grid) {
      this.widenGrid(node, grid, room);
    } else if (cell.wraps) {
      this.widenWrapped(node, room);
    } else {
      this.widenLine(node, kids, room);
    }
  }
  private widenWrapped(node: Node, room: number): void {
    const { cell, kids, count } = node;
    if (count !== undefined) {
      const rowWide = cell.rows?.cells[0] ? leastRest(cell.rows.cells[0]) : 0;
      const cols = colsIn(room, rowWide, cell.look.gap, count);
      node.total = count === 0 ? 0 : Math.ceil(count / cols) * (cell.pitch ?? 0) - cell.look.gap;
    }
    for (const kid of kids) {
      if (isFlatList(kid.cell, cell)) {
        this.open(kid);
        kid.wide = 0;
      }
    }
    node.lines = linesIn(node, room, (kid) => this.widthIn(cell, kid, room));
    node.lines.forEach((line) => this.widenLine(node, line.kids, room));
  }
  private widenGrid(node: Node, grid: Grid, room: number): void {
    const { cell, kids, count } = node;
    const { gap } = cell.look;
    if (count !== undefined) {
      const cols = colsIn(room, grid.wide, gap, count);
      node.cols = cols;
      node.total = count === 0 ? 0 : Math.ceil(count / cols) * (cell.pitch ?? 0) - gap;
      node.lines = [];
      return;
    }
    if (kids.length === 0) {
      node.cols = undefined;
      node.lines = [];
      return;
    }
    const cols = grid.isRest
      ? colsIn(room, grid.wide, gap, kids.length)
      : colsIn(room, grid.wide, gap);
    const track = grid.isRest
      ? fine(Math.max(0, room - (cols - 1) * gap) / cols)
      : Math.min(room, grid.wide);
    node.cols = cols;
    const lines: Line[] = [];
    for (let at = 0; at < kids.length; at += cols) {
      const slice = kids.slice(at, at + cols);
      lines.push({ kids: [...slice], sides: slice.map(() => "start") });
    }
    node.lines = lines;
    for (const kid of kids) {
      this.widen(kid, Math.max(slimmest(kid.cell, 0), track));
    }
  }
  /** What stands beside each other in a row. */
  private widenLine({ cell }: Node, kids: readonly Node[], room: number): void {
    let left = room - gapsIn(cell, kids);
    const others = kids.filter((one) => !isRest(one));
    const sizes = others.map((kid) => this.widthIn(cell, kid, room));
    const rests = kids.filter(isRest);
    const held = sum(rests.map((kid) => slimmest(kid.cell, 0)));
    // What scrolls to the side has all the room that its boxes want.
    const canGive = !cell.wraps && cell.box.scrolls === undefined;
    const isTight = canGive && others.some((one) => one.cell.gives) && sum(sizes) + held > left;
    const given = isTight ? this.narrowed(others, sizes, left - held) : sizes;
    for (const [k, kid] of others.entries()) {
      this.widen(kid, given[k] ?? 0);
      left -= kid.wide;
    }
    const shares = shareOut(
      left,
      rests.map((kid) => Math.min(room, cell.wraps ? leastRest(kid.cell) : (kid.cell.wants ?? 0))),
    );
    for (const [k, kid] of rests.entries()) {
      this.widen(kid, Math.max(shares[k] ?? 0, slimmest(kid.cell, 0)));
    }
  }
  /** In a cell of a table, words go on in a new line when they have too little room beside other boxes. */
  private narrowed(
    kids: readonly Node[],
    sizes: readonly number[],
    room: number,
  ): readonly number[] {
    const leasts = kids.map((kid, k) => {
      const { cell } = kid;
      if (!cell.gives) {
        return sizes[k] ?? 0;
      }
      return cell.clamp !== undefined || cell.holdsClamp === true
        ? Math.max(leastOf(cell, 0), slimmest(cell, 0))
        : this.slim(kid);
    });
    const bases = kids.map((kid, k) =>
      Math.max(0, (sizes[k] ?? 0) - (isHollow(kid.cell) ? 0 : padsOf(kid.cell, 0))),
    );
    return shrinkTo(room, sizes, leasts, bases);
  }
  /**
   * How wide a box is in a row before anything takes the rest. Where the row wraps, it's never wider than all of it, unless
   * its look says that it always is.
   */
  private widthIn({ wraps }: Cell, kid: Node, room: number): number {
    const { cell } = kid;
    if (isRest(kid)) {
      return Math.max(
        slimmest(cell, 0),
        Math.min(room, wraps ? leastRest(cell) : (cell.wants ?? 0)),
      );
    }
    const own = this.natural(kid);
    // A look says how wide a field is, and no other box gets smaller than what it says.
    const least = Math.max(slimmest(cell, 0), looksLikeField(cell.box.kind) ? 0 : leastOf(cell, 0));
    return wraps ? Math.max(least, Math.min(room, own)) : own;
  }
}
