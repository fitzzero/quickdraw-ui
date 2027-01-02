// What stands in the tables on the graphics card. A list of shapes that is the same as in the last picture stays
// where it is there.
import { SHAPE, type Shapes } from "#engine/shape";
import type { Eye } from "#web/letters/aside";
import { type Block, BlockBuilder, type Room, STYLE_LIMIT } from "#web/letters/compile";
import { LETTERS_TAG, type Letters } from "#web/letters/letters";
import type { Table } from "#web/letters/table";

/** One box of a page that stands turned, or a copy of it. All shapes with this tag stand on it. */
export interface OnTurned {
  readonly tag: number;
  /** On a copy, only those whose places are between these two, counted from where the places of the page begin. */
  readonly places?: readonly [first: number, end: number] | undefined;
  /** How high its lower side is where its middle is, and so far it has risen for its lower edge. */
  readonly foot: number;
  readonly lift: number;
  /** The one of these that it stands on itself, by its number in the list, or -1. */
  readonly on: number;
}
/** A list of shapes, and where its own places begin in the table of places. */
export interface Layer {
  readonly shapes: Shapes;
  readonly place: number;
  /**
   * From the side, the shapes of a page stand above the board, each of them as high as it says. All pages follow each
   * other, and whatever else there is lies flat below them or over them.
   */
  readonly isPage?: boolean;
  /** So far above the board it begins, in whole pixels of the page. Below zero, it's below the board. */
  readonly floor?: number;
  /** The same list for as long as its shapes are the same. */
  readonly turned?: readonly OnTurned[];
  /** Something flat that comes after the pages is still drawn before whatever of them is at this height or above it. */
  readonly height?: number;
  /** It lies flat on a box that stands turned, and this is from where one looks at that. */
  readonly eye?: Eye;
}

export class Blocks {
  private readonly letters: Letters;
  private readonly instances: Table;
  private readonly boxes: Table;
  readonly builder: BlockBuilder;
  private known = new WeakMap<Shapes, Block>();
  /** From here on, both tables are free. */
  private end = 0;
  private boxEnd = 0;

  constructor(letters: Letters, instances: Table, styles: Table, boxes: Table) {
    [this.letters, this.instances, this.boxes] = [letters, instances, boxes];
    this.builder = new BlockBuilder(letters, instances, styles, boxes);
  }

  /** One for each of these lists. Only those that changed since the last time are written anew. */
  of(layers: readonly Layer[]): readonly Block[] {
    const blocks = this.all(layers, false);
    if (blocks) {
      return blocks;
    }
    // The tables are full. Whatever isn't in this picture goes, such as pages that somebody has deleted.
    this.known = new WeakMap();
    [this.end, this.boxEnd] = [0, 0];
    this.builder.reset();
    return this.all(layers, true) ?? [];
  }
  private all(layers: readonly Layer[], canGrow: boolean): readonly Block[] | undefined {
    const blocks: Block[] = [];
    for (const { shapes } of layers) {
      const block = this.blockOf(shapes, canGrow);
      if (!block) {
        return undefined;
      }
      blocks.push(block);
    }
    return blocks;
  }
  private blockOf(shapes: Shapes, canGrow: boolean): Block | undefined {
    const before = this.known.get(shapes);
    if (before?.turn === shapes.turn && before.count === shapes.count) {
      return before;
    }
    if (this.builder.styleCount > STYLE_LIMIT * 0.75 && !canGrow) {
      return undefined;
    }
    const needed = countTargets(shapes, this.letters);
    const isRoom =
      before && needed.entries <= before.room.entries && needed.boxes <= before.room.boxes;
    const room = isRoom ? before.room : this.take(needed, canGrow);
    const block = room && { ...this.builder.build(shapes, room), room };
    if (block) {
      this.known.set(shapes, block);
    }
    return block;
  }
  /** A new piece, a bit larger than needed. Mostly a list gets a few more shapes soon. */
  private take(needed: Pick<Room, "entries" | "boxes">, canGrow: boolean): Room | undefined {
    const { instances, boxes, end, boxEnd } = this;
    const [entries, boxCount] = [needed.entries, needed.boxes].map((size) =>
      Math.ceil(size * 1.25 + 8),
    ) as [number, number];
    const isFull = end + entries > instances.size || (boxEnd + boxCount) * 2 > boxes.size;
    if (isFull && !canGrow) {
      return undefined;
    }
    instances.room(end + entries);
    boxes.room((boxEnd + boxCount) * 2);
    [this.end, this.boxEnd] = [end + entries, boxEnd + boxCount];
    return { start: end, entries, boxStart: boxEnd, boxes: boxCount };
  }
}

function countTargets(shapes: Shapes, letters: Letters): Pick<Room, "entries" | "boxes"> {
  const { words, count } = shapes;
  let entries = 0;
  let boxes = 0;
  for (let i = 0; i < count; i++) {
    const at = i * SHAPE;
    if (words[at + 8] === LETTERS_TAG) {
      const run = letters.runs[words[at + 4] ?? 0];
      entries += run?.units.length ?? 0;
    } else {
      entries++;
      boxes++;
    }
  }
  return { entries, boxes };
}
