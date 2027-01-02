// The page as elements. It's there first, and it is the page until the engine can draw. From then on
// it lies on top of the picture, see-through, and the browser does with it what browsers do best:
// focus, typing, marking, finding, scrolling, and telling a screen reader what is there.
//
// It isn't a second React. Every box has its element from the start, hidden while it isn't there, so
// `follow` only writes what is different. Rows are the only thing that comes, goes and moves. Of a long
// list, only those around what one sees are there. In the place of the others there's nothing but room.
import { givenTo, newPart, type Part, rowsIn, rowsOf, type Spot, take } from "#engine/given";
import { type Id, keyIn, List } from "#engine/list";
import {
  canLift,
  type Cell,
  type Cells,
  hasInput,
  isFace,
  isInHanging,
  isLifted,
  type Page,
  showsWords,
} from "#engine/page";
import {
  type Attributes,
  canChange,
  indexOf,
  labelOf,
  listNameOf,
  namesOf,
  pageHtml,
  placeOf,
  rowHtml,
  saidOf,
} from "#twin/html";
import type { Faces } from "#web/faces";
import { Fields } from "#web/fields";
import { focusedIn, focusFirst, GONE, isMarked, moveBefore } from "#web/focus";
import { fitLists, makeRoom, nthOf, setAll, setStop, setStops, showTabs, sightOf } from "#web/rows";
import { holdIn, Sight } from "#web/still";
import { heardOf, newIn, rankTitles, tellRowMenus, writeWords } from "#web/words";

/** So many rows of a long list stand on paper at most. */
const PRINT_MOST = 2000;

