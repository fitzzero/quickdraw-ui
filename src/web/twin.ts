// The page as elements. It's there first, and it is the page until the engine can draw. From then on
// it lies on top of the picture, see-through, and the browser does with it what browsers do best:
// focus, typing, marking, finding, scrolling, and telling a screen reader what is there.
//
// It isn't a second React. Every box has its element from the start, hidden while it isn't there, so
// `follow` only writes what is different. Rows are the only thing that comes, goes and moves. Of a long
// list, only those around what one sees are there. In the place of the others there's nothing but room.
import type { Rows } from "#draw/needs";
import type { Checks } from "#engine/checks";
import type { Spot } from "#engine/flesh";
import { givenTo, handsOf, newPart, type Part, rowsOf, take } from "#engine/given";
import { type Id, List } from "#engine/list";
import { type Cell, type Cells, isLifted, nameOf, type Page } from "#engine/page";
import { type Attributes, labelOf, pageHtml, placeOf, rowHtml, saidOf } from "#twin/html";
import { focusedIn, focusFirst, isMarked, moveBefore } from "#web/focus";
import { setStop, sightOf } from "#web/rows";
import { holdStill } from "#web/still";

/** So many rows of a long list stand on paper at most. */
const PRINT_MOST = 2000;

export type { Spot } from "#engine/flesh";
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
  /** The element around a row. */
  outside?: HTMLElement | undefined;
}

export class Twin {
  readonly root: HTMLElement;
  page: Page;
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
  /** The lists that have only some of their rows, and where they are. */
  private readonly longs = new Map<List, Spot>();
  /** Rows that somebody put elsewhere with the last change. */
  private readonly went = new Set<Element>();
  /** How much room there is above a row, for others that aren't there. */
  private readonly rooms = new WeakMap<Part, number>();
  private letGo: ReturnType<typeof holdStill> | undefined;
  /** How far each box was scrolled when somebody looked last. */
  private readonly scrolled = new WeakMap<Element, number>();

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

  /** Whether there is a list that has only some of its rows. */
  get isLong(): boolean {
    return this.longs.size > 0;
  }
  listAt(part: Part, at: number): List | undefined {
    return this.held.get(part)?.lists.get(at);
  }
  /** The rows that exist. */
  rowsAt(part: Part, at: number): readonly Part[] {
    return this.listAt(part, at)?.rows ?? [];
  }
  /** The list that a row stands in. The page itself stands in none. */
  homeOf(part: Part): Spot | undefined {
    return this.held.get(part)?.home;
  }
  /** The row of the item with this id. In a long list it comes right now, if it isn't there yet. */
  rowWith(home: Spot, id: Id): Part | undefined {
    const list = this.listAt(home.part, home.at);
    const number = list?.numberOf(id) ?? -1;
    return number >= 0 && this.rowTo(home, number) ? list?.there.get(number) : undefined;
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
  /** How far a box is scrolled. It only scrolls the one way or the other. */
  scrollOf(part: Part, at: number): number {
    const { scrollTop, scrollLeft } = this.scrollerAt(part, at);
    return scrollTop + scrollLeft;
  }
  /** The same for a picture. After that, nobody has to draw another one for it. */
  scrolledTo(part: Part, at: number): number {
    const now = this.scrollOf(part, at);
    this.scrolled.set(this.scrollerAt(part, at), now);
    return now;
  }
  /** Whether what scrolls is somewhere else by now. It isn't when we scrolled it ourselves. */
  isScrolled(view: Element): boolean {
    return this.scrolled.get(view) !== view.scrollTop + view.scrollLeft;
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
    let inside = cells[at]?.place ?? 0;
    while (inside > 0) {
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
        lists.set(cell.at, new List(cell.rows, cell.pitch));
        this.give(part, cell, NOTHING);
      }
    }
  }
  /** Gives a list its items, and runs the rows that are new or get something else. */
  private give(part: Part, cell: Cell, change: Change): readonly Part[] {
    const { at } = cell;
    const list = this.listAt(part, at) as List;
    const old = list.give(part.isThere[at] ? rowsOf(part, cell) : undefined);
    if (list.isLong) {
      this.longs.set(list, { part, at });
    } else {
      this.longs.delete(list);
    }
    this.run({ part, at }, list, old, change);
    this.checks?.list(list);
    return old;
  }
  private run(home: Spot, list: List, rows: readonly Part[], change: Change): void {
    for (const row of rows) {
      const isKnown = this.held.has(row);
      let values: unknown;
      try {
        values = list.valuesOf(row);
      } catch (error) {
        // An item that nobody expected may cost its own row, but not the page.
        reportError(error);
        if (isKnown) {
          continue;
        }
      }
      if (isKnown) {
        this.followPart(row, values, change);
      } else {
        this.fill(row, values, home);
      }
    }
  }

