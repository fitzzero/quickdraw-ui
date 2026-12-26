// The page as elements. It's there first, and it is the page until the engine can draw. From then on
// it lies on top of the picture, see-through, and the browser does with it what browsers do best:
// focus, typing, marking, finding, scrolling, and telling a screen reader what is there.
//
// It isn't a second React. Every box has its element from the start, hidden while it isn't there, so
// `follow` only writes what is different. Rows are the only thing that comes, goes and moves.
import type { Rows } from "#draw/needs";
import type { Checks } from "#engine/checks";
import { givenTo, handsOf, newPart, type Part, rowsOf, take } from "#engine/given";
import { List } from "#engine/list";
import { type Cell, type Cells, isLifted, type Page } from "#engine/page";
import { labelOf, pageHtml, rowHtml, saidOf } from "#twin/html";
import { focusedIn, focusFirst, outwards } from "#web/focus";
import { setStop } from "#web/rows";

/** A box, by the part that it's in and its number there. */
export interface Spot {
  readonly part: Part;
  readonly at: number;
}
/** What is different on a page now, and has to be drawn. */
export interface Change {
  readonly parts: Set<Part>;
  /** Boxes may have another size, or stand elsewhere. */
  isMoved: boolean;
}
/** What belongs to a page or a row. */
interface Held {
  /** The element of each box, by its number. */
  readonly elements: HTMLElement[];
  /** The lists in it, by the number of their box. */
  readonly lists: ReadonlyMap<number, List>;
  /** The box that a row stands in. */
  readonly home?: Spot | undefined;
}

export class Twin {
  readonly root: HTMLElement;
  readonly page: Page;
  /** The page with what code gave to it. */
  readonly part: Part;
  /** All the dialogs that it can have, from the back to the front. */
  readonly dialogs: readonly HTMLDialogElement[];
  /** The field in which somebody is putting a word together out of several keys, as in Japanese. */
  composing: Element | undefined;
  /**
   * How much bigger the page is on the screen than it says itself. It's 1, unless a page around it
   * makes it smaller.
   */
  zoom = 1;
  private readonly checks: Checks | undefined;
  private readonly held = new WeakMap<Part, Held>();
  private readonly boxes = new WeakMap<Element, Spot>();

  /** Takes over the page that is in there already, as a build may have written it, or writes it. */
  constructor(root: HTMLElement, page: Page, values: unknown, checks?: Checks) {
    this.root = root;
    this.page = page;
    this.checks = checks;
    this.part = newPart(page);
    this.fill(this.part, values);
    if (!this.join(this.part, this.main)) {
      // There was none, or one that an older build wrote.
      this.main?.remove();
      root.insertAdjacentHTML("beforeend", pageHtml(page, this.part, this.rowsHtml));
      this.join(this.part, this.main);
    }
    this.dialogs = page.cells
      .map((cell) => this.coverOf(this.part, cell))
      .filter((cover) => cover instanceof HTMLDialogElement);
  }
  /** The element of the whole page. */
  private get main(): Element | null {
    return this.root.querySelector(`:scope > .b${this.page.cells[0]?.id}`);
  }

  // --- which box is where

