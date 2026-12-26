// One picture of the board: its ground, the pages that can be seen, and what a hand is doing over them.
import { Dots } from "#web/board/dots";
import { Ink } from "#web/board/ink";
import { Over } from "#web/board/over";
import type { Paint } from "#web/board/paint";
import { clipOf, type Seen, Spread } from "#web/board/spread";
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
  }

  draw(painter: BoardPainter, seen: Seen, over: (over: Over) => void): void {
    const { spread, dots, paint, letters, ink } = this;
    const { composer } = spread;
    const { view, pane, sheets, isZooming } = seen;
    if ((!isZooming || !ink.hasZoom) && ink.setZoom(view.zoom)) {
      for (const { drawn } of sheets) {
        drawn.moves = -1;
      }
    }
    const { density, tint } = paint;
    // New letters can push out older ones that this picture has used already. Then it starts again.
    for (let round = 0; round < 3; round++) {
      composer.clear();
      const [x, y] = dots.layOut(view, pane, tint.dots);
      const clip = clipOf(pane, density);
      const place = composer.places.add(x * density, y * density, density, clip, true);
      composer.shapes.copy(dots.shapes, 0, dots.shapes.count, place);
      spread.add(seen, paint, ink);
      letters.oldest = letters.next;
      over(new Over(composer, paint, letters, ink, seen));
      if (Math.min(spread.oldest, letters.oldest) >= letters.gone) {
        break;
      }
    }
    const { shapes, places } = composer;
    const [wide, high] = [Math.round(pane.wide * density), Math.round(pane.high * density)];
    painter.paint({ shapes, places, wide, high, ground: tint.ground });
  }
  close(): void {
    this.letters.close();
  }
}
