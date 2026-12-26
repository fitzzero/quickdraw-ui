// What the engine draws of a page. It lays the page out by itself, makes shapes of it, and puts those that
// can be seen into a frame. What stayed the same is copied.
import type { Skin } from "#skin/skin";
import { Composer, type Scene } from "#engine/frame";
import type { Part } from "#engine/given";
import { layOut, layOutRow } from "#engine/layout";
import { type Drawn, drawPart, newDrawn, type Pen } from "#engine/part";
import type { WebPainter } from "#web/painter";
import { newPen } from "#web/pen";
import { Pictures } from "#web/pictures";
import { newRuler, type WebRuler } from "#web/ruler";
import type { Spot, Twin } from "#web/twin";

export class Picture implements Scene {
  private readonly twin: Twin;
  private readonly skin: Skin;
  private readonly scale: number;
  private readonly ruler: WebRuler;
  private readonly pictures: Pictures;
  private readonly pen: Pen;
  private readonly composer = new Composer(this);
  private readonly drawn = new WeakMap<Part, Drawn>();
  private held: Spot | undefined;
  private isLaidOut = false;
  /** How often the page was laid out. And for the rows of long lists, when each of them was. */
  private turn = 0;
  private readonly turns = new WeakMap<Part, number>();
  /** The number of the oldest picture of letters in this frame. */
  private oldest = 0;

  constructor(twin: Twin, skin: Skin, density: number) {
    this.twin = twin;
    this.skin = skin;
    this.scale = density * twin.zoom;
    this.ruler = newRuler(twin);
    this.pictures = new Pictures(twin.root, density, twin.zoom);
    this.pen = newPen(twin, this.ruler, this.pictures, skin);
  }
  /** Something in this part looks different now. */
  change(part: Part): void {
    const drawn = this.drawn.get(part);
    if (drawn) {
      drawn.moves = -1;
    }
  }
  /** Boxes may have another size now, or stand elsewhere. */
  move(): void {
    this.isLaidOut = false;
  }
  /** Somebody holds down this box, or none. Says whether that's another one than before. */
  hold(spot: Spot | undefined): boolean {
    const { held } = this;
    if (held?.part === spot?.part && held?.at === spot?.at) {
      return false;
    }
    this.held = spot;
    for (const one of [held, spot]) {
      if (one) {
        this.change(one.part);
      }
    }
    return true;
  }

  draw(painter: WebPainter, wide: number, high: number): void {
    const { twin, scale, composer, pictures, skin } = this;
    if (!this.isLaidOut) {
      layOut(twin.part, this.ruler, { wide, high });
      this.isLaidOut = true;
      this.turn++;
    }
    const size = { wide: Math.round(wide * scale), high: Math.round(high * scale) };
    const clip = { left: 0, top: 0, right: size.wide, bottom: size.high, round: 0 };
    // New letters can push out older ones that this frame has used already. Then it starts again.
    for (let round = 0; round < 3; round++) {
      composer.clear();
      this.oldest = Number.POSITIVE_INFINITY;
      composer.add(twin.part, { x: 0, y: 0, scale, clip });
      if (this.oldest >= pictures.gone) {
        break;
      }
    }
    const { shapes, places } = composer;
    painter.take(pictures.store, pictures.fresh);
    painter.paint({ shapes, places, ...size, ground: skin.paper.ground });
  }
  close(): void {
    this.pictures.close();
  }

  // --- what the composer asks

  drawnOf(part: Part): Drawn {
    const { drawn, pen, held, skin } = this;
    const now = drawn.get(part) ?? newDrawn();
    drawn.set(part, now);
    if (now.moves !== part.moves || now.since < pen.gone()) {
      drawPart(part, skin.paper, pen, now, held?.part === part ? held.at : -1);
    }
    this.oldest = Math.min(this.oldest, now.since);
    return now;
  }
  rowsOf(part: Part, at: number): readonly Part[] {
    const list = this.twin.listAt(part, at);
    if (!list?.isLong) {
      return list?.rows ?? [];
    }
    for (const row of list.seen) {
      if (this.turns.get(row) !== this.turn) {
        this.turns.set(row, this.turn);
        layOutRow(row, this.ruler, part, at);
      }
    }
    return list.seen;
  }
  scrolledTo(part: Part, at: number): number {
    return this.twin.scrolledTo(part, at);
  }
}
