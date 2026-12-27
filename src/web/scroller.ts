// A box that scrolls, across or down: how far, and what one sees at its beginning.
import { thingsIn } from "#web/still";
import type { Twin } from "#web/twin";

/** So many things count before and behind the first one. More than that hardly ever go at the same time. */
const MANY = 20;
/** Closer than this, two places are the same. */
const SAME = 0.01;

export class Scroller {
  readonly view: HTMLElement;
  private readonly twin: Twin;
  private readonly isAcross: boolean;
  constructor(twin: Twin, view: HTMLElement) {
    const { part, at = 0 } = twin.boxAt(view.parentElement) ?? {};
    [this.twin, this.view] = [twin, view];
    this.isAcross = part?.list.cells[at]?.along === 0;
  }
  /** So many pixels of it one has passed. */
  get by(): number {
    return this.isAcross ? this.view.scrollLeft : this.view.scrollTop;
  }
  /** Brings it there. Nobody takes that for a hand that scrolls. */
  goTo(by: number): void {
    const { twin, view } = this;
    if (Math.abs(by - this.by) > SAME) {
      view[this.isAcross ? "scrollLeft" : "scrollTop"] = by;
    }
    const { part, at } = twin.boxAt(view.parentElement) ?? {};
    if (part && at !== undefined) {
      twin.scrolledTo(part, at);
    }
  }
  private readonly startOf = (element: Element): number =>
    element.getBoundingClientRect()[this.isAcross ? "left" : "top"];
  /** How far something in it begins from where one begins to see it. */
  from(element: Element): number {
    return (this.startOf(element) - this.startOf(this.view)) / this.twin.zoom;
  }
  /** What one sees there first, then what comes behind that, and then what comes before it, the nearest first. */
  seen(): readonly Element[] {
    const { view, startOf, isAcross } = this;
    const { things, whole } = thingsIn(view, startOf);
    const before = things[whole - 1]?.getBoundingClientRect();
    // It can be cut off there, or be out of sight as a whole.
    const isCut = before && before[isAcross ? "right" : "bottom"] > startOf(view) + 1;
    const first = isCut ? whole - 1 : whole;
    return [
      ...things.slice(first, first + MANY),
      ...things.slice(Math.max(0, first - MANY), first).reverse(),
    ];
  }
}
/** Every box that scrolls, from the outside in. */
export const scrollersIn = (twin: Twin): readonly Scroller[] =>
  [...twin.root.querySelectorAll<HTMLElement>(".v")].map((view) => new Scroller(twin, view));
