// Which shapes of a picture belong to which box of the page. Beside the kind of each shape stands the number of its
// box, and its place says in which part of the page that is.
import type { Shot } from "#engine/flesh";
import type { Part } from "#engine/given";
import type { Places } from "#engine/places";
import { BEAM, CROSSED, type Point, type Rect, SHAPE, type Shapes } from "#engine/shape";
import { isBeside, isBox, kindOf, RICH } from "#flesh/numbers";

/** What code draws has the number of its box as well. So beside that box, it stands so much further. */
const APART = 4096;
/** The shapes of one box, in the order in which they're drawn. */
export interface Own {
  readonly boxes: number[];
  readonly words: number[];
  readonly lights: number[];
}
/** A part of the page, where its places begin, and what it has of each box, by its number. */
type Home = Shot["parts"][number] & { readonly all: Own[] };
/** All shapes of one picture, by what they belong to. */
export class Index {
  readonly shapes: Shapes;
  readonly places: Places;
  private readonly parts = new Map<Part, Home>();
  /** The part that a place belongs to. */
  private readonly homes: Home[];
  private readonly nth: number[] = [];
  /** Where each line of words, or picture, says which piece it is. */
  readonly letters: number[] = [];
  /** How far all that has a place is from where it was drawn, because the page scrolls by itself now. */
  readonly shifts: Point[] = [];
  constructor({ shapes, places, parts }: Shot) {
    [this.shapes, this.places] = [shapes, places];
    this.homes = Array<Home>(places.count);
    for (const part of parts) {
      const home = { ...part, all: [] };
      this.parts.set(part.part, home);
      // The next one begins where this one ends.
      this.homes.fill(home, home.first);
    }
    for (let shape = 0; shape < shapes.count; shape++) {
      const kind = kindOf(shapes, shape);
      if (!isBeside(kind)) {
        const { boxes, words, lights } = this.ownOf(shape);
        const all = isBox(kind) ? boxes : kind >= BEAM ? lights : words;
        this.nth[shape] = all.push(shape) - 1;
        if (all === words) {
          this.letters.push(shape * SHAPE + 4);
        }
      }
    }
  }
  homeOf(place: number): Home {
    return this.homes[place] as Home;
  }
  homeFor(part: Part): Home | undefined {
    return this.parts.get(part);
  }
  /** Whether this is one of the places that a part has. */
  isIn(part: Part, place: number): boolean {
    return this.homes[place]?.part === part;
  }
  /** Which one it is among those of the same sort in its box. */
  nthOf(shape: number): number {
    return this.nth[shape] ?? 0;
  }
  /** Whether something counts from the corner of its own box, as what code draws does. It goes along with that by itself. */
  isApart(place: number): boolean {
    const { part, first } = this.homeOf(place);
    const { scrollers, placed } = part.list;
    return place - first > scrollers.length + placed.length;
  }
  ownOf(shape: number): Own {
    const place = placeOf(this.shapes, shape);
    const { all } = this.homeOf(place);
    const at = numberOf(this.shapes, shape) + (this.isApart(place) ? APART : 0);
    return (all[at] ??= { boxes: [], words: [], lights: [] });
  }
  /** What a part has of a box, by its number. With `isApart`, that's what code has drawn there. */
  find(part: Part, at: number, isApart: boolean): Own | undefined {
    return this.parts.get(part)?.all[at + (isApart ? APART : 0)];
  }
  /** Whether it's the one with which all that a box has begins. */
  isFirst(shape: number): boolean {
    const { boxes, lights } = this.ownOf(shape);
    return (boxes[0] ?? lights[0]) === shape;
  }
  rectOf(shape: number): Rect {
    const at = shape * SHAPE;
    const [x = 0, y = 0, wide = 0, high = 0] = this.shapes.floats.subarray(at, at + 4);
    const [across = 0, down = 0] = this.shifts[placeOf(this.shapes, shape)] ?? [];
    return { x: x + across, y: y + down, wide, high };
  }
  /** The shape of a box itself. Its name, or the shade of a dialog, can come with it. */
  boxOf(own: Own | undefined): number | undefined {
    const isIt = (shape: number): boolean => [RICH, CROSSED].includes(kindOf(this.shapes, shape));
    return own?.boxes.find(isIt) ?? own?.boxes[0];
  }
  /** Where that stands. */
  anchorOf(own: Own | undefined): Rect | undefined {
    const box = this.boxOf(own);
    return box === undefined ? undefined : this.rectOf(box);
  }
}
export const placeOf = ({ words }: Shapes, shape: number): number =>
  (words[shape * SHAPE + 5] ?? 0) & 0xffff;
export const numberOf = ({ words }: Shapes, shape: number): number =>
  (words[shape * SHAPE + 5] ?? 0) >>> 20;
