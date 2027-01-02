// A page or a row becomes shapes. That happens again only when something in it changed. Otherwise the
// next frame copies them.
import { canSee, colorsOf, hasBox } from "#engine/colors";
import { faceOf } from "#engine/face";
import type { Dresser } from "#engine/flesh";
import { isOff, isOn, isWrong, type Part, rectOf } from "#engine/given";
import { type Heights, STEP } from "#engine/heights";
import { type Cell, isLifted, isRaised, isRowList, isScroller, isToggle } from "#engine/page";
import { type Paint, type Rect, Shapes } from "#engine/shape";
import { faded } from "#skin/mix";
import { type Color, type Paper, RADIO, SIGN, SWATCH, SWITCH, TICK } from "#skin/skin";

/**
 * The one place that knows how letters become shapes. Today that's a picture of each line. Another
 * way needs another pen, and nothing else.
 */
export interface Pen {
  /** Puts the words of a box on the list. For a picture that code gives, that's the letter in its place. */
  readonly write: (part: Part, cell: Cell, ink: Color, shapes: Shapes) => void;
  /** What puts the picture that code gives on the list, once it's there. It has the size and the corners of its box. */
  readonly picture?: (part: Part, cell: Cell) => ((shapes: Shapes) => void) | undefined;
  /** Whether code draws into this box, or behind the page whose box this is. Somebody else has the shapes of that. */
  readonly isSketched?: (part: Part, cell: Cell) => boolean;
  /** Puts the name of a box where it belongs. */
  readonly name: (part: Part, cell: Cell, shapes: Shapes) => void;
  /** Whether it also has something to put at the edge of a box that shows no name. */
  readonly hasMore?: (part: Part, cell: Cell) => boolean;
  /** Puts something behind a box, right before that is drawn. From the side, that lies below the box. */
  readonly behind?: (part: Part, cell: Cell, shapes: Shapes, heights: Heights) => void;
  /** Whether the edge of this box is a dotted line. */
  readonly isDotted?: (cell: Cell) => boolean;
  /** What of a box stands out from the side when nobody sees more of it than words. Without this, it's all of it. */
  readonly slab?: (part: Part, cell: Cell) => Rect;
  /** The rows that stand in a box right now, when nobody else puts a frame together. */
  readonly rows?: (part: Part, cell: Cell) => readonly Part[];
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
  /** Where the rows of a list go, or what code draws: before which shape, and in which box. */
  readonly cuts: { readonly before: number; readonly at: number; readonly isSketch?: boolean }[];
  /** So many of its shapes are the first box itself. All others are in that. */
  own: number;
  /** The number of its oldest picture of letters. */
  since: number;
  /** How often its boxes had moved by then. It's -1 when it has to be drawn anyway. */
  moves: number;
  /** How high its boxes stood by then. */
  heights: Heights;
}
/** Code gives the words of a box a color of their own, or none any more. Whoever has drawn them does that again. */
export function dye(part: Part, at: number, ink: Color | undefined): void {
  if (part.inks?.get(at) === ink) {
    return;
  }
  part.inks ??= new Map();
  if (ink === undefined) {
    part.inks.delete(at);
  } else {
    part.inks.set(at, ink);
  }
  part.moves++;
}
export const newDrawn = (): Drawn => ({
  ...{ shapes: new Shapes(), cuts: [], own: 0, since: 0, moves: -1, heights: NONE },
});

/**
 * `pressed` is the number of the box that somebody holds down, or -1. With `from`, it's only that box and what is in it,
 * where they stand on their page. Only where one can look at a page from the side, somebody has to know how high its
 * boxes stand.
 */
export function drawPart(
  part: Part,
  paper: Paper,
  pen: Pen,
  drawn: Drawn,
  pressed: number,
  from = 0,
  heights: Heights = NONE,
): void {
  drawn.shapes.clear();
  [drawn.cuts.length, drawn.own] = [0, 0];
  pen.begin();
  pen.dresser?.open(part);
  const drawing = new Drawing(part, paper, pen, drawn, pressed, heights);
  drawing.draw(from, part.list.cells[from]?.end ?? 0);
  drawn.since = pen.oldest();
  [drawn.moves, drawn.heights] = [part.moves, heights];
}

