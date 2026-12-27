// One picture of the board: its ground, the pages that can be seen, and what a hand is doing over them.
import { Dots } from "#web/board/dots";
import { Ink } from "#web/board/ink";
import { manyBehind } from "#web/board/many";
import { Over } from "#web/board/over";
import type { Paint } from "#web/board/paint";
import { clipOf, type Seen } from "#web/board/seen";
import { Spread } from "#web/board/spread";
import { Letters } from "#web/letters/letters";
import type { BoardPainter } from "#web/letters/painter";

export class Painting {
  readonly letters: Letters;
  private readonly ink: Ink;
  private readonly spread = new Spread();
  private readonly dots = new Dots();
  private readonly paint: Paint;

  constructor(paint: Paint) {
    this.paint = paint;
    this.letters = new Letters(paint.gauge, paint.density);
    this.ink = new Ink(paint.ruler, this.letters, paint.skin);
    this.ink.behind = manyBehind(this.ink);
  }

  draw(painter: BoardPainter, seen: Seen, over: (over: Over) => void): void {
    const { spread, dots, paint, letters, ink } = this;
    const { composer } = spread;
    const { view, pane, sheets, isZooming, goal } = seen;
    if (ink.setZoom(view.zoom, isZooming, goal)) {
      for (const { drawn } of sheets) {
        drawn.moves = -1;
      }
    }
    const { density, tint } = paint;
    composer.clear();
    const { x, y, by } = dots.layOut(view, pane, tint.dots);
    const clip = clipOf(pane, density);
    const place = composer.places.add(x * density, y * density, by * density, clip, true);
    const layers = [{ shapes: dots.shapes, place }, ...spread.layOut(seen, paint, ink)];
    // Only this is written anew for each picture.
    over(new Over(composer, paint, letters, ink, seen));
    const { shapes, places } = composer;
    const [wide, high] = [Math.round(pane.wide * density), Math.round(pane.high * density)];
    painter.paint({ layers, shapes, places, wide, high, ground: tint.ground });
  }
  close(): void {
    this.letters.close();
  }
}
