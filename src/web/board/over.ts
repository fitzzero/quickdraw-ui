// What lies over the pages: what is selected, and what a hand is doing. It says where on the board, and
// all lines and letters are as large as on a board that nobody has zoomed.
import type { Point, Rect, Span } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import type { Composer } from "#engine/frame";
import type { Cell } from "#engine/page";
import type { Color, Letters } from "#skin/skin";
import { faded, type Ink, type Light } from "#web/board/ink";
import type { Paint } from "#web/board/paint";
import { clipOf, type Seen } from "#web/board/seen";
import type { Sheet } from "#web/board/sheets";
import type { Letters as LetterStore } from "#web/letters/letters";

type Clip = ReturnType<typeof clipOf>;
/** How far a thin line goes on beyond what it's about, and how long the two ends of a length are. */
const [BEYOND, END] = [14, 9];
/** What stands beside such a line: so much room it has on its patch, and so much there is up to the ends of the line. */
const [PAD, FREE] = [5, 6];

export interface Look {
  readonly edge?: Color;
  readonly fill?: Color;
  readonly line?: number;
  readonly round?: number;
  /** So far outside of it, in pixels of the window. */
  readonly out?: number;
}
/**
 * The pen for what lies on this box, or flat on the board without one. From the front, it's always the same one. From the side,
 * a box stands higher than the one around it, and so does whatever is drawn there. Two that are as high have the same pen.
 */
export type PenFor = (path?: string) => Over;

export class Over {
  readonly tint: Paint["tint"];
  readonly view: View;
  readonly pane: Pane;
  private readonly composer: Pick<Composer, "shapes" | "places">;
  private readonly store: LetterStore;
  private readonly ink: Ink;
  /** Where the window begins. */
  private readonly window: number;
  private readonly density: number;
  private readonly isZooming: boolean;
  private readonly clip: Clip;
  private readonly isAside: boolean;
  /**
   * Whatever lies above the board is nearer to the eye. On the flat board, that's the same as so many times larger, and
   * so many times further away from the point below the eye.
   */
  private readonly nearer: number;
  /** It has gone past the eye, so nobody sees it. */
  private readonly isGone: boolean;
  private readonly eye: Point;
  /** How much one sees of what stands on the edges of boxes. */
  private readonly labels: number;

