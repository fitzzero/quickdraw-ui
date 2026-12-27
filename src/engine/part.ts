// A page or a row becomes shapes. That happens again only when something in it changed. Otherwise the
// next frame copies them.
import type { Dresser } from "#engine/flesh";
import { isOff, isOn, type Part } from "#engine/given";
import { type Cell, isLifted, isRaised, isScroller } from "#engine/page";
import { type Paint, type Rect, Shapes } from "#engine/shape";
import { type Color, type Paper, SWITCH } from "#skin/skin";

/**
 * The one place that knows how letters become shapes. Today that's a picture of each line. Another
 * way needs another pen, and nothing else.
 */
export interface Pen {
  /** Puts the words of a box on the list. */
  readonly write: (part: Part, cell: Cell, ink: Color, shapes: Shapes) => void;
  /** Puts the name of a box where it belongs. */
  readonly name: (part: Part, cell: Cell, shapes: Shapes) => void;
  /** Whether it also has something to put at the edge of a box that shows no name. */
  readonly hasMore?: (part: Part, cell: Cell) => boolean;
  /** Puts something behind a box, right before that is drawn. */
  readonly behind?: (part: Part, cell: Cell, shapes: Shapes) => void;
  /** Whether the edge of this box is a dotted line. */
  readonly isDotted?: (cell: Cell) => boolean;
  /** From here on, `oldest` watches which pictures of letters are used. */
  readonly begin: () => void;
  readonly oldest: () => number;
  /** All pictures before this number are gone. Whoever used one of them has to be drawn again. */
  readonly gone: () => number;
  /** Who draws the boxes of a dressed skin. Without anybody, they're flat. */
  readonly dresser?: Dresser | undefined;
}

/** What a part looks like, until something in it changes. */
export interface Drawn {
  readonly shapes: Shapes;
  /** Where the rows of a list go: before which shape, and in which box. */
  readonly cuts: { readonly before: number; readonly at: number }[];
  /** The number of its oldest picture of letters. */
  since: number;
  /** How often its boxes had moved by then. It's -1 when it has to be drawn anyway. */
  moves: number;
}
export const newDrawn = (): Drawn => ({ shapes: new Shapes(), cuts: [], since: 0, moves: -1 });

/**
 * `pressed` is the number of the box that somebody holds down, or -1. With `from`, it's only that box and what is in it,
 * where they stand on their page.
 */
export function drawPart(
  part: Part,
  paper: Paper,
  pen: Pen,
  drawn: Drawn,
  pressed: number,
  from = 0,
): void {
  drawn.shapes.clear();
  drawn.cuts.length = 0;
  pen.begin();
  pen.dresser?.open(part);
  const drawing = new Drawing(part, paper, pen, drawn, pressed);
  drawing.draw(from, part.list.cells[from]?.end ?? 0);
  drawn.since = pen.oldest();
  drawn.moves = part.moves;
}

/** What is drawn after all other boxes. */
interface Later {
  readonly edges: Cell[];
  readonly names: Cell[];
  readonly lifted: Cell[];
}
class Drawing {
  private readonly part: Part;
  private readonly paper: Paper;
  private readonly pen: Pen;
  private readonly drawn: Drawn;
  private readonly pressed: number;
  constructor(part: Part, paper: Paper, pen: Pen, drawn: Drawn, pressed: number) {
    this.part = part;
    this.paper = paper;
    this.pen = pen;
    this.drawn = drawn;
    this.pressed = pressed;
  }

