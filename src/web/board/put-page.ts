// What a press would do beside all pages: a page, or a part of a back end. One sees its outline there before anybody has
// pressed.
import type { Point, Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import type { Act, Ghost, Over } from "#web/board/act";
import { addPage, nextAround, showPage } from "#web/board/add-page";
import type { Sheet } from "#web/board/sheets";
import { PageSnapping, type Reach } from "#web/board/snap-page";
import type { Surface } from "#web/board/surface";

export class PutPage implements Act {
  readonly cursor = "crosshair";
  readonly ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly thing: Thing;
  private readonly onMade: (page: string) => void;
  private readonly snapping: PageSnapping;
  private rect: Rect | undefined;

  constructor(surface: Surface, thing: Thing, onMade: PutPage["onMade"], reach?: Reach) {
    [this.surface, this.thing, this.onMade] = [surface, thing, onMade];
    this.snapping = new PageSnapping(surface, reach);
  }
  get isBusy(): boolean {
    return this.snapping.isStale;
  }
  isOn(sheet: Sheet | undefined): boolean {
    return sheet === undefined;
  }
  move(at: Point): void {
    const { surface, thing, snapping } = this;
    snapping.listen();
    this.rect = snapping.put(nextAround(surface, at, thing), "pressed").rect;
  }
  /** Somebody has pressed right there. */
  end(): void {
    const page = this.rect && addPage(this.surface, this.rect, this.thing);
    if (page !== undefined) {
      this.onMade(page);
    }
  }
  show(over: Over): void {
    if (this.rect) {
      showPage(over, this.rect);
      this.snapping.show(over);
    }
  }
}
