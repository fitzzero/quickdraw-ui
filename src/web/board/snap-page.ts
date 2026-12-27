// A pull of a page: it clicks into the lines of the pages around it.
import { type Around, type How, PagePull, type Placed } from "#board/page-pull";
import type { Rect, Way } from "#board/rect";
import type { Going } from "#board/view";
import { takenBut } from "#web/board/lying";
import { rectOn } from "#web/board/sheets";
import { type Reach, Snapping } from "#web/board/snapping";

export type { Reach };
const NONE: ReadonlySet<string> = new Set();
/** A part of a back end can be less wide than a page. */
const LEAST_PART = 120;

export class PageSnapping extends Snapping {
  private readonly page = new PagePull();
  /** The right edge of a part that is only being drawn. */
  private readonly edge = new PagePull();
  /** So many strokes there were at the last move. */
  private strokes = this.surface.copy.n;

  override listen(): void {
    super.listen();
    this.strokes = this.surface.copy.n;
  }
  /** Somebody else can put a page where there was room, or take one away, also while the hand rests. */
  override get isStale(): boolean {
    return super.isStale || this.strokes !== this.surface.copy.n;
  }

  /**
   * Where a page goes that the hand has here. `but` is its name, if it's there already. Of several that go together, `but`
   * has all names, and `parts` where each of them lies from the corner of `raw` on.
   */
  put(raw: Rect, how: How, but?: ReadonlySet<string>, parts?: readonly Going[]): Placed {
    const put = this.page.put(raw, { ...this.around(but), parts }, how);
    this.click([put]);
    return put;
  }
  /** The same for a new part of a back end. It begins where the hand went down, and it's as wide as somebody pulls it. */
  draw(raw: Rect): Rect {
    const put = this.page.put(raw, this.around(), "drawn");
    const wide = { ...put.rect, wide: raw.x + raw.wide - put.rect.x };
    const stretched = this.edge.stretch(wide, [0], this.around(), LEAST_PART);
    this.click([put, stretched]);
    return stretched.rect;
  }
  /** How large a page gets. */
  stretch(raw: Rect, ways: readonly Way[], but: string): Rect {
    const put = this.page.stretch(raw, ways, this.around(new Set([but])));
    this.click([put]);
    return put.rect;
  }
  private around(but: ReadonlySet<string> = NONE): Around {
    const { surface, most: reach } = this;
    const { view, pane } = surface;
    const pages = surface.sheets.all
      .filter(({ name }) => !but.has(name))
      .map((sheet) => ({ name: sheet.name, ...rectOn(sheet) }));
    return { pages, taken: takenBut(surface, but), view, pane, reach };
  }
}
