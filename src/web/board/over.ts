// What lies over the pages: what is selected, and what a hand is doing. It says where on the board, and
// all lines and letters are as large as on a board that nobody has zoomed.
import type { Point, Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import type { Composer } from "#engine/frame";
import type { Color, Letters } from "#skin/skin";
import type { Tint } from "#web/board/tint";
import type { Paint } from "#web/board/paint";
import type { Writing } from "#web/board/writing";

export interface Look {
  readonly edge?: Color;
  readonly fill?: Color;
  readonly line?: number;
  readonly round?: number;
  /** So far outside of it, in pixels of the window. */
  readonly out?: number;
}
export class Over {
  readonly tint: Tint;
  readonly view: View;
  readonly pane: Pane;
  private readonly composer: Composer;
  private readonly writing: Writing;
  private readonly places: readonly [boxes: number, letters: number];

  constructor(
    composer: Composer,
    { tint, density }: Paint,
    writing: Writing,
    { view, pane }: { readonly view: View; readonly pane: Pane },
  ) {
    [this.view, this.pane, this.tint] = [view, pane, tint];
    [this.composer, this.writing] = [composer, writing];
    const [right, bottom] = [pane.wide * density, pane.high * density];
    const clip = { left: 0, top: 0, right, bottom, round: 0 };
    this.places = [
      composer.places.add(0, 0, density, clip),
      composer.places.add(0, 0, density * writing.zoom, clip),
    ];
  }
  /** A box around something on the board. */
  box({ x, y, wide, high }: Rect, look: Look): void {
    const { zoom } = this.view;
    const { out = 0, edge = 0, fill = 0, line = 1.5, round = 8 } = look;
    const [left, top] = onPane(this.view, this.pane, [x, y]);
    const rect = {
      ...{ x: left - out, y: top - out },
      ...{ wide: wide * zoom + out * 2, high: high * zoom + out * 2 },
    };
    const [place] = this.places;
    this.composer.shapes.box(rect, { place, fill, edge, line: edge ? line : 0, round });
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
    this.composer.shapes.box(rect, { place: this.places[0], fill: color, round: thick / 2 });
  }
  /** A few words at the lower end of something, on a patch of their own. */
  says(words: string, { x, y, wide, high }: Rect): void {
    const [right, bottom] = onPane(this.view, this.pane, [x + wide, y + high]);
    const letters = { ...this.writing.ink.lettering.letters, size: 12, weight: 600, line: 20 };
    const own = this.wideOf(words, letters) + 12;
    const at: Point = [
      Math.min(right + 6, this.pane.wide - own - 6),
      Math.min(bottom + 6, this.pane.high - 26),
    ];
    const rect = { x: at[0], y: at[1], wide: own, high: 20 };
    this.composer.shapes.box(rect, { place: this.places[0], fill: this.tint.hand, round: 5 });
    this.words(words, letters, [at[0] + 6, at[1]], this.tint.raised);
  }
  /** Words that begin at this point of the window, always in this size. */
  words(words: string, letters: Letters, at: Point, ink: Color): void {
    const { composer, places } = this;
    const { zoom, pictures } = this.writing;
    const own = { ...letters, size: letters.size / zoom, line: letters.line / zoom };
    const spot = { x: Math.round(at[0]) / zoom, y: Math.round(at[1]) / zoom, place: places[1] };
    pictures.put({ words, letters: own, ink }, spot, composer.shapes);
  }
  wideOf(words: string, letters: Letters): number {
    return this.writing.pictures.wideOf(words, letters);
  }
}
