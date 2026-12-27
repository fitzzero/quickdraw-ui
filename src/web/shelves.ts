// Finds room for pictures in a store of a fixed size, on shelves. When it's full, the oldest shelf goes,
// and the next pictures get its room.
import type { Piece } from "#engine/shape";

interface Shelf {
  readonly top: number;
  readonly high: number;
  /** The number of the last picture on it. */
  last: number;
}
export class Shelves {
  /** The number that the next picture gets. */
  next: number;
  /** All pictures before this number had to go. */
  gone: number;
  readonly wide: number;
  readonly high: number;
  private readonly shelves: Shelf[] = [];
  /** Where the next picture goes on the last shelf. */
  private left = 0;
  /** `next` goes on where other shelves have ended. All pictures on those are gone. */
  constructor(wide: number, high: number, next = 1) {
    [this.wide, this.high] = [wide, high];
    [this.next, this.gone] = [next, next === 1 ? 0 : next];
  }

  /** Room for one picture. One that is wider or higher than the whole store gets cut off. */
  add(wide: number, high: number): { readonly piece: Piece; readonly number: number } {
    const size = { wide: Math.min(wide, this.wide), high: Math.min(high, this.high) };
    const shelf = this.shelfFor(size.wide, size.high);
    const piece = { u: this.left, v: shelf.top, ...size };
    this.left += size.wide;
    const number = this.next++;
    shelf.last = number;
    return { piece, number };
  }
  private shelfFor(wide: number, high: number): Shelf {
    const last = this.shelves.at(-1);
    if (last && this.left + wide <= this.wide && high <= last.high) {
      return last;
    }
    const below = last ? last.top + last.high : 0;
    const top = below + high > this.high ? 0 : below;
    this.empty(top, top + high);
    const shelf = { top, high, last: this.next - 1 };
    this.shelves.push(shelf);
    this.left = 0;
    return shelf;
  }
  /** The oldest ones always stand right below the newest, so they're the first in the way. */
  private empty(top: number, bottom: number): void {
    for (let [first] = this.shelves; first; [first] = this.shelves) {
      if (first.top >= bottom || first.top + first.high <= top) {
        return;
      }
      this.gone = first.last + 1;
      this.shelves.shift();
    }
  }
}
