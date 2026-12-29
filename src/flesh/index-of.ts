// Which shapes of a picture belong to which box of the page. Beside the kind of each shape stands the number of its
// box, and its place says in which part of the page that is.
import type { Shot } from "#engine/flesh";
import type { Part } from "#engine/given";
import type { Places } from "#engine/places";
import { BEAM, CROSSED, type Rect, SHAPE, type Shapes } from "#engine/shape";
import { isBeside, isBox, kindOf, RICH } from "#flesh/numbers";

/** The shapes of one box, in the order in which they're drawn. */
export interface Own {
  readonly boxes: number[];
  readonly words: number[];
  readonly lights: number[];
}
type Home = Shot["parts"][number];
/** All of them in one picture: by the part of the page, and by the number of the box in it. */
export class Index {
  readonly shapes: Shapes;
  readonly places: Places;
  private readonly parts = new Map<Part, Own[]>();
  /** The part that a place belongs to, and where that begins. */
  private readonly homes: Home[] = [];
  private readonly firsts: ReadonlyMap<Part, number>;
  private readonly nth: number[] = [];
  constructor({ shapes, places, parts }: Shot) {
    [this.shapes, this.places] = [shapes, places];
    this.firsts = new Map(parts.map(({ part, first }) => [part, first]));
    for (const [k, home] of parts.entries()) {
      this.homes.length = home.first;
      this.homes.push(
        ...Array(Math.max(0, (parts[k + 1]?.first ?? places.count) - home.first)).fill(home),
      );
      this.parts.set(home.part, []);
    }
    for (let shape = 0; shape < shapes.count; shape++) {
      const kind = kindOf(shapes, shape);
      if (!isBeside(kind)) {
        const { boxes, words, lights } = this.ownOf(shape);
        const all = isBox(kind) ? boxes : kind >= BEAM ? lights : words;
        this.nth[shape] = all.push(shape) - 1;
      }
    }
  }
  homeOf(place: number): Home {
    return this.homes[place] as Home;
  }
  /** Which one it is among those of the same sort in its box. */
  nthOf(shape: number): number {
    return this.nth[shape] ?? 0;
  }
  firstOf(part: Part): number | undefined {
    return this.firsts.get(part);
  }
  ownOf(shape: number): Own {
    const { part } = this.homeOf(placeOf(this.shapes, shape));
    const all = this.parts.get(part) ?? [];
    return (all[numberOf(this.shapes, shape)] ??= { boxes: [], words: [], lights: [] });
  }
  find(part: Part, at: number): Own | undefined {
    return this.parts.get(part)?.[at];
  }
  rectOf(shape: number): Rect {
    const at = shape * SHAPE;
    const [x = 0, y = 0, wide = 0, high = 0] = this.shapes.floats.subarray(at, at + 4);
    return { x, y, wide, high };
  }
  /** Where a box itself stands. Its name, or the shade of a dialog, can come with it. */
  anchorOf({ boxes }: Own): Rect | undefined {
    const isIt = (shape: number): boolean => [RICH, CROSSED].includes(kindOf(this.shapes, shape));
    const own = boxes.find(isIt) ?? boxes[0];
    return own === undefined ? undefined : this.rectOf(own);
  }
}
export const placeOf = ({ words }: Shapes, shape: number): number =>
  (words[shape * SHAPE + 5] ?? 0) & 0xffff;
export const numberOf = ({ words }: Shapes, shape: number): number =>
  (words[shape * SHAPE + 5] ?? 0) >>> 20;
