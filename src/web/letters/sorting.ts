// The entries of a page, or of a box that stands turned, on their way into the order in which they're drawn from the side.

/** All that is drawn at one height: whatever lies there, or the sides of all slabs that stand on that. */
export interface Step {
  readonly key: number;
  readonly from: number;
  readonly to: number;
}
export interface Sorted {
  readonly steps: readonly Step[];
  /**
   * Two numbers for each: the entry, and how high it stands with the bit for a label. The shader wants them like that. The height
   * has 15 bits with a sign, because a page can lie below the board.
   */
  readonly entries: Uint32Array;
}
const IS_SIDES = 0x80000000;
/** The sides of a slab begin at its foot, and that stands on something. */
const [FACE, SIDES] = [0, 1];
/** Everything below this height, for `Stack.draw`. */
export const below = (height: number): number => height * 2 + FACE;

export class Sorting {
  private readonly steps = new Map<number, number[]>();
  /** With 1 for `label`, it only stands on the edge of a box. */
  add(entry: number, height: number, thick: number, label: number): void {
    const own = ((height << 1) | label) << 16;
    if (thick > 0) {
      this.put((height - thick) * 2 + SIDES, (entry | IS_SIDES) >>> 0, own);
    }
    this.put(height * 2 + FACE, entry, own);
  }
  private put(key: number, entry: number, own: number): void {
    const step = this.steps.get(key);
    if (step) {
      step.push(entry, own);
    } else {
      this.steps.set(key, [entry, own]);
    }
  }
  /** All of them from below to above. What stands at the same height keeps its order. */
  done(): Sorted {
    const all = [...this.steps].sort(([one], [two]) => one - two);
    let from = 0;
    return {
      steps: all.map(([key, { length }]) => ({ key, from, to: (from += length) })),
      entries: Uint32Array.from(all.flatMap(([, entries]) => entries)),
    };
  }
}