  /**
   * Draws these boxes in the order of a browser. The edges of what scrolls lie over everything that
   * passes below them, names lie over that, and what is lifted lies over all of it.
   */
  draw(from: number, to: number): void {
    const later: Later = { edges: [], names: [], lifted: [] };
    this.walk(from, to, later);
    this.finish(later);
  }
  private walk(from: number, to: number, later: Later): void {
    const { list, isThere } = this.part;
    const raised: Cell[] = [];
    for (let at = from; at < to; ) {
      const cell = list.cells[at] as Cell;
      const isApart = at > from && (isLifted(cell) || isRaised(cell));
      at = isApart || !isThere[at] ? cell.end : at + 1;
      if (!isThere[cell.at]) {
        continue;
      }
      if (isApart) {
        (isLifted(cell) ? later.lifted : raised).push(cell);
      } else {
        this.now(cell, later);
      }
    }
    for (const cell of raised) {
      this.walk(cell.at, cell.end, later);
    }
  }
  private now(cell: Cell, { edges, names }: Later): void {
    const { shapes, cuts } = this.drawn;
    if (cell.rows) {
      cuts.push({ before: shapes.count, at: cell.at });
      return;
    }
    this.tag(cell);
    this.pen.behind?.(this.part, cell, shapes);
    this.box(cell);
    if (isScroller(cell)) {
      edges.push(cell);
    }
    if (cell.named || this.pen.hasMore?.(this.part, cell)) {
      names.push(cell);
    }
  }
  /** Only for somebody who compares two lists of shapes. */
  private tag({ at }: Cell): void {
    this.drawn.shapes.tag = this.pen.dresser ? at : 0;
  }
  private finish({ edges, names, lifted }: Later): void {
    const { shapes } = this.drawn;
    const { dresser } = this.pen;
    for (const list of [edges, names, lifted]) {
      list.sort((one, other) => one.at - other.at);
    }
    for (const cell of edges) {
      const { at, place, look } = cell;
      const { line, round, edge } = look;
      this.tag(cell);
      if (dresser) {
        dresser.edge(this.part, cell, this.rectOf(at), shapes);
      } else {
        const isDotted = this.pen.isDotted?.(cell) === true;
        shapes.box(this.rectOf(at), { place, fill: 0, edge, line, round, isDotted });
      }
    }
    for (const cell of names) {
      this.tag(cell);
      this.pen.name(this.part, cell, shapes);
    }
    for (const cell of lifted) {
      this.draw(cell.at, cell.end);
    }
  }
  private rectOf(at: number): Rect {
    const { x, y, w, h } = this.part;
    return { x: x[at] ?? 0, y: y[at] ?? 0, wide: w[at] ?? 0, high: h[at] ?? 0 };
  }

  private box(cell: Cell): void {
    const { part, pen, paper } = this;
    const { shapes } = this.drawn;
    const { at, look, box, holds, place } = cell;
    if (cell.isDialog) {
      shapes.box(this.rectOf(cell.up), { place, fill: paper.shade });
    }
    const [isDead, isChosen] = [isOff(cell, part.given[at]), isOn(cell, part.given[at])];
    const { fill: own, edge, ink: flat } = isDead ? look.off : isChosen ? look.on : look;
    let ink = flat;
    if (box.kind === "toggle" && !holds) {
      this.toggle(cell, isDead);
    } else if (pen.dresser && !look.crossed) {
      ink = pen.dresser.box(part, cell, this.rectOf(at), shapes);
    } else {
      const fill = at === this.pressed && own === look.fill ? look.pressed : own;
      // The edge of what scrolls comes later, over its rows.
      const line = isScroller(cell) ? 0 : look.line;
      const isDotted = pen.isDotted?.(cell) === true;
      const paint = {
        place,
        fill,
        edge,
        line,
        round: look.round,
        isCrossed: look.crossed,
        isDotted,
      };
      if (canSee(paint)) {
        shapes.box(this.rectOf(at), paint);
      }
    }
    if (!holds) {
      pen.write(part, cell, ink, shapes);
    }
  }
  /** Its switch. The words beside it are written like all others. */
  private toggle(cell: Cell, isDead: boolean): void {
    const { at, look, place } = cell;
    const { x, y, high } = this.rectOf(at);
    const { shapes } = this.drawn;
    const isTurned = isOn(cell, this.part.given[at]);
    const top = y + (high - SWITCH.high) / 2;
    const { fill: empty, edge } = isDead ? look.off : look;
    const fill = isTurned && !isDead ? look.pressed : empty;
    const whole = { x, y: top, wide: SWITCH.wide, high: SWITCH.high };
    shapes.box(whole, { place, fill, edge, line: look.line, round: SWITCH.high / 2 });
    const size = SWITCH.high - KNOB * 2;
    const left = isTurned ? SWITCH.wide - size - KNOB : KNOB;
    const knob = { x: x + left, y: top + KNOB, wide: size, high: size };
    shapes.box(knob, { place, fill: edge, round: size / 2 });
  }
}
/** The room around the knob of a switch. */
const KNOB = 3;
/** The last byte of a color says how much of it one sees. */
const canSee = ({ fill, edge = 0, line = 0 }: Paint): boolean =>
  fill % 256 > 0 || (line > 0 && edge % 256 > 0);
