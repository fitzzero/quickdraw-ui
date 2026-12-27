// What a press would do beside all pages: a page, or a part of a back end. One sees its outline there before anybody has
// pressed.
import type { Point, Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import type { Act, Ghost } from "#web/board/act";
import { addPage, placeOfNext, showPage } from "#web/board/add-page";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export class PutPage implements Act {
  readonly cursor = "crosshair";
  readonly ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly thing: Thing;
  private readonly onMade: (page: string) => void;
  private rect: Rect | undefined;

  constructor(surface: Surface, thing: Thing, onMade: PutPage["onMade"]) {
    [this.surface, this.thing, this.onMade] = [surface, thing, onMade];
  }
  isOn(sheet: Sheet | undefined): boolean {
    return sheet === undefined;
  }
  move(at: Point): void {
    this.rect = placeOfNext(this.surface, at, this.thing);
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
    }
  }
}
