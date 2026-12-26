// The store for pictures of letters: one canvas with shelves in it. When it's full, the oldest shelf
// goes, and the next pictures get its room.
import type { Piece } from "#engine/shape";

interface Shelf {
  readonly top: number;
  readonly high: number;
  /** The number of the last picture on it. */
  last: number;
}
export class Shelves {
  static readonly WIDE = 4096;
  readonly store = document.createElement("canvas");
  /** The number that the next picture gets. */
  next = 1;
  /** All pictures before this number had to go. */
  gone = 0;
  private readonly shelves: Shelf[] = [];
  /** Where the next picture goes on the last shelf. */
  private left = 0;
  constructor(high: number) {
    this.store.width = Shelves.WIDE;
    this.store.height = high;
  }

  /** Room for one picture. One that is wider or higher than the store gets cut off. */
  add(wide: number, high: number): { readonly piece: Piece; readonly number: number } {
    const size = {
      wide: Math.min(wide, this.store.width),
      high: Math.min(high, this.store.height),
    };
    const shelf = this.shelfFor(size.wide, size.high);
    const piece = { u: this.left, v: shelf.top, ...size };
    this.left += size.wide;
    const number = this.next++;
    shelf.last = number;
    return { piece, number };
  }
  private shelfFor(wide: number, high: number): Shelf {
    const last = this.shelves.at(-1);
    if (last && this.left + wide <= this.store.width && high <= last.high) {
      return last;
    }
    const below = last ? last.top + last.high : 0;
    const top = below + high > this.store.height ? 0 : below;
    this.empty(top, top + high);
    const shelf = { top, high, last: this.next - 1 };
    this.shelves.push(shelf);
    this.left = 0;
    return shelf;
  }
  /** The oldest ones always stand below the last one, so they are the first in the way. */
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
