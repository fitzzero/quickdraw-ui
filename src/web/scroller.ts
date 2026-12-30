// A box that scrolls, across or down: how far, and what one sees at its beginning.
import { isHanging, isScroller, scrollWay } from "#engine/page";
import { thingsIn } from "#engine/slip";
import type { Twin } from "#web/twin";

/** What stands in the columns of a row. */
const COLUMNS = "[role=cell],[role=columnheader]";
/** Rows, and the boxes that stand among them in what scrolls. One that isn't there has no place, and a column that code gives is no row. */
const THINGS = [
  ...[":scope>.in>:not([hidden],.s)", ".w>.in>:not([hidden],.s)"],
  `.r:not(${COLUMNS})>:not([hidden])`,
].join(",");
const isRow = (thing: Element): boolean => thing.parentElement?.className === "r";
/** What scrolls a table to the side. All else that scrolls as a whole goes down: a dialog, and a page with large letters. */
const isTable = ({ firstElementChild: inside }: Element): boolean =>
  inside?.getAttribute("role") === "table";
const isShown = (thing: Element): boolean => thing.getClientRects().length > 0;
/** What only says that something stands in a column has no place itself. */
const placedIn = (cell: Element): Element | undefined =>
  isShown(cell) ? cell : [...cell.children].find(isShown);
/** So many of them count in each direction. More than that hardly ever go at the same time. */
const MANY = 20;
/** Closer than this, two places are the same. */
const SAME = 0.01;
/** Safari scrolls by whole pixels. When the sizes aren't whole ones, it can stop one before the end, and nobody gets any further. */
const LAST = 1.5;
/** Whoever is so close to the end of what opens there is at its end: a finger has rested, or a trackpad. */
const NEAR = 24;
/** So long after its last step, a hand still scrolls, in milliseconds. One that swings out makes a step for each picture. */
const STEP = 200;

/** How far something is scrolled from where it opens, and how far its start is from where one begins to see it. */
export interface Stand {
  readonly by: number;
  readonly start: number;
  /** The same for its end. Only what opens there has that. */
  readonly end?: number;
}
/** Something in there, and how far from where one begins to see it. */
export type Seen = readonly [thing: Element, from: number];
/**
 * Some browsers only scroll by whole pixels. So this is where something is then, and which part of a pixel is missing
 * there. Without that, a list would drift away bit by bit, with each row that comes in.
 */
const owed = new WeakMap<Element, { readonly at: number; readonly by: number }>();

/** When a hand has scrolled something last. */
const pulled = new WeakMap<Element, number>();
export const pull = (view: Element): void => {
  pulled.set(view, performance.now());
};

