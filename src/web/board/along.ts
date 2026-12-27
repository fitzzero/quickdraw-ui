// Draws beside a row and beside a column with the same words: how far along it, and how far across. All of that is in pixels
// of the window, so it's always as thin, whatever the zoom is.
import { between, type Point, type Rect, type Way } from "#board/rect";
import type { Color, Letters } from "#skin/skin";
import type { Over } from "#web/board/over";

/** So far a spring goes to both sides of its line, and so far the marks at the ends of a line do. */
const [HIGH, END] = [2, 2];
/** A spring has few waves. The further it's stretched, the longer they are. So a long one is as quiet as a short one. */
const wavesOf = (long: number): number => Math.round(Math.min(7, 2 + long / 60));
/** It begins and ends with a piece that is straight. */
const flatOf = (long: number): number => Math.min(10, long / 8);
/** So long and so wide is the head of an arrow. */
const HEAD = [4, 3] as const;
/** A slanted stroke is a box with a cross. So far that goes on beyond it, and all that one sees of it is the stroke. */
const [BEFORE, BEHIND] = [600, 90];
const DIGITS = { size: 9.5, line: 12, weight: 600 };
const WORDS = { size: 11, line: 16, weight: 600 };
/** The room beside them on their patch. */
const [NARROW, WIDE] = [3, 6];

export class Along {
  private readonly over: Over;
  private readonly way: Way;
  constructor(over: Over, way: Way) {
    [this.over, this.way] = [over, way];
  }
  private at(along: number, across: number): Point {
    return this.way === 0 ? [along, across] : [across, along];
  }
  private rect(from: Point, to: Point): Rect {
    return between(this.at(...from), this.at(...to));
  }
  fill([from, to]: Point, [top, bottom]: Point, fill: Color, round = 0): void {
    this.over.patch(this.rect([from, top], [to, bottom]), { fill, round });
  }
  line([from, to]: Point, across: number, color: Color): void {
    this.over.thin(this.at(from, across), this.at(to, across), this.way === 0, 0, color);
  }
  /** The same with a mark at each end. */
  length([from, to]: Point, across: number, color: Color): void {
    this.line([from, to], across, color);
    this.ends([from, to], across, color);
  }
  private ends([from, to]: Point, across: number, color: Color): void {
    for (const at of [from, to - 1]) {
      const [top, bottom] = [this.at(at, across - END), this.at(at, across + END + 1)];
      this.over.thin(top, bottom, this.way !== 0, 0, color);
    }
  }
  /** Whatever takes the rest is a spring. Between two marks it begins straight, and in a ring there are none. */
  spring(
    [from, to]: Point,
    across: number,
    color: Color,
    { line = 1, isInRing = false } = {},
  ): void {
    const flat = isInRing ? 0 : flatOf(to - from);
    if (!isInRing) {
      this.ends([from, to], across, color);
      this.line([from, from + flat], across, color);
      this.line([to - flat, to], across, color);
    }
    const middle = isInRing ? across : Math.round(across) + 0.5;
    const count = wavesOf(to - from) * 2;
    const half = (to - from - flat * 2) / count;
    let last: Point = [from + flat, middle];
    for (let k = 0; k <= count; k++) {
      const next: Point =
        k === count
          ? [to - flat, middle]
          : [from + flat + half * (k + 0.5), middle + (k % 2 === 0 ? -HIGH : HIGH)];
      this.stroke(last, next, line, color);
      last = next;
    }
  }
  /** Room that nobody takes. */
  arrow([from, to]: Point, across: number, color: Color): void {
    this.line([from, to], across, color);
    const middle = Math.round(across) + 0.5;
    const [long, wide] = HEAD;
    for (const [tip, back] of [
      [from, from + long],
      [to, to - long],
    ] as const) {
      this.stroke([tip, middle], [back, middle - wide], 1, color);
      this.stroke([tip, middle], [back, middle + wide], 1, color);
    }
  }
  private stroke(from: Point, to: Point, line: number, edge: Color): void {
    const [a, b] = from[0] < to[0] ? [from, to] : [to, from];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const on = ([x, y]: Point, far: number): Point => [
      x + ((b[0] - a[0]) / long) * far,
      y + ((b[1] - a[1]) / long) * far,
    ];
    const [top, bottom] = [Math.min(a[1], b[1]) - line, Math.max(a[1], b[1]) + line];
    const box = this.rect(on(a, -BEFORE), on(b, BEHIND));
    this.over.part(this.rect([a[0], top], [b[0], bottom]), box, { line, edge, isCrossed: true });
  }

  /** How long the patch of a number is along this way. */
  longOf(says: string, letters: Letters): number {
    return this.way === 0 ? this.wideOf(says, letters) : DIGITS.line - 3;
  }
  private wideOf(says: string, letters: Letters): number {
    return this.over.wideOf(says, { ...letters, ...DIGITS }) + NARROW * 2;
  }
  /** It stands in the line, as a name stands in an edge. Across, it doesn't go beyond `most`. */
  number(
    says: string,
    [along, across]: Point,
    letters: Letters,
    { ink, ground, most }: { readonly ink: Color; readonly ground: Color; readonly most: number },
  ): void {
    const wide = this.wideOf(says, letters);
    const [middle, y] = this.at(along, across);
    const x = this.way === 0 ? middle : Math.min(middle, most - wide / 2 + NARROW);
    const high = DIGITS.line - 4;
    this.over.patch({ x: x - wide / 2, y: y - high / 2, wide, high }, { fill: ground, round: 2 });
    const own = { ...letters, ...DIGITS };
    this.over.words(says, own, [x - wide / 2 + NARROW, y - DIGITS.line / 2], ink);
  }
  /** Words on a patch of their own, right behind this place across. */
  tag(says: string, [along, across]: Point, letters: Letters, fill: Color, ink: Color): void {
    const own = { ...letters, ...WORDS };
    const [wide, high] = [this.over.wideOf(says, own) + WIDE * 2, WORDS.line + 2];
    const { pane } = this.over;
    const [x, y] = this.way === 0 ? [along - wide / 2, across] : [across, along - high / 2];
    const rect = {
      ...{ x: Math.max(WIDE, Math.min(x, pane.wide - wide - WIDE)), wide },
      ...{ y: Math.max(WIDE, Math.min(y, pane.high - high - WIDE)), high },
    };
    this.over.patch(rect, { fill, round: 5 });
    this.over.words(says, own, [rect.x + WIDE, rect.y + 1], ink);
  }
}
