// One picture of the board: its ground, the pages that can be seen, and what a hand is doing over them.
import { Dots } from "#web/board/dots";
import { Over } from "#web/board/over";
import { clipOf, type Seen, Spread } from "#web/board/spread";
import type { Paint } from "#web/board/paint";
import { Writing } from "#web/board/writing";
import type { WebPainter } from "#web/painter";

export class Painting {
  private readonly spread = new Spread();
  private readonly dots = new Dots();
  private readonly paint: Paint;
  private writing: Writing | undefined;
  constructor(paint: Paint) {
    this.paint = paint;
  }
  /** Letters keep their pictures while somebody zooms, and get new ones after that. */
  private writingFor({ view, pane, keepsLetters, sheets }: Seen): Writing {
    const { writing } = this;
    if (writing && (keepsLetters || writing.zoom === view.zoom)) {
      return writing;
    }
    writing?.close();
    for (const { drawn } of sheets) {
      drawn.moves = -1;
    }
    this.writing = new Writing(this.paint, pane, view.zoom);
    return this.writing;
  }

  draw(painter: WebPainter, seen: Seen, over: (over: Over) => void): Writing {
    const { spread, dots, paint } = this;
    const { composer } = spread;
    const { view, pane } = seen;
    const writing = this.writingFor(seen);
    const { pictures } = writing;
    const { density, tint } = paint;
    // New letters can push out older ones that this picture has used already. Then it starts again.
    for (let round = 0; round < 3; round++) {
      composer.clear();
      const [x, y] = dots.layOut(view, pane, tint.dots);
      const clip = clipOf(pane, density);
      const place = composer.places.add(x * density, y * density, density, clip, true);
      composer.shapes.copy(dots.shapes, 0, dots.shapes.count, place);
      spread.add(seen, paint, writing);
      pictures.oldest = pictures.next;
      over(new Over(composer, paint, writing, seen));
      if (Math.min(spread.oldest, pictures.oldest) >= pictures.gone) {
        break;
      }
    }
    const { shapes, places } = composer;
    const [wide, high] = [Math.round(pane.wide * density), Math.round(pane.high * density)];
    painter.take(pictures.store, pictures.fresh);
    painter.paint({ shapes, places, wide, high, ground: tint.ground });
    return writing;
  }
  close(): void {
    this.writing?.close();
  }
}
