import { type Drawing, find, type Spot, spots } from "./tree";

/** A drawing and what the questions and the changes want to know about it. */
export class Sheet {
  readonly all: readonly Spot[];
  readonly names: readonly string[];
  private readonly often = new Map<string, number>();

  constructor(readonly drawing: Drawing) {
    this.all = spots(drawing);
    this.names = [...new Set(this.all.map(({ box }) => box.name))];
    for (const { box } of this.all) {
      const name = box.name.toLowerCase();
      this.often.set(name, (this.often.get(name) ?? 0) + 1);
    }
  }

  /** How many boxes have this name. */
  count(name: string): number {
    return this.often.get(name.toLowerCase()) ?? 0;
  }

  /** Whether no other box has its name, so that a question can ask about it. */
  alone({ box }: Spot): boolean {
    return this.count(box.name) === 1;
  }

  at(path: string): Spot {
    return find(this.all, path);
  }

  /** What stands in a box. What lies over something doesn't stand anywhere. */
  flow(spot: Spot): Spot[] {
    return this.all.filter((kid) => kid.parent === spot && kid.box.over === undefined);
  }

  /** What one wording writes inside a box because it lies over something. */
  lifted(spot: Spot): Spot[] {
    return this.all.filter(
      ({ box, parent }) => box.over !== undefined && (parent === spot || box.over === spot.path),
    );
  }

  /** The screen or the outermost box that a box is in. */
  outermost(spot: Spot): Spot {
    return spot.parent ? this.outermost(spot.parent) : spot;
  }

  /** Where the arrows end that start at a box. */
  after(spot: Spot): Spot[] {
    const ends = this.drawing.arrows.filter(({ from }) => from === spot.path).map(({ to }) => to);
    return [...new Set(ends)].map((path) => this.at(path));
  }

  /** Where the arrows start that end at a box. */
  before(spot: Spot): Spot[] {
    const starts = this.drawing.arrows.filter(({ to }) => to === spot.path).map(({ from }) => from);
    return [...new Set(starts)].map((path) => this.at(path));
  }
}