  rowsAt(part: Part, at: number): readonly Part[] {
    return this.held.get(part)?.lists.get(at)?.rows ?? [];
  }
  boxAt(element: Element | null | undefined): Spot | undefined {
    return element ? this.boxes.get(element) : undefined;
  }
  elementAt(part: Part, at: number): HTMLElement {
    return this.held.get(part)?.elements[at] as HTMLElement;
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
  /** What lies on top of something has an element around it, as large as what is below. */
  private coverOf(part: Part, cell: Cell): Element {
    const element = this.elementAt(part, cell.at);
    return isLifted(cell) ? (element.parentElement ?? element) : element;
  }
  /** What lies on top of something right now, from the back to the front. */
  *tops(part = this.part): Generator<Spot> {
    for (const cell of part.list.cells) {
      const { at } = cell;
      if (part.isThere[at]) {
        const rows = this.rowsAt(part, at);
        if (isLifted(cell)) {
          yield* cell.rows ? rows.map((row) => ({ part: row, at: 0 })) : [{ part, at }];
        }
        if (cell.rows && canLift(cell.rows)) {
          for (const row of rows) {
            yield* this.tops(row);
          }
        }
      }
    }
  }

  /**
   * Where the browser has a box: left, top, width and height, from the corner of its page or row. What
   * is scrolled away counts as if it weren't.
   */
  placeAt(part: Part, at: number): readonly number[] {
    const { cells, scrollers } = part.list;
    const from = this.elementAt(part, 0).getBoundingClientRect();
    const rect = this.elementAt(part, at).getBoundingClientRect();
    const place = [rect.left - from.left, rect.top - from.top, rect.width, rect.height];
    let [left = 0, top = 0, wide = 0, high = 0] = place.map((size) => size / this.zoom);
    for (let { place: inside = 0 } = cells[at] ?? {}; inside > 0; ) {
      const scroller = scrollers[inside - 1] ?? 0;
      const { scrollLeft, scrollTop } = this.scrollerAt(part, scroller);
      [left, top] = [left + scrollLeft, top + scrollTop];
      inside = cells[scroller]?.place ?? 0;
    }
    return [left, top, wide, high];
  }

  // --- what code gave

  /** What code gives to a box right now. Its row runs again for that, so no function is an old one. */
  givenTo({ part, at }: Spot): unknown {
    return givenTo(part.list, this.valuesOf(part), at);
  }
  private valuesOf(part: Part): unknown {
    const { home } = this.held.get(part) ?? {};
    if (!home) {
      return part.values;
    }
    const rows = this.givenTo(home) as Rows<unknown>;
    return this.held.get(home.part)?.lists.get(home.at)?.valuesOf(part, rows);
  }
  private fill(part: Part, values: unknown, home?: Spot): void {
    const lists = new Map<number, List>();
    this.held.set(part, { elements: [], lists, home });
    take(part, values);
    this.checks?.part(part);
    for (const cell of part.list.cells) {
      if (cell.rows) {
        const list = new List(cell.rows);
        lists.set(cell.at, list);
        this.run(part, cell, list, (row, given) => this.fill(row, given, { part, at: cell.at }));
      }
    }
  }
  /** Runs the rows that are new or get something else. */
  private run(
    part: Part,
    cell: Cell,
    list: List,
    then: (row: Part, values: unknown) => void,
  ): void {
    const given = part.isThere[cell.at] ? rowsOf(part, cell) : undefined;
    for (const row of list.give(given)) {
      let values: unknown;
      try {
        values = list.valuesOf(row);
      } catch (error) {
        // An item that nobody expected may cost its own row, but not the page.
        reportError(error);
        if (this.held.has(row)) {
          continue;
        }
      }
      then(row, values);
    }
    this.checks?.list(list);
  }

  // --- the elements

  private readonly rowsHtml = (list: Cell, part: Part): string =>
    this.rowsAt(part, list.at)
      .map((row) => rowHtml(row, this.rowsHtml))
      .join("");

  /** Finds the element of each box. Says whether there is one for each. */
  private join(part: Part, start: Element | null | undefined): boolean {
    const { cells } = part.list;
    const boxes = new Map(cells.map((cell) => [`b${cell.id}`, cell]));
    const found = this.held.get(part)?.elements ?? [];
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
    const areWhole = rows.map((row, k) => this.join(row, element.children[k]?.firstElementChild));
    setStop(element);
    return areWhole.every((isWhole) => isWhole);
  }

  // --- keeping them right

  /** Shows other values. When it's done, the page is right. What has to be drawn comes back. */
  follow(values: unknown): Change {
    const change: Change = { parts: new Set(), isMoved: false };
    this.followPart(this.part, values, change);
    return change;
  }
  private followPart(part: Part, values: unknown, change: Change): void {
    const changed = take(part, values);
    this.checks?.part(part);
    const { cells } = part.list;
    for (const at of changed) {
      this.tell(part, cells[at] as Cell);
      change.parts.add(part);
      change.isMoved = true;
    }
    for (const cell of cells) {
      if (cell.rows) {
        this.followRows(part, cell, change);
      } else if (cell.needed && this.say(part, cell)) {
        change.parts.add(part);
      }
      if (cell.isDialog && changed.length > 0) {
        this.coverOf(part, cell).setAttribute("aria-label", labelOf(part, cell));
      }
    }
  }
  /** Whether a box is there, and its words. */
  private tell(part: Part, cell: Cell): void {
    const isThere = part.isThere[cell.at] === true;
    const cover = this.coverOf(part, cell);
    if (cover instanceof HTMLDialogElement) {
      cover.open = isThere;
    } else if (cover instanceof HTMLElement) {
      cover.hidden = !isThere;
    }
    const { kind } = cell.box;
    if (cell.rows || cell.holds || kind === "field" || kind === "picture" || kind === "model") {
      return;
    }
    const element = this.elementAt(part, cell.at);
    const { firstChild } = element.firstElementChild ?? element;
    const words = part.words[cell.at] ?? "";
    if (!(firstChild instanceof Text)) {
      (element.firstElementChild ?? element).textContent = words;
    } else if (firstChild.data !== words) {
      firstChild.data = words;
    }
  }
  /** What else an element says, such as whether a button can be pressed. Says whether it looks different. */
  private say(part: Part, cell: Cell): boolean {
    const { box, at, holds } = cell;
    const isField = box.kind === "field" && !holds;
    const element = isField ? this.fieldAt(part, at) : this.elementAt(part, at);
    let isOther = false;
    for (const [name, value] of Object.entries(saidOf(part, cell))) {
      const before = element.getAttribute(name);
      // Which row Tab goes to is nothing that code gives.
      const isStop = name === "tabindex" && before !== null && value !== undefined;
      if (before !== (value ?? null) && !isStop) {
        isOther = true;
        if (value === undefined) {
          element.removeAttribute(name);
        } else {
          element.setAttribute(name, value);
        }
      }
    }
    return (isField && this.write({ part, at })) || isOther;
  }
  /** Whether a field shows something else than what code gives, because somebody has just typed it. */
  isTyped({ part, at }: Spot): boolean {
    const field = this.fieldAt(part, at);
    return field !== this.composing && field.value !== (handsOf(part.given[at]).value ?? "");
  }
  /** Brings what stands in a field in line with what code gives. Says whether the picture shows that. */
  write({ part, at }: Spot): boolean {
    if (!this.isTyped({ part, at })) {
      return false;
    }
    const field = this.fieldAt(part, at);
    const { value = "" } = handsOf(part.given[at]);
    const isTyping = field.matches(":focus");
    // The cursor stays where it is, counted from the end: what somebody typed stands before it.
    const behind = field.value.length - (field.selectionEnd ?? 0);
    field.value = value;
    if (isTyping) {
      const cursor = Math.max(0, value.length - behind);
      field.setSelectionRange(cursor, cursor);
    }
    return !isTyping;
  }

  private followRows(part: Part, cell: Cell, change: Change): void {
    const { at } = cell;
    const list = this.held.get(part)?.lists.get(at) as List;
    const box = this.elementAt(part, at);
    const { rows } = list;
    this.run(part, cell, list, (row, values) => {
      if (this.held.has(row)) {
        this.followPart(row, values, change);
      } else {
        this.fill(row, values, { part, at });
        box.append(this.newRow(row));
      }
    });
    if (list.rows !== rows) {
      change.isMoved = true;
      this.order(box, list.rows);
      setStop(box);
    }
  }
  private newRow(row: Part): Element {
    const made = document.createElement("template");
    made.innerHTML = rowHtml(row, this.rowsHtml);
    const [outside] = made.content.children;
    this.join(row, outside?.firstElementChild);
    return outside as Element;
  }
  /** Brings the elements of the rows into their order, and takes away those of rows that are gone. */
  private order(box: HTMLElement, rows: readonly Part[]): void {
    const focused = focusedIn(this.root);
    const before = [...box.children];
    const wanted = rows.map((row) => this.elementAt(row, 0).parentElement as HTMLElement);
    const stays = new Set<Element>(wanted);
    for (const gone of before) {
      if (!stays.has(gone)) {
        gone.remove();
      }
    }
    let next = box.firstElementChild;
    for (const outside of wanted) {
      if (outside === next) {
        next = next.nextElementSibling;
      } else {
        moveBefore(box, outside, next);
      }
    }
    const lost = before.findIndex((one) => one.contains(focused));
    if (lost >= 0 && focusedIn(this.root) !== focused) {
      // It goes back to a row that has moved. For one that is gone, the next one gets it, at the same box.
      const other = rows[Math.min(lost, rows.length - 1)];
      const same = other && this.elementAt(other, this.boxAt(focused)?.at ?? 0);
      focusFirst(
        [focused, same, ...outwards(same ?? box, this.root)].filter(
          (one) => one !== null && one !== undefined,
        ),
      );
    }
  }
}
/** Whether something in a list of boxes can lie on top of something. In most rows, nothing does. */
const canLift = ({ cells }: Cells): boolean =>
  cells.some((cell) => isLifted(cell) || (cell.rows !== undefined && canLift(cell.rows)));
/** Newer browsers can do that without taking the focus away. */
function moveBefore(box: HTMLElement, element: HTMLElement, next: Element | null): void {
  if ("moveBefore" in box && element.parentElement === box) {
    (box.moveBefore as (element: Element, next: Element | null) => void)(element, next);
  } else {
    box.insertBefore(element, next);
  }
}