  // --- the elements

  private readonly rowsHtml = (cell: Cell, part: Part): string => {
    const { rows, count } = this.listAt(part, cell.at) as List;
    return rows.map((row) => rowHtml(row, this.rowsHtml, cell, count)).join("");
  };

  /** Finds the element of each box. Says whether there is one for each. */
  private join(part: Part, start: Element | null | undefined): boolean {
    const { cells } = part.list;
    const boxes = new Map(cells.map((cell) => [`b${cell.id}`, cell]));
    const held = this.held.get(part) as Held;
    held.outside = start?.parentElement ?? undefined;
    let isWhole = true;
    const walk = (element: Element): void => {
      const cell = boxes.get(element.className);
      if (cell && element instanceof HTMLElement) {
        held.elements[cell.at] = element;
        this.boxes.set(element, { part, at: cell.at });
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
    return isWhole && cells.every(({ at }) => held.elements[at]);
  }
  /**
   * A page that was written before has only as many rows as a screen can show. And one that gets other
   * colors has those that somebody saw last. Each of them says which one it is.
   */
  private joinRows(part: Part, cell: Cell, box: Element): boolean {
    const home = { part, at: cell.at };
    const list = this.listAt(part, cell.at) as List;
    const found = new Map(
      [...box.children].map((outside, at) => {
        const number = Number(outside.getAttribute("aria-posinset") ?? at + 1) - 1;
        return [number, outside];
      }),
    );
    if (list.isLong) {
      this.run(home, list, list.come(...found.keys()), NOTHING);
    }
    let isWhole = true;
    for (const [number, outside] of found) {
      const row = list.there.get(number);
      if (row) {
        isWhole = this.join(row, outside.firstElementChild) && isWhole;
      } else {
        outside.remove();
      }
    }
    this.arrange(home, list, [], this.make(cell, list.rows, list.count));
    return isWhole;
  }

  // --- another skin

  /**
   * Every box keeps its element, and every row what it shows. `dye` is where the style sheets change. After that, one
   * still sees the same rows.
   */
  wear(page: Page, dye: () => void): void {
    const letGo = holdStill(this.root);
    dye();
    this.page = page;
    this.dress(this.part, page);
    letGo(NOBODY, this.zoom);
    this.reach();
  }
  private dress(part: Part, list: Cells): void {
    part.list = list;
    for (const cell of list.cells) {
      const element = this.elementAt(part, cell.at);
      const known = this.listAt(part, cell.at);
      if (cell.rows && known) {
        known.wear(cell.rows, cell.pitch);
        for (const row of known.rows) {
          this.dress(row, cell.rows);
        }
        this.makeRoom(element, known);
      } else {
        // One skin shows the names of boxes, and another one doesn't.
        const names = NAMED.map((place) => {
          const name = cell.named === place ? nameOf(cell.box) : undefined;
          return [`data-${place}`, name] as const;
        });
        this.setAll(element, Object.fromEntries(names));
      }
    }
  }

  // --- keeping them right

  /** Shows other values. After that, `settle` makes the page right. What has to be drawn comes back. */
  follow(values: unknown): Change {
    const change: Change = { parts: new Set(), isMoved: false };
    this.letGo = holdStill(this.root);
    this.followPart(this.part, values, change);
    return change;
  }
  /**
   * The last step of a change. What one sees stays where it was, and every row of it exists. This asks the
   * browser where things are. So whoever has something to write does it before, or it's asked twice.
   */
  settle(): boolean {
    this.letGo?.(this.went, this.zoom);
    this.letGo = undefined;
    this.went.clear();
    return this.reach();
  }
  /**
   * Makes sure that every row exists that one sees, and in each long list up to so many more around them.
   * Says whether some of those are still missing.
   */
  reach(more = 0): boolean {
    let isWaiting = false;
    for (const [list, home] of this.longs) {
      const box = this.elementAt(home.part, home.at);
      if (box.isConnected) {
        const [from, to] = sightOf(box, this);
        this.bring(home, list, () => list.see(from, to, more, this.isHeld));
        isWaiting ||= list.isWaiting;
      } else {
        // The row that it stood in is gone.
        this.longs.delete(list);
      }
    }
    return isWaiting;
  }
  /** Brings up to 2,000 rows of each long list, so all of them stand on paper. */
  showAll(): void {
    for (const [list, home] of this.longs) {
      const box = this.elementAt(home.part, home.at);
      if (box.isConnected) {
        const all = Array.from({ length: Math.min(list.count, PRINT_MOST) }, (_, at) => at);
        this.bring(home, list, () => list.come(...all));
      } else {
        this.longs.delete(list);
      }
    }
  }
  /** The element of a row, by its number in its list. If it isn't there yet, it comes right now. */
  rowTo(home: Spot, number: number): HTMLElement | undefined {
    const list = this.listAt(home.part, home.at) as List;
    this.bring(home, list, () => list.come(number));
    const row = list.there.get(number);
    return row && this.elementAt(row, 0);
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
  /** The buttons in a row say again whether the menu that they open is open for this row. */
  tellMenus(row: Part): void {
    for (const cell of row.list.cells) {
      if (cell.menus) {
        this.say(row, cell);
      }
    }
  }
  /** What else an element says, such as whether a button can be pressed. Says whether it looks different. */
  private say(part: Part, cell: Cell): boolean {
    const { box, at, holds } = cell;
    const isField = box.kind === "field";
    if (isField && holds) {
      // Where other boxes stand in it, there is nothing to type into, and `boxHtml` says nothing either.
      return false;
    }
    const element = isField ? this.fieldAt(part, at) : this.elementAt(part, at);
    const isOther = this.setAll(element, saidOf(part, cell));
    return (isField && this.write({ part, at })) || isOther;
  }
  /** Says whether any of these is another one now. */
  private setAll(element: Element, attributes: Attributes): boolean {
    let isOther = false;
    for (const [name, value] of Object.entries(attributes)) {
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
    return isOther;
  }
  /** Whether a field shows something else than what code gives, because somebody has just typed it. */
  isTyped({ part, at }: Spot): boolean {
    const field = this.fieldAt(part, at);
    return field !== this.composing && field.value !== valueOf(part, at);
  }
  /** Brings what stands in a field in line with what code gives. Says whether the picture shows that. */
  write({ part, at }: Spot): boolean {
    if (!this.isTyped({ part, at })) {
      return false;
    }
    const field = this.fieldAt(part, at);
    const value = valueOf(part, at);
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
    const list = this.listAt(part, at) as List;
    const { rows } = list;
    const old = this.give(part, cell, change);
    if (list.rows !== rows) {
      change.isMoved = true;
      for (const row of list.went) {
        this.went.add(this.outsideOf(row) as Element);
      }
      this.arrange({ part, at }, list, rows, [...this.make(cell, old, list.count), ...list.went]);
      for (const row of list.rows) {
        this.setAll(this.outsideOf(row) as Element, placeOf(row, cell, list.count));
      }
    }
  }
  /** Lets some rows come into a long list. As many others may go. */
  private bring(home: Spot, list: List, come: () => readonly Part[]): void {
    const { rows } = list;
    const fresh = come();
    if (list.rows !== rows) {
      this.run(home, list, fresh, NOTHING);
      this.make(home.part.list.cells[home.at] as Cell, fresh, list.count);
      this.arrange(home, list, rows, fresh);
    }
  }
  /**
   * Whether somebody holds on to a row, with the focus, by marking words, or by its menu. Or one still sees it on its way.
   * Then it stays, wherever it is.
   */
  private readonly isHeld = (row: Part): boolean => {
    const outside = this.outsideOf(row) as Element;
    const isUsed = row.open.size > 0 || row.glide !== undefined;
    return isUsed || outside.contains(focusedIn(this.root)) || isMarked(outside);
  };
  private outsideOf(row: Part): HTMLElement | undefined {
    return this.held.get(row)?.outside;
  }

  /** Makes elements for those of these rows that have none yet, and gives back which ones those are. */
  private make(cell: Cell, rows: readonly Part[], count: number): readonly Part[] {
    const bare = rows.filter((row) => !this.outsideOf(row));
    const made = document.createElement("div");
    made.innerHTML = bare.map((row) => rowHtml(row, this.rowsHtml, cell, count)).join("");
    for (const [k, outside] of [...made.children].entries()) {
      this.join(bare[k] as Part, outside.firstElementChild);
    }
    return bare;
  }
  /**
   * Brings the elements of a list in line with its rows. Some of those from `before` may be gone. `others` are
   * new, or have to go elsewhere. All rows but those follow each other already.
   */
  private arrange(
    { part, at }: Spot,
    list: List,
    before: readonly Part[],
    others: readonly Part[],
  ): void {
    const { rows, seen } = list;
    const box = this.elementAt(part, at);
    const focused = focusedIn(this.root);
    for (const row of before) {
      if (row.number < 0) {
        this.outsideOf(row)?.remove();
      }
    }
    const moves = new Set(others);
    // From the last one up. So the one behind it always stands there already.
    for (let k = rows.length - 1; k >= 0 && moves.size > 0; k--) {
      const [row, next] = [rows[k] as Part, rows[k + 1]];
      if (moves.delete(row)) {
        moveBefore(box, this.outsideOf(row) as Element, (next && this.outsideOf(next)) ?? null);
      }
    }
    if (focused && focusedIn(this.root) !== focused && box.contains(focused)) {
      focusFirst([focused]);
    }
    this.makeRoom(box, list);
    setStop(
      box,
      seen.map((row) => this.elementAt(row, 0)),
    );
  }
  /** What isn't there is room. A screen reader has nothing to skip then, and a scroll bar is right. */
  private makeRoom(box: HTMLElement, { rows, count, pitch }: List): void {
    let number = 0;
    for (const row of rows) {
      const room = (row.number - number) * pitch;
      if ((this.rooms.get(row) ?? 0) !== room) {
        this.rooms.set(row, room);
        (this.outsideOf(row) as HTMLElement).style.marginTop = pixels(room);
      }
      number = row.number + 1;
    }
    const below = pixels((count - number) * pitch);
    if (box.style.paddingBottom !== below) {
      box.style.paddingBottom = below;
    }
  }
}
/** Where a box can have its name. */
const NAMED = ["edge", "top", "middle"] as const;
const pixels = (room: number): string => (room > 0 ? `${room}px` : "");
/** What a field should show. It's one line, and a browser leaves out everything that ends one. */
const valueOf = ({ given }: Part, at: number): string =>
  (handsOf(given[at]).value ?? "").replaceAll(/[\r\n]/g, "");
/** Whether something in a list of boxes can lie on top of something. In most rows, nothing does. */
const canLift = ({ cells }: Cells): boolean =>
  cells.some((cell) => isLifted(cell) || (cell.rows !== undefined && canLift(cell.rows)));
const NOTHING: Change = { parts: new Set(), isMoved: false };
const NOBODY: ReadonlySet<Element> = new Set();
