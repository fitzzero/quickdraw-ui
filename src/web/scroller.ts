// A box that scrolls, across or down: how far, and what one sees at its beginning.
import { isHanging } from "#engine/page";
import type { Twin } from "#web/twin";

/** Rows, and the boxes that stand among them in what scrolls. One that isn't there has no place. */
const THINGS = ":scope>.in>:not([hidden],.s),.r>:not([hidden])";
const isRow = (thing: Element): boolean => thing.parentElement?.className === "r";
/** So many of them count in each direction. More than that hardly ever go at the same time. */
const MANY = 20;
/** Closer than this, two places are the same. */
const SAME = 0.01;
/** Safari scrolls by whole pixels. When the sizes aren't whole ones, it can stop one before the end, and nobody gets any further. */
const LAST = 1.5;

/** Something in there, and how far from where one begins to see it. */
type Seen = readonly [thing: Element, from: number];
/**
 * Some browsers only scroll by whole pixels. So this is where something is then, and which part of a pixel is missing
 * there. Without that, a list would drift away bit by bit, with each row that comes in.
 */
const owed = new WeakMap<Element, { readonly at: number; readonly by: number }>();

export class Scroller {
  readonly view: HTMLElement;
  readonly isAcross: boolean;
  /** It opens at its end. That's 0 there, and whatever comes before it is below zero. */
  readonly isHanging: boolean;
  private readonly twin: Twin;
  constructor(twin: Twin, view: HTMLElement) {
    const { part, at = 0 } = twin.boxAt(view.parentElement) ?? {};
    const cell = part?.list.cells[at];
    [this.twin, this.view] = [twin, view];
    this.isAcross = cell?.along === 0;
    this.isHanging = cell !== undefined && isHanging(cell);
  }
  /** So many pixels one is away from where it opens. */
  get by(): number {
    return this.isAcross ? this.view.scrollLeft : this.view.scrollTop;
  }
  private set by(by: number) {
    this.view[this.isAcross ? "scrollLeft" : "scrollTop"] = by;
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
  /** Scrolls it there. Nobody takes that for a hand that scrolls. */
  goTo(by: number): void {
    const { twin, view } = this;
    if (Math.abs(by - this.by) > SAME) {
      this.by = by;
      const left = by - this.by;
      // With more than that, it's at one of its ends.
      owed.set(view, { at: this.by, by: Math.abs(left) < 1 ? left : 0 });
    }
    const { part, at } = twin.boxAt(view.parentElement) ?? {};
    if (part && at !== undefined) {
      twin.scrolledTo(part, at);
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
   * for a list that opens at its end the lower one. `isWhole` is for a first one that isn't cut off there.
   */
  seen(isWhole = false): readonly Seen[] {
    const { view } = this;
    const things = [...view.querySelectorAll(THINGS)].filter((one) => one.closest(".v") === view);
    const edges = this.edgesOf(view);
    const [start, end] = edges;
    const { at: last, by: left = 0 } = owed.get(view) ?? {};
    const missing = last === this.by ? left : 0;
    const near = (at: number, isOn: boolean): readonly Seen[] =>
      (isOn ? things.slice(at, at + MANY) : things.slice(Math.max(0, at - MANY), at).reverse()).map(
        (thing) => [thing, this.from(thing, edges) - missing],
      );
    if (this.isHanging) {
      const next = this.firstFrom(end, things);
      const above = near(next, false);
      // Rows come in after a button for older ones, and before a line that always stands at the end.
      const rows = above.filter(([one]) => isRow(one) && this.edgesOf(one)[1] > start);
      return [...rows, ...above.filter((one) => !rows.includes(one)), ...near(next, true)];
    }
    const whole = this.firstFrom(start, things);
    const before = things[whole - 1];
    // It can be cut off there, or be out of sight as a whole.
    const isCut = before !== undefined && this.edgesOf(before)[1] > start + 1;
    const first = isCut && !isWhole ? whole - 1 : whole;
    return [...near(first, true), ...near(first, false)];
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
  [...twin.root.querySelectorAll<HTMLElement>(".v")].map((view) => new Scroller(twin, view));