export type { Part, Spot } from "#engine/given";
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
  readonly fields = new Fields(this);
  /**
   * How much bigger the page is on the screen than it says itself. It's 1, unless a page around it
   * makes it smaller.
   */
  zoom: number;
  /** Who loads the pictures that code gives, and knows which of them are there. Without anybody, the browser does. */
  readonly faces: Faces | undefined;
  private readonly held = new WeakMap<Part, Held>();
  private readonly boxes = new WeakMap<Element, Spot>();
  /** The lists that have only some of their rows, and where they are. */
  private readonly longs = new Map<List, Spot>();
  /** Rows that somebody put elsewhere with the last change. */
  private went = new Set<Element>();
  /** The same for the last change that has been settled. */
  moved: ReadonlySet<Element> = new Set();
  /** Boxes that are there since the last change and weren't before, and lists with a new row at their end. */
  private readonly came = new Set<Element>();
  /** Tabs that have just become selected, and may need to be scrolled into sight. */
  private readonly shownTabs = new Set<Element>();
  private needsTabSight = false;
  /** Goes up with every change, and with every press. So it says which of two came first. */
  step = 0;
  /** With which step a box or a row has come that wasn't there before. What has always been there has none. */
  readonly since = new WeakMap<Element, number>();
  /** Somebody may be able to use something now that wasn't there before, or nothing any more. */
  private isUsedAnew = true;
  /** Others write into this page as well, such as a translator. So of all that it says, only what is new gets written. */
  isForeign = false;
  /** The link in a text that a hand is on. It's no box, so it looks otherwise by itself. */
  lit: Element | undefined;
  /** What one saw before the change that is going on. */
  private sight: Sight | undefined;
  /** How far each box was scrolled when somebody looked last. */
  private readonly scrolled = new WeakMap<Element, number>();

  /** The page was there before its code, as a build had written it. So somebody may have used it already. */
  readonly isTaken: boolean;

  /** Takes over the page that is in there already, as a build may have written it, or writes it. */
  constructor(root: HTMLElement, page: Page, values: unknown, faces?: Faces, zoom = 1) {
    [this.root, this.page, this.faces, this.zoom] = [root, page, faces, zoom];
    this.part = newPart(page);
    this.fill(this.part, values);
    this.isTaken = this.join(this.part, this.main);
    if (!this.isTaken) {
      // There was none, or one that an older build wrote.
      this.main?.remove();
      root.insertAdjacentHTML("beforeend", pageHtml(page, this.part, this.rowsHtml));
      this.join(this.part, this.main);
    }
    rankTitles(this.part, (at) => this.elementAt(this.part, at));
    // A build has let the rows that it knew share their columns. So all of those count, and nothing moves.
    this.fields.tables?.fit(true);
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
  listAt = (part: Part, at: number): List | undefined => this.held.get(part)?.lists.get(at);
  /** The rows that exist. */
  rowsAt = (part: Part, at: number): readonly Part[] => this.listAt(part, at)?.rows ?? [];
  /** The list that a row stands in. The page itself stands in none. */
  homeOf = (part: Part): Spot | undefined => this.held.get(part)?.home;
  /** The row of the item with this id. In a long list it comes right now, if it isn't there yet. */
  rowWith(home: Spot, id: Id): Part | undefined {
    const list = this.listAt(home.part, home.at);
    const number = list?.numberOf(id) ?? -1;
    return number >= 0 && this.rowTo(home, number) ? list?.there.get(number) : undefined;
  }
  boxAt = (element: Element | null | undefined): Spot | undefined =>
    element ? this.boxes.get(element) : undefined;
  elementAt = (part: Part, at: number): HTMLElement =>
    this.held.get(part)?.elements[at] as HTMLElement;
  /** What scrolls stands one step inside of its box. */
  scrollerAt = (part: Part, at: number): HTMLElement =>
    this.elementAt(part, at).firstElementChild as HTMLElement;
  /** For whoever is about to change what stands in a box that scrolls. What comes back lets one see the same as before. */
  hold = (part: Part, at: number): (() => void) => holdIn(this, this.scrollerAt(part, at));
  /** How far a box is scrolled from where it opens. It only scrolls the one way or the other. */
  scrolledTo(part: Part, at: number): number {
    const view = this.scrollerAt(part, at);
    const now = view.scrollTop + view.scrollLeft;
    this.scrolled.set(view, now);
    return now;
  }
  /** Whether what scrolls is somewhere else by now. It isn't when we scrolled it ourselves. */
  isScrolled(view: Element): boolean {
    return this.scrolled.get(view) !== view.scrollTop + view.scrollLeft;
  }
  /** What lies on top of something has an element around it, as large as what is below. */
  coverOf(part: Part, cell: Cell): Element {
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
    const cell = home.part.list.cells[home.at];
    const rows = cell && rowsIn(cell, this.givenTo(home), home.part);
    return this.held.get(home.part)?.lists.get(home.at)?.valuesOf(part, rows);
  }
  private fill(part: Part, values: unknown, home?: Spot): void {
    const lists = new Map<number, List>();
    this.held.set(part, { elements: [], lists, home });
    part.key = home ? keyIn(home.part, this.listAt(home.part, home.at)?.idOf(part)) : "";
    take(part, values);
    this.faces?.took(part);
    for (const cell of part.list.cells) {
      if (cell.rows) {
        lists.set(cell.at, new List(cell.rows, cell.pitch));
        this.give(part, cell, emptyChange());
      }
      if (cell.table) {
        this.fields.tables?.begin(part, cell);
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
    this.faces?.checks?.list(list);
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
    const index = indexOf(part, cell);
    return rows.map((row) => rowHtml(row, this.rowsHtml, cell, count, { index })).join("");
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
    if (!isWhole || !cells.every(({ at }) => held.elements[at])) {
      return false;
    }
    for (const cell of cells) {
      if (isFace(cell)) {
        this.faces?.mark(this, part, cell);
      }
      this.fields.begin(part, cell);
    }
    return true;
  }
  /**
   * A page that was written before has only as many rows as a screen can show. And one that gets other
   * colors has those that somebody saw last. Each of them says which one it is.
   */
  private joinRows(part: Part, cell: Cell, box: Element): boolean {
    const home = { part, at: cell.at };
    const list = this.listAt(part, cell.at) as List;
    const { children } = box;
    const from = isInHanging(part.list, cell) ? Math.max(0, list.count - children.length) : 0;
    const found = new Map([...children].map((el, at) => [nthOf(el, from + at), el]));
    if (list.isLong) {
      this.run(home, list, list.come(...found.keys()), emptyChange());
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
    this.arrange(home, list, [], this.make(home, list.rows));
    return isWhole;
  }

  // --- another skin

  /**
   * Every box keeps its element, and every row what it shows. `dye` is where the style sheets change. After that, one
   * still sees the same rows.
   */
  wear(page: Page, dye: () => void, sight = new Sight(this)): void {
    dye();
    this.page = page;
    this.dress(this.part, page);
    this.fields.fit(true);
    sight.hold();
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
        makeRoom(element, cell, known, this.outsideOf, this.zoom);
      } else {
        // One skin shows the names of boxes, and another one doesn't.
        setAll(element, namesOf(part, cell));
      }
    }
  }

  // --- keeping them right

  private activeChange: Change | undefined;

  /**
   * Shows other values. After that, `settle` makes the page right. What has to be drawn comes back. `sight` is what one
   * sees right now, if somebody has looked already.
   */
  follow(values: unknown, sight = new Sight(this)): Change {
    const [change, prev] = [emptyChange(), this.activeChange];
    [this.step, this.sight, this.activeChange] = [this.step + 1, sight, change];
    try {
      this.followPart(this.part, values, change);
      this.fields.choices?.afterFollow();
    } finally {
      this.activeChange = prev;
    }
    rankTitles(this.part, (at) => this.elementAt(this.part, at));
    // Code can write into a field that grows.
    change.isMoved = this.fields.hasGrown() || change.isMoved;
    return change;
  }
  /**
   * The last step of a change. What one sees stays where it was, and every row of it exists. This asks the
   * browser where things are. So whoever has something to write does it before, or it's asked twice.
   *
   * `isOwn` says that somebody has just pressed something. What is new at the end of a list belongs to that, and they
   * see it.
   */
  settle(isOwn = false): boolean {
    const { came, went, shownTabs } = this;
    this.fields.fit();
    this.fitLists();
    this.sight?.hold({ went, came, isOwn });
    this.needsTabSight = !showTabs(this, shownTabs, came) || this.needsTabSight;
    this.sight = undefined;
    [this.moved, this.went] = [went, new Set()];
    came.clear();
    return this.reach();
  }
  /** Brings every selected tab that one can see into sight in its own scrolling tablist. */
  showTabs(): void {
    this.needsTabSight = !showTabs(this);
    if (!this.needsTabSight) this.shownTabs.clear();
  }
  /** Updates the column counts and row positions of long wrapped lists after their container changes width. */
  fitLists(): void {
    if (this.needsTabSight && this.root.clientWidth > 0) this.showTabs();
    fitLists(this, this.longs, this.outsideOf);
  }
  /**
   * Makes sure that every row exists that one sees, and in each long list up to so many more around them.
   * Says whether some of those are still missing.
   */
  reach(more = 0): boolean {
    let isWaiting = false;
    this.fitLists();
    for (const [list, home] of this.longs) {
      const box = this.elementAt(home.part, home.at);
      if (box.isConnected) {
        const [from, to] = sightOf(box, this);
        this.bring(home, list, () => list.see(from, to, more, this.isHeld));
        isWaiting ||= list.isWaiting;
      } else {
        this.longs.delete(list);
      }
    }
    this.fields.look(this.longs);
    this.isUsedAnew = this.fields.tables?.hasTurned() === true || this.isUsedAnew;
    if (this.isUsedAnew) {
      [this.isUsedAnew] = [false, setStops(this)];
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
    this.fields.fitAll();
  }
  /** The element of a row, by its number in its list. If it isn't there yet, it comes right now. */
  rowTo(home: Spot, number: number): HTMLElement | undefined {
    const list = this.listAt(home.part, home.at) as List;
    this.bring(home, list, () => list.come(number));
    const row = list.there.get(number);
    return row && this.elementAt(row, 0);
  }
  private followPart(part: Part, values: unknown, change: Change): void {
    const { cells } = part.list;
    const before = this.isForeign ? cells.map((cell) => heardOf(part, cell)) : [];
    const changed = take(part, values);
    this.faces?.took(part);
    for (const at of changed) {
      this.tell(part, cells[at] as Cell);
      change.parts.add(part);
      change.isMoved = true;
    }
    for (const cell of cells) {
      if (cell.rows) {
        this.followRows(part, cell, change, before[cell.at]);
      } else if (canChange(cell) && this.say(part, cell, before[cell.at])) {
        change.parts.add(part);
      }
      if (cell.isDialog && changed.some((at) => at >= cell.at && at < cell.end)) {
        this.coverOf(part, cell).setAttribute("aria-label", labelOf(part, cell));
      }
    }
    this.fields.tables?.count(part);
  }
  /** Whether a box is there, and its words. */
  private tell(part: Part, cell: Cell): void {
    const { at } = cell;
    this.turn(this.coverOf(part, cell), part.isThere[at] === true);
    if (showsWords(cell)) {
      this.isUsedAnew =
        writeWords(this.elementAt(part, at), part.words[at], part.marks[at]) || this.isUsedAnew;
    }
  }
  /** Lets a box come or go. */
  private turn(cover: Element, isThere: boolean): void {
    if (isThere && cover.matches(GONE)) {
      this.came.add(cover);
      this.since.set(cover, this.step);
    }
    if (cover instanceof HTMLDialogElement) {
      cover.open = isThere;
    } else if (cover instanceof HTMLElement && cover.hidden === isThere) {
      cover.hidden = !isThere;
      this.isUsedAnew = true;
    }
  }
  /** The buttons in a row say again whether the menu that they open is open for this row. */
  tellMenus(row: Part): void {
    tellRowMenus(row, (at) => this.elementAt(row, at));
  }
  /** What else an element says, such as whether a button can be pressed. Says whether it looks different. */
  private say(part: Part, cell: Cell, before?: Attributes): boolean {
    const { at } = cell;
    const isInput = hasInput(cell);
    const element = (isInput ? this.fields : this).elementAt(part, at);
    const wasSelected = cell.tab !== undefined && element.getAttribute("aria-selected") === "true";
    const isOther = setAll(element, newIn(saidOf(part, cell), before));
    if (cell.tab && !wasSelected && element.getAttribute("aria-selected") === "true") {
      this.shownTabs.add(element);
    }
    this.fields.tables?.sort(part, cell, this.elementAt(part, at));
    this.isUsedAnew ||= isOther;
    const isShown = isFace(cell) && this.faces?.follow(this, part, cell) === true;
    return (isInput && this.fields.write({ part, at })) || isOther || isShown;
  }
  private followRows(part: Part, cell: Cell, change: Change, before?: Attributes): void {
    const { at } = cell;
    const list = this.listAt(part, at) as List;
    const { rows, isLong } = list;
    const old = this.give(part, cell, change);
    setAll(this.elementAt(part, at), newIn(listNameOf(part, cell), before));
    if (list.hasNewEnd) {
      this.came.add(this.elementAt(part, at));
    }
    if (list.rows !== rows) {
      change.isMoved = true;
      for (const row of list.went) {
        this.went.add(this.outsideOf(row) as Element);
      }
      this.arrange({ part, at }, list, rows, [...this.make({ part, at }, old), ...list.went]);
    }
    const needsPlace =
      cell.isListOption || (list.rows !== rows && (isLong || list.isLong || cell.column));
    for (const row of needsPlace ? list.rows : []) {
      setAll(this.outsideOf(row) as Element, placeOf(row, cell, list.count));
    }
  }
  /** Synchronously updates a choice's `<Choice>.Options` popup, option rows, status text, and combobox ARIA attributes. */
  syncChoice(spot?: Spot): Change {
    const change = this.activeChange ?? emptyChange();
    if (spot && spot.part !== this.part && spot.part.number >= 0) {
      this.followPart(spot.part, spot.part.values, change);
    }
    this.followPart(this.part, this.part.values, change);
    if (this.isUsedAnew) {
      [this.isUsedAnew] = [false, setStops(this)];
    }
    return change;
  }
  /** Lets some rows come into a long list. As many others may go. */
  private bring(home: Spot, list: List, come: () => readonly Part[]): void {
    const { rows } = list;
    const fresh = come();
    if (list.rows !== rows) {
      this.run(home, list, fresh, emptyChange());
      this.make(home, fresh);
      this.arrange(home, list, rows, fresh);
    }
  }
  /**
   * Whether somebody holds on to a row, with the focus, by marking words, or by its menu. Or one still sees it on its way.
   * Then it stays, wherever it is.
   */
  private readonly isHeld = (row: Part): boolean => {
    const outside = this.outsideOf(row) as Element;
    const isUsed =
      row.open.size > 0 ||
      row.glide !== undefined ||
      outside.getAttribute("aria-selected") === "true";
    return isUsed || outside.contains(focusedIn(this.root)) || isMarked(outside);
  };
  private readonly outsideOf = (row: Part): HTMLElement | undefined => this.held.get(row)?.outside;

  /** Makes elements for those of these rows that have none yet, and gives back which ones those are. */
  private make({ part, at }: Spot, rows: readonly Part[]): readonly Part[] {
    const [cell, { count }] = [part.list.cells[at] as Cell, this.listAt(part, at) as List];
    const bare = rows.filter((row) => !this.outsideOf(row));
    const made = document.createElement("div");
    const index = indexOf(part, cell);
    made.innerHTML = bare
      .map((row) => rowHtml(row, this.rowsHtml, cell, count, { index }))
      .join("");
    for (const [k, outside] of [...made.children].entries()) {
      this.join(bare[k] as Part, outside.firstElementChild);
      this.since.set(outside, this.step);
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
    before.filter((row) => row.number < 0).forEach((row) => this.outsideOf(row)?.remove());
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
    makeRoom(box, part.list.cells[at] as Cell, list, this.outsideOf, this.zoom);
    this.isUsedAnew = true;
    const stops = seen.map((row) => this.elementAt(row, 0));
    setStop(box, stops);
  }
}
const emptyChange = (): Change => ({ parts: new Set(), isMoved: false });
