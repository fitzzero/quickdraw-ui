// What a press would do beside all pages: a page, or a part of a back end. One sees its outline there before anybody has
// pressed.
import type { Point, Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import type { Act, Ghost, Over } from "#web/board/act";
import { addPage, nextAround, showPage } from "#web/board/add-page";
import type { Sheet } from "#web/board/sheets";
import { PageSnapping, type Reach } from "#web/board/snap-page";
import type { Surface } from "#web/board/surface";

/** What such a press makes. */
export interface Pressing {
  /** A part of a back end. Without one, it's a page. */
  readonly thing: Thing;
  /** The tool is only for that. With any other one, a press on a page means something in there. */
  readonly isAnywhere: boolean;
  readonly onMade: (page: string) => void;
}
export class PutPage implements Act {
  readonly cursor = "crosshair";
  readonly ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly pressing: Pressing;
  private readonly snapping: PageSnapping;
  private rect: Rect | undefined;

  constructor(surface: Surface, pressing: Pressing, reach?: Reach) {
    [this.surface, this.pressing] = [surface, pressing];
    this.snapping = new PageSnapping(surface, reach, []);
  }
  get isBusy(): boolean {
    return this.snapping.isStale;
  }
  isOn(sheet: Sheet | undefined): boolean {
    return sheet === undefined || this.pressing.isAnywhere;
  }
  move(at: Point): void {
    const { surface, pressing, snapping } = this;
    snapping.listen();
    this.rect = snapping.put(nextAround(surface, at, pressing.thing), "pressed").rect;
  }
  /** Somebody has pressed right there. */
  end(): void {
    const { rect, surface, pressing } = this;
    const page = rect && addPage(surface, rect, pressing.thing);
    if (page !== undefined) {
      pressing.onMade(page);
    }
  }
  show(over: Over): void {
    if (this.rect) {
      showPage(over, this.rect);
      this.snapping.show(over);
    }
  }
}
