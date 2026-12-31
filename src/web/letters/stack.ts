// In which order everything is drawn for whoever looks from the side: from the board up, and across all pages. All
// layers are parallel, and nobody looks from behind. So what stands higher is never behind something that stands lower,
// and nobody has to ask what hides what. The tables stay as they are for the front. This is only a list of their
// entries, and it's the same one for as long as no page changes. So a turn costs one draw, however many pages there are.
import type { Block, BlockBuilder } from "#web/letters/compile";
import type { Table } from "#web/letters/table";

/** A page, where its own places begin, and how far above the board it begins itself. */
export interface Floor {
  readonly block: Block;
  readonly place: number;
  readonly floor: number;
}
/** All that is drawn at one height: whatever lies there, or the sides of all slabs that stand on that. */
interface Step {
  readonly key: number;
  readonly from: number;
  readonly to: number;
}
interface Sorted {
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

export class Stack {
  private readonly gl: WebGL2RenderingContext;
  private readonly instances: Table;
  private readonly boxes: Table;
  private readonly buffer: WebGLBuffer;
  private readonly array: WebGLVertexArrayObject;
  private readonly sorted = new WeakMap<Block, Sorted>();
  private known: readonly (Block | number)[] = [];
  private steps: readonly Step[] = [];
  /** How far this picture has come. */
  private at = 0;

  constructor(gl: WebGL2RenderingContext, instances: Table, boxes: Table) {
    [this.gl, this.instances, this.boxes] = [gl, instances, boxes];
    this.buffer = gl.createBuffer();
    this.array = gl.createVertexArray();
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
  }
  /** Works ahead, one page after the other, for so many milliseconds. Says whether all of them are done. */
  prepare(blocks: readonly Block[], builder: BlockBuilder, budgetMs: number): boolean {
    const started = performance.now();
    return blocks.every((block) => {
      const isInTime = performance.now() - started < budgetMs;
      if (isInTime) {
        this.sortedOf(block, builder);
      }
      return isInTime;
    });
  }
  /** Puts these pages in order. When it's the same ones as in the last picture, there is nothing to do. */
  of(floors: readonly Floor[], builder: BlockBuilder): void {
    this.at = 0;
    const now = floors.flatMap(({ block, place, floor }) => [block, place, floor]);
    if (now.length === this.known.length && now.every((one, k) => one === this.known[k])) {
      return;
    }
    this.known = now;
    const all = floors.map(({ block }) => this.sortedOf(block, builder));
    /** So much later all of a page comes that begins above the board, or so much earlier. */
    const later = floors.map(({ floor }) => floor * 2);
    const keys = new Set(
      all.flatMap(({ steps }, k) => steps.map(({ key }) => key + (later[k] ?? 0))),
    );
    const data = new Uint32Array(all.reduce((sum, { entries }) => sum + entries.length, 0));
    /** Which step of each page comes next. */
    const next = all.map(() => 0);
    const steps: Step[] = [];
    let to = 0;
    for (const key of [...keys].sort((one, two) => one - two)) {
      const from = to;
      for (const [k, sorted] of all.entries()) {
        const step = sorted.steps[next[k] ?? 0];
        if (step && step.key + (later[k] ?? 0) === key) {
          next[k] = (next[k] ?? 0) + 1;
          const { place, floor } = floors[k] as Floor;
          for (let at = step.from; at < step.to; at += 2) {
            data[to++] = sorted.entries[at] as number;
            data[to++] = ((sorted.entries[at + 1] as number) + (floor << 17)) | place;
          }
        }
      }
      steps.push({ key, from: from / 2, to: to / 2 });
    }
    this.steps = steps;
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }
  /** Draws what isn't drawn yet, up to where `key` begins. */
  draw(key = Number.POSITIVE_INFINITY): void {
    const { gl, steps, at } = this;
    let to = at;
    while (to < steps.length && (steps[to] as Step).key < key) {
      to++;
    }
    const [first, last] = [steps[at], steps[to - 1]];
    this.at = to;
    if (!first || !last || to === at) {
      return;
    }
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 0, first.from * 8);
    // The sides of a slab are a strip around a corner. Whatever has four corners uses its last one three times.
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 6, last.to - first.from);
  }
  close(): void {
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteVertexArray(this.array);
  }

  /** One page from the board up. What stands at the same height keeps its order. */
  private sortedOf(block: Block, { heights }: BlockBuilder): Sorted {
    const before = this.sorted.get(block);
    if (before) {
      return before;
    }
    const { u32 } = this.instances;
    const { u32: boxes } = this.boxes;
    const { start } = block.room;
    const end = start + block.letterCount + block.boxCount;
    const steps = new Map<number, number[]>();
    const add = (key: number, entry: number, own: number): void => {
      const step = steps.get(key);
      if (step) {
        step.push(entry, own << 16);
      } else {
        steps.set(key, [entry, own << 16]);
      }
    };
    for (let at = start; at < end; at++) {
      const own = heights[at] ?? 0;
      const height = own >> 1;
      const isBox = (u32[at * 4 + 3] as number) >>> 30 !== 0;
      const thick = isBox ? (boxes[(u32[at * 4 + 2] as number) * 8 + 7] as number) : 0;
      if (thick > 0) {
        add((height - thick) * 2 + SIDES, (at | IS_SIDES) >>> 0, own);
      }
      add(height * 2 + FACE, at, own);
    }
    const all = [...steps].sort(([one], [two]) => one - two);
    let from = 0;
    const found: Sorted = {
      steps: all.map(([key, { length }]) => ({ key, from, to: (from += length) })),
      entries: Uint32Array.from(all.flatMap(([, entries]) => entries)),
    };
    this.sorted.set(block, found);
    return found;
  }
}
