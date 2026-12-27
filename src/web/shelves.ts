// Finds room for pictures in a store of a fixed size, on shelves. When it's full, the oldest shelf goes,
// and the next pictures get its room. In a list, words and faces take turns, and a face is about twice as high. So each
// of the two has a shelf of its own, or half of the store would stay empty, and travel to the painter all the same.
import type { Piece } from "#engine/shape";

interface Shelf {
  readonly top: number;
  readonly high: number;
  /** Where the next picture goes. */
  left: number;
  /** The number of the last picture on it. */
  last: number;
}
/** What stands together on a shelf. */
export type Sort = "words" | "faces";
export class Shelves {
  /** The number that the next picture gets. */
  next: number;
  /** All pictures before this number had to go. */
  gone: number;
  readonly wide: number;
  readonly high: number;
  private readonly shelves: Shelf[] = [];
  /** The ones that get the next pictures. */
  private readonly open = new Map<Sort, Shelf>();
  /** `next` goes on where other shelves have ended. All pictures on those are gone. */
  constructor(wide: number, high: number, next = 1) {
    [this.wide, this.high] = [wide, high];
    [this.next, this.gone] = [next, next === 1 ? 0 : next];
  }

  /** Room for one picture. One that is wider or higher than the whole store gets cut off. */
  add(
    wide: number,
    high: number,
    sort: Sort = "words",
  ): { readonly piece: Piece; readonly number: number } {
    const size = { wide: Math.min(wide, this.wide), high: Math.min(high, this.high) };
    const shelf = this.shelfFor(size.wide, size.high, sort);
    const piece = { u: shelf.left, v: shelf.top, ...size };
    shelf.left += size.wide;
    const number = this.next++;
    shelf.last = number;
    return { piece, number };
  }
  private shelfFor(wide: number, high: number, sort: Sort): Shelf {
    const own = this.open.get(sort);
    if (own && own.left + wide <= this.wide && high <= own.high) {
      return own;
    }
    const last = this.shelves.at(-1);
    const below = last ? last.top + last.high : 0;
    const isFull = below + high > this.high;
    if (isFull) {
      // What is left down there is older than everything above, so it goes first.
      this.empty(below, this.high);
    }
    const top = isFull ? 0 : below;
    this.empty(top, top + high);
    const shelf = { top, high, left: 0, last: this.next - 1 };
    this.shelves.push(shelf);
    this.open.set(sort, shelf);
    return shelf;
  }
  /** The oldest ones always stand right below the newest, so they're the first in the way. */
  private empty(top: number, bottom: number): void {
    for (let [first] = this.shelves; first; [first] = this.shelves) {
      if (first.top >= bottom || first.top + first.high <= top) {
        return;
      }
      // The other sort may have gone on filling an older one, so the newest number counts.
      this.gone = Math.max(this.gone, first.last + 1);
      this.shelves.shift();
      for (const [sort, shelf] of this.open) {
        if (shelf === first) {
          this.open.delete(sort);
        }
      }
    }
  }
}
