// A pull of a page: it clicks into the lines of the pages around it.
import { type Around, type How, PagePull, type Placed } from "#board/page-pull";
import type { Rect, Way } from "#board/rect";
import { rectOn } from "#web/board/sheets";
import { type Reach, Snapping } from "#web/board/snapping";

export type { Reach };
/** A part of a back end can be less wide than a page. */
const LEAST_PART = 120;

export class PageSnapping extends Snapping {
  private readonly page = new PagePull();
  /** The right edge of a part that is only being drawn. */
  private readonly edge = new PagePull();

  /** Where a page goes that the hand has here. `but` is its name, if it's there already. */
  put(raw: Rect, how: How, but?: string): Placed {
    const put = this.page.put(raw, this.around(but), how);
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
    const put = this.page.stretch(raw, ways, this.around(but));
    this.click([put]);
    return put.rect;
  }
  private around(but?: string): Around {
    const { surface, most: reach } = this;
    const { view, pane } = surface;
    const pages = surface.sheets.all
      .filter(({ name }) => name !== but)
      .map((sheet) => ({ name: sheet.name, ...rectOn(sheet) }));
    return { pages, taken: surface.takenBut(but), view, pane, reach };
  }
}