const NONE: Heights = { foot: [], thick: [], top: 0 };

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
  private readonly heights: Heights;
  /** What a dresser has said about the boxes that hold others. Their colors can be on their way. */
  private readonly inks = new Map<number, Color>();
  constructor(part: Part, paper: Paper, pen: Pen, drawn: Drawn, pressed: number, heights: Heights) {
    this.part = part;
    this.paper = paper;
    this.pen = pen;
    this.drawn = drawn;
    this.pressed = pressed;
    this.heights = heights;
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
    const { list, isThere, away } = this.part;
    const raised: Cell[] = [];
    for (let at = from; at < to; ) {
      const cell = list.cells[at] as Cell;
      const isSeen = isThere[at] === true && !away.has(at);
      const isApart = at > from && (isLifted(cell) || isRaised(cell));
      at = isApart || !isSeen ? cell.end : at + 1;
      if (!isSeen) {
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
      if (isRowList(cell)) {
        cuts.push({ before: shapes.count, at: cell.at });
      } else {
        this.openChoice(cell, names);
      }
      return;
    }
    this.tag(cell);
    shapes.height = this.heights.foot[cell.at] ?? 0;
    this.pen.behind?.(this.part, cell, shapes, this.heights);
    this.box(cell);
    if (cell.box.kind === "screen" && this.pen.isSketched?.(this.part, cell)) {
      // It lies on the page, and behind all of its boxes.
      this.sketch(cell);
    }
    if (isScroller(cell) && cell.look.line > 0) {
      edges.push(cell);
    }
    this.noteName(cell, names);
  }
  private openChoice(cell: Cell, names: Cell[]): void {
    const { shapes, cuts } = this.drawn;
    this.tag(cell);
    shapes.height = this.heights.foot[cell.at] ?? 0;
    this.pen.behind?.(this.part, cell, shapes, this.heights);
    this.box(cell);
    this.noteName(cell, names);
    if (this.pen.rows) {
      this.options(cell, this.pen.rows(this.part, cell));
    } else {
      cuts.push({ before: shapes.count, at: cell.at });
    }
  }
  private noteName(cell: Cell, names: Cell[]): void {
    const isNamed = cell.named && !faceOf(this.part, cell);
    if (isNamed || this.pen.hasMore?.(this.part, cell)) {
      names.push(cell);
    }
  }
  /** For somebody who compares two lists of shapes. And from the side, one sees on which turned box they stand. */
  private tag({ at }: Cell): void {
    this.drawn.shapes.tag = this.pen.dresser ? at : (this.heights.on?.[at] ?? 0);
  }
  /** The example options of an open choice on a board, where no composer puts rows between cuts. */
  private options(cell: Cell, rows: readonly Part[]): void {
    const [x, y] = [this.part.x[cell.at] ?? 0, this.part.y[cell.at] ?? 0];
    const foot = this.heights.foot[cell.at] ?? 0;
    const thick = this.heights.thick[cell.at] ?? 0;
    const hasTrack = hasBox(this.part, cell);
    const heights: Heights = {
      foot: [hasTrack ? foot + thick : foot],
      thick: [hasTrack ? 0 : thick],
      top: foot + thick,
      on: [this.heights.on?.[cell.at] ?? 0],
    };
    const paper = { ...this.paper, ground: this.below(cell) };
    for (const row of rows) {
      const option = row.list.cells[0];
      if (!option) {
        continue;
      }
      const list =
        option.place === cell.place
          ? row.list
          : { ...row.list, cells: [{ ...option, place: cell.place }] };
      const placed: Part = { ...row, list, x: [x + row.left], y: [y + row.top] };
      new Drawing(placed, paper, this.pen, this.drawn, -1, heights).draw(0, 1);
    }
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
      this.stand(at);
      if (dresser) {
        dresser.edge(this.part, cell, this.rectOf(at), shapes);
      } else {
        const isDotted = this.pen.isDotted?.(cell) === true;
        shapes.box(this.rectOf(at), { place, fill: 0, edge, line, round, isDotted });
      }
    }
    for (const cell of names) {
      this.tag(cell);
      this.stand(cell.at);
      shapes.isLabel = true;
      this.pen.name(this.part, cell, shapes);
      shapes.isLabel = false;
    }
    for (const cell of lifted) {
      this.draw(cell.at, cell.end);
    }
  }
  /** From here on, everything lies on this box. */
  private stand(at: number): void {
    const { foot, thick } = this.heights;
    this.drawn.shapes.height = (foot[at] ?? 0) + (thick[at] ?? 0);
  }
  private rectOf(at: number): Rect {
    const { x, y, w, h } = this.part;
    return { x: x[at] ?? 0, y: y[at] ?? 0, wide: w[at] ?? 0, high: h[at] ?? 0 };
  }

  private box(cell: Cell): void {
    const { part, pen, paper } = this;
    const { shapes } = this.drawn;
    const { at, look, holds, place } = cell;
    if (cell.isDialog) {
      // It lies between the dialog and all that is on the page.
      shapes.height = Math.max(0, (this.heights.foot[at] ?? 0) - STEP);
      shapes.box(this.rectOf(cell.up), { place, fill: paper.shade });
    }
    this.stand(at);
    const picture = this.pictureIn(cell);
    if (picture) {
      this.covered(cell, picture);
      return;
    }
    const { fill: own, edge, ink: flat, line: thin } = colorsOf(part, cell);
    let ink = flat;
    if (cell.sign) {
      ink = this.sign(cell, flat);
    } else if (isToggle(cell)) {
      ink = this.toggle(cell, flat);
    } else if (pen.dresser && !look.crossed) {
      ink = pen.dresser.box(part, cell, this.rectOf(at), shapes);
    } else {
      const fill = at === this.pressed && own === look.fill ? look.pressed : own;
      // The edge of what scrolls comes later, over its rows.
      const line = isScroller(cell) ? 0 : thin;
      const { round, crossed: isCrossed } = look;
      const isDotted = pen.isDotted?.(cell) === true;
      this.slab(cell, this.rectOf(at), {
        ...{ place, fill, edge, line, round, isCrossed, isDotted },
      });
    }
    this.end(at);
    if (holds) {
      this.inks.set(at, ink);
    } else if (!cell.rows) {
      pen.write(part, cell, this.inkAround(cell) ?? ink, shapes);
    }
  }
  /**
   * The ink that code gives to these words, or else that of the button, the link or the row that they stand in, while that is on
   * or off. In flat colors, also while somebody holds it down. The style sheets say the same (`inkRule` in src/twin/colors.ts).
   */
  private inkAround({ at, inkFrom = -1 }: Cell): Color | undefined {
    const { part, pen, pressed } = this;
    const from = part.list.cells[inkFrom];
    const own = part.inks?.get(at);
    if (own !== undefined || !from) {
      return own;
    }
    const given = part.given[inkFrom];
    const isHeld = inkFrom === pressed && (!pen.dresser || from.look.crossed);
    return isHeld || isOff(from, given) || isOn(from, given, part)
      ? (this.inks.get(inkFrom) ?? colorsOf(part, from).ink)
      : undefined;
  }
  /** Whatever comes from here on is in this box. */
  private end(at: number): void {
    if (at === 0) {
      this.drawn.own = this.drawn.shapes.count;
    }
  }
  /** What code gives to a picture: that picture, or something that it draws by itself. */
  private pictureIn(cell: Cell): ((shapes: Shapes) => void) | undefined {
    const { part, pen } = this;
    const isSketched = cell.box.kind === "picture" && pen.isSketched?.(part, cell);
    return isSketched ? () => this.sketch(cell) : pen.picture?.(part, cell);
  }
  private sketch({ at }: Cell): void {
    const { cuts, shapes } = this.drawn;
    cuts.push({ before: shapes.count, at, isSketch: true });
  }
  /** A picture lies on all of its box, and only the edge of that lies on the picture. */
  private covered(cell: Cell, draw: (shapes: Shapes) => void): void {
    const { part, pen } = this;
    const { shapes } = this.drawn;
    const { at, look, place } = cell;
    const rect = this.rectOf(at);
    const dresser = look.crossed ? undefined : pen.dresser;
    dresser?.box(part, cell, rect, shapes, true);
    draw(shapes);
    if (dresser) {
      dresser.edge(part, cell, rect, shapes);
    } else {
      const { edge, line, round } = look;
      this.slab(cell, rect, { place, fill: 0, edge, line, round });
    }
  }
  private slab(cell: Cell, rect: Rect, paint: Paint): void {
    const { shapes } = this.drawn;
    const thick = this.heights.thick[cell.at] ?? 0;
    const [isSeen, isSolid] = [canSee(paint), thick > 0 && paint.fill % 256 === 255];
    if (thick > 0 && !isSolid) {
      // Nobody looks into a slab. From the front, this one shows nothing at all, because its edge has no width.
      const { place, round = 0 } = paint;
      const body = isSeen ? rect : (this.pen.slab?.(this.part, cell) ?? rect);
      shapes.box(body, { place, fill: 0, edge: this.below(cell), round, thick });
    }
    if (isSeen) {
      shapes.box(rect, isSolid ? { ...paint, thick } : paint);
    }
  }
  /** What one sees through a box that has no color of its own. */
  private below({ up }: Cell): Color {
    const around = this.part.list.cells[up];
    const fill = around?.look.fill ?? this.paper.ground;
    return around && fill % 256 < 255 ? this.below(around) : fill;
  }
  /** Its switch. The words beside it are written like all others, and lie on the box that it's in. */
  private toggle(cell: Cell, ink: Color): Color {
    const { at, look, place } = cell;
    const { x, y, high } = this.rectOf(at);
    const { shapes } = this.drawn;
    const { dresser } = this.pen;
    const given = this.part.given[at];
    const isTurned = isOn(cell, given);
    const top = y + (high - SWITCH.high) / 2;
    const track = { x, y: top, wide: SWITCH.wide, high: SWITCH.high };
    const size = SWITCH.high - KNOB * 2;
    const left = isTurned ? SWITCH.wide - size - KNOB : KNOB;
    const knob = { x: x + left, y: top + KNOB, wide: size, high: size };
    if (dresser) {
      const own = dresser.toggle(this.part, cell, { track, knob }, shapes);
      shapes.height = this.heights.foot[at] ?? 0;
      return own;
    }
    // On a board, there's nobody who draws more than flat colors, also when the look has them.
    const isDead = isOff(cell, given);
    const { fill: empty, edge: own } = isDead ? look.off : isTurned && look.states ? look.on : look;
    const fill = isTurned && !isDead && !look.states ? look.pressed : empty;
    const { edge, line } = !isDead && isWrong(given) ? look.wrong : { edge: own, line: look.line };
    this.slab(cell, track, { place, fill, edge, line, round: SWITCH.high / 2 });
    shapes.box(knob, { place, fill: edge, round: size / 2 });
    shapes.height = this.heights.foot[at] ?? 0;
    return ink;
  }
  /** Its circle or tick square. */
  private sign(cell: Cell, ink: Color): Color {
    const { at, look, place, sign } = cell;
    const { x, y, high } = this.rectOf(at);
    const { shapes } = this.drawn;
    const { dresser } = this.pen;
    const size = sign === "radio" ? RADIO.size : TICK.size;
    const outer = { x: x + look.padX, y: y + (high - size) / 2, wide: size, high: size };
    if (dresser) {
      const own = dresser.sign(this.part, cell, outer, shapes);
      shapes.height = this.heights.foot[at] ?? 0;
      return own;
    }
    const given = this.part.given[at];
    const isTurned = isOn(cell, given);
    const isDead = isOff(cell, given);
    this.slab(
      cell,
      outer,
      flatSignPaint(look, place, sign, { isTurned, isDead, isBad: isWrong(given) }),
    );
    if (isTurned) {
      drawSignMark(shapes, outer, place, sign, isDead ? look.off.edge : look.on.edge);
    }
    shapes.height = this.heights.foot[at] ?? 0;
    return ink;
  }
}
function flatSignPaint(
  look: Cell["look"],
  place: number,
  sign: Cell["sign"],
  { isTurned, isDead, isBad }: { isTurned: boolean; isDead: boolean; isBad: boolean },
): Paint {
  const { fill: empty, edge: own } = isDead ? look.off : isTurned && look.states ? look.on : look;
  const fill = isTurned && !isDead && !look.states ? look.pressed : empty;
  const { edge, line } = !isDead && isBad ? look.wrong : { edge: own, line: look.line };
  return { place, fill, edge, line, round: sign === "radio" ? RADIO.size / 2 : TICK.round };
}
function drawSignMark(
  shapes: Shapes,
  outer: Rect,
  place: number,
  sign: Cell["sign"],
  mark: Color,
): void {
  if (sign === "radio") {
    const inset = (RADIO.size - RADIO.dot) / 2;
    const dot = { x: outer.x + inset, y: outer.y + inset, wide: RADIO.dot, high: RADIO.dot };
    shapes.box(dot, { place, fill: mark, round: RADIO.dot / 2 });
  } else {
    shapes.box(outer, { place, fill: 0, edge: mark, line: 2, isCheck: true });
  }
}
/** Where the sign stands at the end of a choice, a day or a time, when it's so wide in its letters. */
export function signAt(
  part: Part,
  { at, place, look: { padX, words } }: Cell,
  own: number,
): { readonly x: number; readonly y: number; readonly place: number } {
  const { x, y, wide, high } = rectOf(part, at);
  return {
    x: x + wide - padX - (SIGN.wide + own) / 2,
    y: y + (high - words.line) / 2,
    place,
  };
}
/** The round at the end of a color, in the `chosen` one. As long as that's nothing, one only sees its edge. */
export function putSwatch(
  part: Part,
  { at, place, look: { padX } }: Cell,
  { ink, chosen }: Readonly<Record<"ink" | "chosen", Color>>,
  shapes: Shapes,
): void {
  const { x, y, wide, high } = rectOf(part, at);
  const { size, edge } = SWATCH;
  const rect = { x: x + wide - padX - size, y: y + (high - size) / 2, wide: size, high: size };
  const paint = { fill: chosen, edge: faded(ink, edge), line: 1, round: size / 2 };
  shapes.box(rect, { place, ...paint });
}
/** The room around the knob of a switch. */
const KNOB = 3;
