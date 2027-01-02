// One picture of the board: its ground, the pages that can be seen, and what a hand is doing over them.
import { Dots } from "#web/board/dots";
import { Ink } from "#web/board/ink";
import { manyBehind } from "#web/board/many";
import { Over } from "#web/board/over";
import type { Paint } from "#web/board/paint";
import { PaintingAside } from "#web/board/painting-aside";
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
  private readonly aside: PaintingAside;

  constructor(paint: Paint) {
    this.paint = paint;
    this.letters = new Letters(paint.gauge, paint.density);
    this.ink = new Ink(paint.ruler, this.letters, paint.skin);
    this.ink.behind = manyBehind(this.ink);
    const { spread, dots, letters, ink } = this;
    const { places } = spread.composer;
    this.aside = new PaintingAside({
      ...{ spread, dots },
      layPages: (seen) => spread.layOut(seen, paint, ink),
      over: (shapes, seen, height) =>
        new Over({ shapes, places }, paint, letters, ink, seen, height),
    });
  }

  /** One moment later. Says whether the light around a hand is still on its way. */
  step(...now: Parameters<Dots["glow"]["step"]>): boolean {
    return this.dots.glow.step(...now);
  }
  draw(painter: BoardPainter, seen: Seen, over: (over: Over) => void): void {
    const { spread, dots, paint, letters, ink } = this;
    const { composer } = spread;
    const { view, pane } = seen;
    this.begin(seen);
    const { density, tint } = paint;
    const { x, y, all } = dots.layOut(view, pane, tint);
    const clip = clipOf(pane, density);
    const place = composer.places.add(x * density, y * density, density, clip, true);
    const layers = [
      ...all.map((shapes) => ({ shapes, place })),
      ...spread.layOut(seen, paint, ink),
    ];
    // Only this is written anew for each picture.
    over(new Over(composer, paint, letters, ink, seen));
    const { shapes, places } = composer;
    const [wide, high] = [Math.round(pane.wide * density), Math.round(pane.high * density)];
    painter.paint({ layers, shapes, places, wide, high, ground: tint.ground });
  }
  drawAside(
    painter: BoardPainter,
    seen: Seen,
    camera: NonNullable<Seen["camera"]>,
    mark: Parameters<PaintingAside["layOut"]>[3],
  ): void {
    const { paint, spread, aside } = this;
    const { density, tint } = paint;
    this.begin(seen);
    const { shapes, places } = spread.composer;
    const frame = aside.layOut(seen, camera, paint, mark);
    const [wide, high] = [seen.pane.wide, seen.pane.high].map((size) =>
      Math.round(size * density),
    ) as [number, number];
    painter.paint({ ...frame, shapes, places, wide, high, ground: tint.ground });
  }
  private begin({ view, isZooming, goal, sheets, share = 1, isWalk = false }: Seen): void {
    const { ink } = this;
    const isOther = isWalk !== ink.isWalk;
    ink.isWalk = isWalk;
    if (ink.setZoom(view.zoom / share, isZooming, goal && goal / share) || isOther) {
      for (const { drawn, picture } of sheets) {
        // The names of boxes are as large from everywhere. A picture of a part has none, so it stays as it is.
        drawn.moves = picture ? drawn.moves : -1;
      }
    }
    this.spread.composer.clear();
  }
  close(): void {
    this.letters.close();
  }
}
