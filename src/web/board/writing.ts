// The letters of a board for one zoom. A browser makes their pictures for the size that they have on the
// screen, so after zooming there are new ones.
import type { Pane } from "#board/view";
import { Ink } from "#web/board/ink";
import type { Paint } from "#web/board/paint";
import { Pictures } from "#web/pictures";

export class Writing {
  readonly zoom: number;
  readonly pictures: Pictures;
  readonly ink: Ink;
  constructor(paint: Paint, { wide, high }: Pick<Pane, "wide" | "high">, zoom: number) {
    const { gauge, density, ruler, skin } = paint;
    // As large as what one sees of the board. So there's room for all letters of a full window.
    gauge.style.width = `${wide / zoom}px`;
    gauge.style.height = `${high / zoom}px`;
    // Letters are measured in there as they are seen, so it has to be as small as the board itself.
    gauge.style.transform = `scale(${zoom})`;
    this.zoom = zoom;
    this.pictures = new Pictures(gauge, density, zoom);
    this.ink = new Ink(ruler, this.pictures, skin, zoom, density);
  }
  /** A phone has little memory for canvases, and doesn't take it back soon by itself. */
  close(): void {
    this.pictures.close();
    this.pictures.store.width = 0;
  }
}