export class Scroller {
  readonly view: HTMLElement;
  readonly isAcross: boolean;
  /** It opens at its end. That's 0 there, and whatever comes before it is below zero. */
  readonly isHanging: boolean;
  private readonly twin: Twin;
  /** The same as its `scroll-padding`. */
  private readonly room: number;
  constructor(twin: Twin, view: HTMLElement) {
    const { part, at = 0 } = twin.boxAt(view.parentElement) ?? {};
    const cell = part?.list.cells[at];
    [this.twin, this.view] = [twin, view];
    this.isAcross = cell !== undefined && isScroller(cell) && scrollWay(cell) === 0;
    this.isHanging = cell !== undefined && isHanging(cell);
    const { padX = 0, padY = 0 } = cell?.look ?? {};
    this.room = this.isAcross ? padX : padY;
  }
  /** So many pixels one is away from where it opens. */
  get by(): number {
    return this.isAcross ? this.view.scrollLeft : this.view.scrollTop;
  }
  /** How much of it one sees. */
  get long(): number {
    return this.isAcross ? this.view.clientWidth : this.view.clientHeight;
  }
  /**
   * Whether one is anywhere else than where it opens. On some phones, one can pull it a bit beyond that, and then it goes
   * back by itself.
   */
  get isAway(): boolean {
    return this.isHanging ? this.by < -LAST : this.by > 0;
  }
  /** Whether a hand scrolls it right now. */
  get isPulled(): boolean {
    return performance.now() - (pulled.get(this.view) ?? Number.NEGATIVE_INFINITY) < STEP;
  }
  /** Whether one is at the end of what opens there, or so close to it that nobody means anything by that. */
  isNearEnd({ by }: Pick<Stand, "by"> = this): boolean {
    return this.isHanging && by >= -NEAR;
  }
  /** Whether one sees something that begins there. */
  shows(from: number): boolean {
    return from > -LAST && from < this.long;
  }
  /** Where it is right now. */
  get stand(): Stand {
    const { by, view } = this;
    const whole = this.isHanging ? view.firstElementChild : null;
    if (!whole) {
      return { by, start: -by };
    }
    const [[edge], [start, end]] = [this.edgesOf(view), this.edgesOf(whole)];
    const { zoom } = this.twin;
    return { by, start: (start - edge) / zoom, end: (end - edge) / zoom };
  }
  /**
   * How far somebody has scrolled it from there. When there is less to scroll by now, a browser itself goes back as far as
   * it has to, and that was nobody.
   *
   * One that opens at its end can have two answers, when it has got another size in the same moment. Where a hand goes on,
   * some browsers count from the start of what scrolls, and others from its end, as all of them do for a script. So it's
   * the one closer to how far the hand went `last`, and at rest that's nothing.
   */
  wentFrom({ by, start }: Stand, last: number): number {
    const { view, isAcross, stand: now } = this;
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = view;
    const most = isAcross ? scrollWidth - clientWidth : scrollHeight - clientHeight;
    // These are whole pixels, and a place needn't be one.
    const isLess = Math.abs(by) >= most + 1;
    const went = now.by - (isLess ? Math.sign(by) * most : by);
    const other = this.isHanging ? start - now.start : went;
    if (Math.abs(other - went) > LAST && Math.abs(other - last) < Math.abs(went - last)) {
      return other;
    }
    return isLess && Math.abs(went) < LAST ? 0 : went;
  }
  /** Scrolls it there. Nobody takes that for a hand that scrolls. */
  goTo(by: number): void {
    const { twin, view } = this;
    const way = by - this.by;
    if (Math.abs(way) > SAME) {
      // Somebody may be scrolling right now, and a browser doesn't say all of that at once. This comes on top of it.
      view.scrollBy({ [this.isAcross ? "left" : "top"]: way, behavior: "instant" });
      const left = by - this.by;
      // With more than that, it's at one of its ends.
      owed.set(view, { at: this.by, by: Math.abs(left) < 1 ? left : 0 });
    }
    const { part, at } = twin.boxAt(view.parentElement) ?? {};
    if (part && at !== undefined) {
      twin.scrolledTo(part, at);
    }
  }
  /** What comes back brings the first thing that one sees in there right now to its place again, wherever that has gone meanwhile. */
  hold(): () => void {
    const [seen] = this.isAway ? this.seen(true) : [];
    return () => {
      if (seen) {
        const [thing, before] = seen;
        this.goTo(this.by + this.from(thing) - before);
      }
    };
  }
  /** Whether one sees anything of an element in it. */
  sees(element: Element): boolean {
    const [[start, end], [from, to]] = [this.edgesOf(this.view), this.edgesOf(element)];
    return from < end && to > start;
  }
  /**
   * Scrolls as far as it takes to see something in it. When it has to, that gets as much room around it as a browser gives
   * it. Otherwise its edge would lie on ours, and one couldn't see its side, or that it comes toward the hand.
   *
   * One that is so long that one sees nothing else is in sight already. So is a row of a table, wherever that has gone to the side: only
   * what stands in one of its columns can be out of sight.
   */
  show(element: Element): void {
    if (isTable(this.view) && !this.view.contains(element.closest(COLUMNS))) {
      return;
    }
    const [start, end] = this.edgesOf(element);
    const from = this.from(element);
    const beyond = from + (end - start) / this.twin.zoom - this.long;
    if (from < LAST && beyond > -LAST) {
      return;
    }
    if (from < 0) {
      // Not so much that its end goes out of sight for that.
      this.goTo(this.by + Math.max(from - this.room, Math.min(from, beyond)));
    } else if (beyond > 0) {
      this.goTo(this.by + Math.min(from, beyond + this.room));
    }
  }
  private edgesOf(element: Element): readonly [start: number, end: number] {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return this.isAcross ? [left, right] : [top, bottom];
  }
  /** How far something in it begins from where one begins to see it, in pixels of the page. */
  from(element: Element, [start] = this.edgesOf(this.view)): number {
    return (this.edgesOf(element)[0] - start) / this.twin.zoom;
  }
  /**
   * What one sees in it, and then what is around that, the nearest first. Each of them comes with how far from where one
   * begins to see it it should begin. The first one stands at the edge that nothing comes in at: that's the upper one, and
   * for a list that opens at its end the lower one.
   *
   * `toHold` is for whoever holds on to that. Then the first one isn't cut off there. And before it comes what one reads in
   * it, because its own edge moves away from that when it gets a line above it.
   */
  seen(toHold = false): readonly Seen[] {
    const { view, things } = this;
    const edges = this.edgesOf(view);
    const [start, end] = edges;
    const { at: last, by: left = 0 } = owed.get(view) ?? {};
    const missing = last === this.by ? left : 0;
    const near = (at: number, isOn: boolean): readonly Element[] =>
      isOn ? things.slice(at, at + MANY) : things.slice(Math.max(0, at - MANY), at).reverse();
    const placesOf = (all: readonly Element[]): readonly Seen[] =>
      [...(toHold ? this.readIn(all[0], edges) : []), ...all].map((thing) => [
        thing,
        this.from(thing, edges) - missing,
      ]);
    if (this.isHanging) {
      const next = this.firstFrom(end, things);
      const above = near(next, false);
      // Rows come in after a button for older ones, and before a line that always stands at the end.
      const rows = above.filter((one) => isRow(one) && this.edgesOf(one)[1] > start);
      const others = above.filter((one) => !rows.includes(one));
      return placesOf([...rows, ...others, ...near(next, true)]);
    }
    const whole = this.firstFrom(start, things);
    const [before, next] = [things[whole - 1], things[whole]];
    // It can be cut off there, or be out of sight as a whole.
    const isCut = before !== undefined && this.edgesOf(before)[1] > start + 1;
    // One that is so long that nobody sees the next one is all that somebody can hold on to.
    const isAlone = next === undefined || this.edgesOf(next)[0] >= end;
    const first = isCut && (isAlone || !toHold) ? whole - 1 : whole;
    return placesOf([...near(first, true), ...near(first, false)]);
  }
  /** All that one can hold on to in there, in the order in which it stands. */
  private get things(): readonly Element[] {
    const { view, isAcross } = this;
    if (isTable(view)) {
      // All of its rows have the same columns, but not each of them has something in all of those.
      const cells = [...view.querySelectorAll("[role=row]")]
        .filter(isShown)
        .map((row) => [...row.querySelectorAll(COLUMNS)])
        .reduce((most, one) => (one.length > most.length ? one : most), []);
      return cells.flatMap((one) => placedIn(one) ?? []);
    }
    // What stands around the rows of a table only goes to the side. So they count for whatever scrolls down outside of it, but not the
    // cells in them, because all columns of a row can be others at once.
    const around = (one: Element | null | undefined): Element | null => {
      const next = one?.closest(".v,.w") ?? null;
      return next && next !== view && !isAcross && isTable(next)
        ? around(next.parentElement)
        : next;
    };
    const rowOf = (one: Element): Element | null | undefined =>
      one.parentElement?.closest("[role=row]");
    return [...view.querySelectorAll(THINGS)].filter(
      (one) => around(one) === view && !view.contains(rowOf(one) ?? null),
    );
  }
  /** What one sees in a row itself, in the order in which it counts there. */
  private readIn(
    row: Element | undefined,
    [start, end]: readonly [start: number, end: number],
  ): readonly Element[] {
    const { twin } = this;
    const { part } = (row && isRow(row) && twin.boxAt(row)) || {};
    const all = part ? thingsIn(part, 1).map(({ cell }) => twin.elementAt(part, cell.at)) : [];
    return all.filter((one) => {
      const [from, to] = this.edgesOf(one);
      return from < end && to > start;
    });
  }
  /** The number of the first one that begins there, or after it. */
  private firstFrom(place: number, things: readonly Element[]): number {
    let [low, high] = [0, things.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      const [start] = this.edgesOf(things[middle] as Element);
      [low, high] = start < place ? [middle + 1, high] : [low, middle];
    }
    return low;
  }
}
/** Every box that scrolls, from the outside in. */
export const scrollersIn = (twin: Twin): readonly Scroller[] =>
  [...twin.root.querySelectorAll<HTMLElement>(".v,.w")].map((view) => new Scroller(twin, view));
/** Everything around an element that scrolls, from the outside in. */
const scrollersAround = (twin: Twin, element: Element): readonly Scroller[] =>
  scrollersIn(twin).filter(({ view }) => view !== element && view.contains(element));
/** Whether one sees anything of an element, however far everything around it is scrolled. */
export const isInSight = (twin: Twin, element: Element): boolean =>
  scrollersAround(twin, element).every((scroller) => scroller.sees(element));
/** Brings an element into sight, in everything around it that scrolls. Nobody takes that for a hand that scrolls. */
export function bringIntoSight(twin: Twin, element: Element): void {
  for (const scroller of [...scrollersAround(twin, element)].reverse()) {
    scroller.show(element);
  }
}
