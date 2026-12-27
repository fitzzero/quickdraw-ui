// Which boxes of a page hold more than there is room for. On a board, a page grows with what is in it. A window can't do
// that, so those have to scroll, also when nobody has drawn them that way.
import { join, partAt } from "#bones/address";
import type { Tree } from "#bones/tree";
import { type Cell, isBlock, isLifted, isScroller, type Page } from "#engine/page";

export interface Long {
  /** So much more room it would take until nothing sticks out, in pixels of the page. */
  readonly by: number;
  /** The addresses of the boxes that can scroll instead. */
  readonly all: readonly string[];
}
const NONE: Long = { by: 0, all: [] };
/** Closer than this, it's only how a browser rounds. */
const SAME = 0.5;
/** Nobody reads through a slot. With less than this share of the height, more has to scroll than only that box. */
const SLOT = 0.5;

/** A page as the browser has it right now, in the element that holds it. */
export class Room {
  private readonly tree: Tree;
  private readonly page: Page;
  private readonly root: HTMLElement;
  constructor(tree: Tree, page: Page, root: HTMLElement) {
    [this.tree, this.page, this.root] = [tree, page, root];
  }

  /** What doesn't fit into the page itself. */
  get below(): Long {
    const [page] = this.page.cells;
    return page ? this.longIn(page, this.rectOf(page)?.height ?? 0) : NONE;
  }
  /** The same for whatever lies on top of it. That never makes a page bigger. */
  get onTop(): readonly string[] {
    const { cells } = this.page;
    const tops = cells.filter((cell) => cell.up === 0 && isLifted(cell));
    return tops.flatMap((top) => this.longIn(top, this.rectOf(top)?.height ?? 0).all);
  }

  private longIn(cell: Cell, whole: number): Long {
    const { at, along, rows, holds, look } = cell;
    const rect = this.rectOf(cell);
    if (!rect || !holds || rows || isScroller(cell)) {
      return NONE;
    }
    const kids = this.page.cells.filter((kid) => kid.up === at && !isLifted(kid));
    if (along === 1) {
      const lowest = Math.max(rect.top, ...kids.map((kid) => this.lowestOf(kid)));
      const by = (lowest - rect.bottom) / this.scale + look.padY;
      if (lowest > rect.top && by > SAME) {
        return { by, all: [this.addressOf(cell)] };
      }
    }
    // The height of all others doesn't come from the window. They are as high as somebody has drawn them.
    const open = kids.filter((kid) =>
      along === 1 ? kid.box.rest === true : kid.sits[1] === "fill" && kid.size[1] < 0,
    );
    const long = open
      .map((kid) => ({ ...this.longIn(kid, whole), high: this.rectOf(kid)?.height ?? 0 }))
      .filter(({ by }) => by > 0);
    const by = Math.max(0, ...long.map((one) => one.by));
    const isSlot = along === 1 && long.some(({ high }) => high < whole * SLOT);
    return { by, all: isSlot ? [this.addressOf(cell)] : long.flatMap(({ all }) => all) };
  }
  private get scale(): number {
    const { root } = this;
    return root.getBoundingClientRect().height / (root.offsetHeight || 1) || 1;
  }
  private rectOf({ id, up }: Cell): DOMRect | undefined {
    const { root } = this;
    // The page itself never gets smaller than its padding. But that isn't the room that it has.
    const element = up < 0 ? root : root.querySelector(`.b${id}`);
    return element?.getClientRects().length ? element.getBoundingClientRect() : undefined;
  }
  private lowestOf(cell: Cell): number {
    const { bottom } = this.rectOf(cell) ?? { bottom: Number.NEGATIVE_INFINITY };
    // Each row of a list has the gap to the next one below it, also the last one.
    return isBlock(cell) ? bottom - cell.look.gap * this.scale : bottom;
  }
  /** Where a box is written. What is in a part that is used again stands in that part. */
  private addressOf({ within, box }: Cell): string {
    const around = this.page.cells[within];
    return around
      ? join(partAt(this.tree, this.addressOf(around), around.box), box.name)
      : this.page.screen;
  }
}
