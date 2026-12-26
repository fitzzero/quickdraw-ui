// The page as elements. It's there first, and it is the page until the engine can draw. From then on
// it lies on top of the picture, see-through, and the browser does with it what browsers do best:
// focus, typing, marking, finding, scrolling, and telling a screen reader what is there.
import { newPart, type Part, rowsOf, take } from "#engine/given";
import type { Cell, Page } from "#engine/page";
import { pageHtml, rowHtml } from "#twin/html";

type Rows = ReadonlyMap<number, readonly Part[]>;
const NONE: Rows = new Map();

/** A box, by the part that it's in and its number there. */
export interface Spot {
  readonly part: Part;
  readonly at: number;
}
export class Twin {
  readonly root: HTMLElement;
  readonly page: Page;
  /** The page with what code gave to it. */
  readonly part: Part;
  /** The rows of each list, by the number of its box. A row can have lists of its own. */
  private readonly lists = new Map<Part, Rows>();
  private readonly elements = new Map<Part, readonly HTMLElement[]>();
  private readonly boxes = new WeakMap<Element, Spot>();

  /**
   * How much bigger the page is on the screen than it says itself. It's 1, unless a page around it
   * makes it smaller.
   */
  zoom = 1;

  /** Takes over the page that is in there already, as a build may have written it, or writes it. */
  constructor(root: HTMLElement, page: Page, values: unknown) {
    this.root = root;
    this.page = page;
    this.part = newPart(page);
    this.fill(this.part, values);
    if (!this.join(this.part, this.main)) {
      // There was none, or one that an older build wrote.
      this.main?.remove();
      root.insertAdjacentHTML("beforeend", pageHtml(page, this.part, this.rowsHtml));
      this.join(this.part, this.main);
    }
  }
  /** The element of the whole page. */
  private get main(): Element | null {
    return this.root.querySelector(`:scope > .b${this.page.cells[0]?.id}`);
  }

  /** The page and every row in it. */
  get parts(): Iterable<Part> {
    return this.elements.keys();
  }
  rowsAt(part: Part, at: number): readonly Part[] {
    return this.lists.get(part)?.get(at) ?? [];
  }
  boxAt(element: Element | null): Spot | undefined {
    return element ? this.boxes.get(element) : undefined;
  }
  elementAt(part: Part, at: number): HTMLElement {
    return this.elements.get(part)?.[at] as HTMLElement;
  }
  /** What scrolls stands one step inside of its box. */
  scrollerAt(part: Part, at: number): HTMLElement {
    return this.elementAt(part, at).firstElementChild as HTMLElement;
  }
  /** The element that takes the typing. Where a field shares the rest, it stands one step further in. */
  fieldAt(part: Part, at: number): HTMLInputElement {
    const element = this.elementAt(part, at);
    return (element.firstElementChild ?? element) as HTMLInputElement;
  }
  private fill(part: Part, values: unknown): void {
    take(part, values);
    const lists = new Map<number, readonly Part[]>();
    for (const cell of part.list.cells) {
      const rows = this.newRows(part, cell);
      if (rows) {
        lists.set(cell.at, rows);
      }
    }
    this.lists.set(part, lists.size > 0 ? lists : NONE);
  }
  private newRows(part: Part, cell: Cell): readonly Part[] | undefined {
    const { rows: list } = cell;
    const given = rowsOf(part, cell);
    if (!list || !given?.items || !part.isThere[cell.at]) {
      return undefined;
    }
    return given.items.map((item) => {
      const row = newPart(list);
      this.fill(row, given.row(item as never, given.shared as never));
      return row;
    });
  }
  private readonly rowsHtml = (list: Cell, part: Part): string =>
    this.rowsAt(part, list.at)
      .map((row) => rowHtml(row, this.rowsHtml))
      .join("");

  /** Finds the element of each box. Says whether there is one for each. */
  private join(part: Part, start: Element | null | undefined): boolean {
    const { cells } = part.list;
    const boxes = new Map(cells.map((cell) => [`b${cell.id}`, cell]));
    const found: HTMLElement[] = [];
    this.elements.set(part, found);
    let isWhole = true;
    const walk = (element: Element): void => {
      const cell = boxes.get(element.className);
      if (cell && element instanceof HTMLElement) {
        found[cell.at] = element;
        this.boxes.set(element, { part, at: cell.at });
        boxes.delete(element.className);
      }
      if (cell?.rows) {
        // The rows of a list are parts of their own.
        isWhole = this.joinRows(part, cell, element) && isWhole;
        return;
      }
      for (const kid of element.children) {
        walk(kid);
      }
    };
    if (start) {
      walk(start);
    }
    return isWhole && boxes.size === 0;
  }
  /** A page that was written before has only as many rows as a screen can show. */
  private joinRows(part: Part, list: Cell, element: Element): boolean {
    const rows = this.rowsAt(part, list.at);
    const missing = rows.slice(element.childElementCount);
    element.insertAdjacentHTML(
      "beforeend",
      missing.map((row) => rowHtml(row, this.rowsHtml)).join(""),
    );
    while (element.childElementCount > rows.length) {
      element.lastElementChild?.remove();
    }
    return rows
      .map((row, k) => this.join(row, element.children[k]?.firstElementChild))
      .every((isWhole) => isWhole);
  }
}