  constructor(
    composer: Pick<Composer, "shapes" | "places">,
    { tint, density }: Paint,
    store: LetterStore,
    ink: Ink,
    { view, pane, isZooming, camera }: Pick<Seen, "view" | "pane" | "isZooming" | "camera">,
    /** So high above the board it lies, in pixels of the board. */
    height = 0,
  ) {
    [this.view, this.pane, this.tint, this.isZooming] = [view, pane, tint, isZooming];
    [this.composer, this.store, this.ink, this.density] = [composer, store, ink, density];
    this.clip = clipOf(pane, density);
    this.isAside = camera !== undefined;
    this.labels = camera?.labels ?? 1;
    const [x, y, above] = camera?.eye ?? [0, 0, 1];
    const up = height * view.zoom * (camera?.rise ?? 0);
    this.isGone = camera !== undefined && up > camera.most;
    this.nearer = this.isGone ? 1 : above / (above - up);
    this.eye = [(x + pane.wide / 2) * density, (y + pane.high / 2) * density];
    this.window = this.add(0, 0, density, this.clip, this.isAside);
  }
  private add(
    x: number,
    y: number,
    scale: number,
    clip: Clip,
    isMoving: boolean,
    much = 1,
  ): number {
    const { places } = this.composer;
    return this.isAside
      ? places.add(
          this.lifted(x, 0),
          this.lifted(y, 1),
          scale * this.nearer,
          clip,
          true,
          this.isGone ? 0 : much,
        )
      : places.add(x, y, scale, clip, isMoving, much);
  }
  private lifted(at: number, way: 0 | 1): number {
    return (at - this.eye[way]) * this.nearer + this.eye[way];
  }
  private liftedAll({ left, top, right, bottom, round }: Clip): Clip {
    return {
      ...{ left: this.lifted(left, 0), top: this.lifted(top, 1) },
      ...{ right: this.lifted(right, 0), bottom: this.lifted(bottom, 1), round },
    };
  }
  /** Something begins at this point of the board, and is so many times as large as it is there. One sees so much of it. */
  private placeAt(at: Point, by = 1, much = 1): number {
    const { clip, density, view, pane, isZooming } = this;
    const [x, y] = onPane(view, pane, at).map((size) =>
      isZooming ? size * density : Math.round(size * density),
    ) as [number, number];
    return this.add(x, y, view.zoom * by * density, clip, isZooming, much);
  }
  /** The same for what stands on an edge of a box of this page. */
  private onEdge({ at }: Sheet, cell: Cell): Cell {
    return { ...cell, place: this.placeAt(at, 1, this.labels) };
  }
  /** A box around something on the board. */
  box({ x, y, wide, high }: Rect, look: Look): void {
    const { zoom } = this.view;
    const [left, top] = onPane(this.view, this.pane, [x, y]);
    this.patch({ x: left, y: top, wide: wide * zoom, high: high * zoom }, look);
  }
  /** The same around something in the window. */
  patch({ x, y, wide, high }: Rect, look: Look): void {
    const { out = 0, edge = 0, fill = 0, line = 1.5, round = 8 } = look;
    const rect = { x: x - out, y: y - out, wide: wide + out * 2, high: high + out * 2 };
    const { composer, window: place } = this;
    composer.shapes.box(rect, { place, fill, edge, line: edge ? line : 0, round });
  }
  /** The edge of a box, or a cross in it, but only what lies in `seen`: the round corner of a line, or its head. */
  part(
    seen: Rect,
    rect: Rect,
    look: {
      readonly line: number;
      readonly edge: Color;
      readonly round?: number;
      readonly isCrossed?: boolean;
    },
  ): void {
    const { composer, density, isAside } = this;
    const [left, top] = [seen.x * density, seen.y * density];
    const [right, bottom] = [left + seen.wide * density, top + seen.high * density];
    const clip = { left, top, right, bottom, round: 0 };
    const place = this.add(0, 0, density, isAside ? this.liftedAll(clip) : clip, false);
    composer.shapes.box(rect, { ...look, place, fill: 0 });
  }
  /** Around what is below the mouse. */
  ring(rect: Rect, out: number): void {
    const { tint, view } = this;
    this.box(rect, { edge: faded(tint.ink, 0.35), line: 1, out, round: 8 * view.zoom + out });
  }
  /** A line across, or one down: a hand never draws it quite straight, but that's what it means. */
  line({ x, y, wide, high }: Rect, color: Color): void {
    const [a, b] = [
      onPane(this.view, this.pane, [x, y]),
      onPane(this.view, this.pane, [x + wide, y + high]),
    ];
    const isAcross = wide > high;
    const [middle, thick] = [isAcross ? (a[1] + b[1]) / 2 : (a[0] + b[0]) / 2, 2.5];
    const rect = isAcross
      ? { x: a[0], y: middle - thick / 2, wide: b[0] - a[0], high: thick }
      : { x: middle - thick / 2, y: a[1], wide: thick, high: b[1] - a[1] };
    this.composer.shapes.box(rect, { place: this.window, fill: color, round: thick / 2 });
  }
  /** Thin lines that say why something stands where it does, how far away the next one is, or how large it is. */
  spans(all: readonly Span[], color: Color): void {
    for (const [x, y, toX, toY, says] of all) {
      const from = onPane(this.view, this.pane, [x, y]);
      const to = onPane(this.view, this.pane, [toX, toY]);
      const isAcross = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]);
      this.thin(from, to, isAcross, says === undefined ? BEYOND : 0, color);
      if (says !== undefined) {
        this.thin(from, from, !isAcross, END / 2, color);
        this.thin(to, to, !isAcross, END / 2, color);
      }
      if (says) {
        this.beside(says, from, to, isAcross, color);
      }
    }
  }
  /** One pixel thick, and so much longer at both ends. On whole pixels of the screen, it's as sharp as the edge of a page. */
  thin(one: Point, two: Point, isAcross: boolean, more: number, fill: Color): void {
    const sharp = (at: number): number => Math.round(at * this.density) / this.density;
    const [across, down] = isAcross ? [more, 0] : [0, more];
    const [x, y] = [
      sharp(Math.min(one[0], two[0]) - across),
      sharp(Math.min(one[1], two[1]) - down),
    ];
    const wide = Math.max(1, sharp(Math.max(one[0], two[0]) + across - x));
    const high = Math.max(1, sharp(Math.max(one[1], two[1]) + down - y));
    this.patch({ x, y, wide, high }, { fill, round: 0 });
  }
  /** In the middle of such a line, or beside it where that is too short for the words. They stay in sight. */
  private beside(words: string, from: Point, to: Point, isAcross: boolean, fill: Color): void {
    const { ink, pane } = this;
    const letters = { ...ink.lettering.letters, size: 11, weight: 600, line: 16 };
    const [wide, high] = [this.wideOf(words, letters) + PAD * 2, letters.line];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const isShort = long < (isAcross ? wide : high) + FREE * 2;
    const [x, y] = [(from[0] + to[0] - wide) / 2, (from[1] + to[1] - high) / 2];
    const [left, top] = [
      isShort && !isAcross ? from[0] + END : x,
      isShort && isAcross ? from[1] + END : y,
    ];
    const [first, last] = [(pane.left ?? 0) + FREE, pane.wide - (pane.right ?? 0) - FREE];
    const rect = {
      ...{ x: Math.max(first, Math.min(left, last - wide)), wide },
      ...{ y: Math.max(FREE, Math.min(top, pane.high - pane.bottom - high)), high },
    };
    this.patch(rect, { fill, round: 4 });
    this.words(words, letters, [rect.x + PAD, rect.y], this.tint.raised);
  }
  /** Words that begin at this point of the window, always in this size. */
  words(words: string, letters: Letters, at: Point, ink: Color): void {
    const spot = { x: Math.round(at[0]), y: Math.round(at[1]), place: this.window };
    this.store.put({ words, letters, ink }, spot, this.composer.shapes);
  }
  /** Lines that stand at this point of the board, so many times as large as they are there. */
  onBoard(
    lines: readonly { readonly words: string }[],
    letters: Letters,
    at: Point,
    by: number,
  ): void {
    const place = this.placeAt(at, by);
    for (const [k, { words }] of lines.entries()) {
      const line = { words, letters, ink: this.tint.ink };
      this.store.put(line, { x: 0, y: k * letters.line, place }, this.composer.shapes);
    }
  }
  /** The name of a box once more, where a ring lies over it. */
  name(sheet: Sheet, cell: Cell): void {
    this.ink.name(sheet.glide.part, this.onEdge(sheet, cell), this.composer.shapes);
  }
  /** The word for one of the states of a box once more, in other colors. */
  light(sheet: Sheet, cell: Cell, light: Light): void {
    this.ink.light(sheet.glide.part, this.onEdge(sheet, cell), light, this.composer.shapes);
  }
  /** The small sign of a box that shows a part, darker than it is by itself. */
  sign(sheet: Sheet, cell: Cell): void {
    this.ink.sign(sheet.glide.part, this.onEdge(sheet, cell), this.composer.shapes);
  }
  wideOf(words: string, letters: Letters): number {
    return this.store.wideOf(words, letters);
  }
}
