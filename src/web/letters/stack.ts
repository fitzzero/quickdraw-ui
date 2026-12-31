// In which order everything is drawn for whoever looks from the side: from the board up, and across all pages. All
// layers are parallel, and nobody looks from behind. So what stands higher is never behind something that stands lower,
// and nobody has to ask what hides what. The tables stay as they are for the front. This is only a list of their
// entries, and it's the same one for as long as no page changes. So a turn costs one draw, however many pages there are.
// A box that stands turned isn't parallel to the others. So all that is on it has a list of its own, from that box up, and
// is drawn in one go when its turn comes.
import type { Eye, Standing } from "#web/letters/aside";
import type { OnTurned } from "#web/letters/blocks";
import { type Block, type BlockBuilder, TAG } from "#web/letters/compile";
import { type Sorted, Sorting, type Step } from "#web/letters/sorting";
import type { Table } from "#web/letters/table";

export { below } from "#web/letters/sorting";

/** A page, where its own places begin, and how far above the board it begins itself. */
export interface Floor {
  readonly block: Block;
  readonly place: number;
  readonly floor: number;
  /** Which of its boxes stand turned, and the number of its layer, by which `Standing` knows it. */
  readonly turned?: readonly OnTurned[];
  readonly layer?: number;
}
/** A page without its turned boxes, and each of those by itself, and what one sees of it from behind. */
interface Split {
  readonly by: Floor["turned"];
  readonly flat: Sorted;
  readonly turned: readonly { readonly front: Sorted; readonly back: Sorted }[];
}
/** The board or a turned box, how far the picture has come there, and which of those that stand on it comes next. */
interface Space {
  readonly eye?: Eye;
  readonly steps: readonly Step[];
  readonly turned: readonly Standing[];
  at: number;
  next: number;
}
const NONE: readonly OnTurned[] = [];
const newSpace = (steps: readonly Step[], eye?: Eye, turned: readonly Standing[] = []): Space => ({
  ...(eye && { eye }),
  steps,
  turned,
  at: 0,
  next: 0,
});

export class Stack {
  private readonly gl: WebGL2RenderingContext;
  private readonly instances: Table;
  private readonly boxes: Table;
  private readonly buffer: WebGLBuffer;
  private readonly array: WebGLVertexArrayObject;
  private readonly sorted = new WeakMap<Block, Split>();
  private known: readonly unknown[] = [];
  private steps: readonly Step[] = [];
  /** Where the entries of each turned box are in the buffer, by its layer and its number there. */
  private turned = new Map<
    number,
    readonly { readonly front: readonly Step[]; readonly back: readonly Step[] }[]
  >();
  private board: Space = newSpace([]);
  /** Says from where one looks at whatever comes next. */
  private look: (eye: Eye) => void = () => undefined;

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
  prepare(floors: readonly Floor[], builder: BlockBuilder, budgetMs: number): boolean {
    const started = performance.now();
    return floors.every((floor) => {
      const isInTime = performance.now() - started < budgetMs;
      if (isInTime) {
        this.splitOf(floor, builder);
      }
      return isInTime;
    });
  }
  /** Puts these pages in order for the next picture. When it's the same ones as in the last one, there is nothing to do. */
  of(floors: readonly Floor[], builder: BlockBuilder): void {
    this.sort(floors, builder);
    this.board = newSpace(this.steps);
  }
  private sort(floors: readonly Floor[], builder: BlockBuilder): void {
    const now = floors.flatMap(({ block, place, floor, turned, layer }) => [
      ...[block, place, floor, turned, layer],
    ]);
    if (now.length === this.known.length && now.every((one, k) => one === this.known[k])) {
      return;
    }
    this.known = now;
    const all = floors.map((floor) => this.splitOf(floor, builder));
    const lists = all.flatMap(({ flat, turned }) => [
      flat,
      ...turned.flatMap(({ front, back }) => [front, back]),
    ]);
    const data = new Uint32Array(lists.reduce((sum, { entries }) => sum + entries.length, 0));
    let to = 0;
    /** One step of a page goes behind all that is there already. */
    const put = ({ entries }: Sorted, step: Step, { place }: Floor, floor: number): void => {
      for (let at = step.from; at < step.to; at += 2) {
        data[to++] = entries[at] as number;
        data[to++] = ((entries[at + 1] as number) + (floor << 17)) | place;
      }
    };
    this.steps = merged(floors, all, put, () => to / 2);
    const alone = (sorted: Sorted, floor: Floor): readonly Step[] =>
      sorted.steps.map((step) => {
        const from = to / 2;
        put(sorted, step, floor, 0);
        return { key: step.key, from, to: to / 2 };
      });
    this.turned = new Map(
      floors.map((floor, k) => [
        floor.layer ?? k,
        (all[k] as Split).turned.map(({ front, back }) => ({
          front: alone(front, floor),
          back: alone(back, floor),
        })),
      ]),
    );
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }
  /** Where the turned boxes of these pages stand in this picture. `look` says it to whoever draws them. */
  turn(eye: Eye, turned: readonly Standing[], look: (eye: Eye) => void): void {
    [this.board, this.look] = [newSpace(this.steps, eye, turned), look];
  }
  /** Draws what isn't drawn yet, up to where `key` begins. */
  draw(key = Number.POSITIVE_INFINITY): void {
    this.drawIn(this.board, key);
  }
  private drawIn(space: Space, key: number): void {
    for (let one = space.turned[space.next]; one && one.key < key; ) {
      this.drawFlat(space, one.key);
      const { eye, inside, isBack } = one;
      const { front = [], back = [] } = this.turned.get(one.layer)?.[one.nth] ?? {};
      this.look(eye);
      const own = isBack ? newSpace(back, eye) : newSpace(front, eye, inside);
      this.drawIn(own, Number.POSITIVE_INFINITY);
      if (space.eye) {
        this.look(space.eye);
      }
      one = space.turned[++space.next];
    }
    this.drawFlat(space, key);
  }
  /** All that lies parallel to the board, or to the turned box on which it is. */
  private drawFlat(space: Space, key: number): void {
    const { gl } = this;
    const { steps, at } = space;
    let to = at;
    while (to < steps.length && (steps[to] as Step).key < key) {
      to++;
    }
    const [first, last] = [steps[at], steps[to - 1]];
    space.at = to;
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

  /** One page from the board up, and each of its turned boxes from that box up. What stands at the same height keeps its order. */
  private splitOf({ block, turned = NONE }: Floor, { heights }: BlockBuilder): Split {
    const before = this.sorted.get(block);
    if (before?.by === turned) {
      return before;
    }
    const { u32 } = this.instances;
    const { u32: boxes } = this.boxes;
    const { start } = block.room;
    const end = start + block.letterCount + block.boxCount;
    const flat = new Sorting();
    const all = turned.map(() => ({ front: new Sorting(), back: new Sorting() }));
    const find = finderIn(turned);
    for (let at = start; at < end; at++) {
      const own = heights[at] ?? 0;
      const label = own & 1;
      let height = (own >>> 1) & 0xffff;
      const isBox = (u32[at * 4 + 3] as number) >>> 30 !== 0;
      const thick = isBox ? (boxes[(u32[at * 4 + 2] as number) * 8 + 7] as number) : 0;
      let nth = own >>> TAG === 0 ? -1 : find(own >>> TAG, (u32[at * 4 + 3] as number) & 0xffff);
      // What is lower than such a box lies flat below it: only the shade between a dialog and its page does.
      for (let one = turned[nth]; one; one = turned[nth]) {
        if (height >= one.foot) {
          height -= one.foot;
          break;
        }
        [height, nth] = [height - one.lift, one.on];
      }
      const { front, back } = all[nth] ?? { front: flat, back: undefined };
      front.add(at, height, thick, label);
      if (back && isBox && label === 0 && height === thick) {
        // Only the box itself begins that low. Its name and all that is on it are on the other side.
        back.add(at, height, thick, label);
      }
    }
    const found: Split = {
      by: turned,
      flat: flat.done(),
      turned: all.map(({ front, back }) => ({ front: front.done(), back: back.done() })),
    };
    this.sorted.set(block, found);
    return found;
  }
}

/** All pages in one order, from the lowest step of all to the highest. */
function merged(
  floors: readonly Floor[],
  all: readonly Split[],
  put: (sorted: Sorted, step: Step, floor: Floor, by: number) => void,
  now: () => number,
): readonly Step[] {
  /** So much later all of a page comes that begins above the board, or so much earlier. */
  const later = floors.map(({ floor }) => floor * 2);
  const keys = new Set(
    all.flatMap(({ flat }, k) => flat.steps.map(({ key }) => key + (later[k] ?? 0))),
  );
  /** Which step of each page comes next. */
  const next = all.map(() => 0);
  const steps: Step[] = [];
  for (const key of [...keys].sort((one, two) => one - two)) {
    const from = now();
    for (const [k, { flat }] of all.entries()) {
      const step = flat.steps[next[k] ?? 0];
      if (step && step.key + (later[k] ?? 0) === key) {
        next[k] = (next[k] ?? 0) + 1;
        const floor = floors[k] as Floor;
        put(flat, step, floor, floor.floor);
      }
    }
    steps.push({ key, from, to: now() });
  }
  return steps;
}
/** Finds the number of a turned box by its tag, and by a place of what is on it. */
function finderIn(turned: readonly OnTurned[]): (tag: number, place: number) => number {
  const numbers = new Map<number, number[]>();
  for (const [nth, { tag }] of turned.entries()) {
    // The box itself comes before its copies in the list, and has all that is on none of those. So here it's the last one.
    numbers.set(tag, [nth, ...(numbers.get(tag) ?? [])]);
  }
  return (tag, place) =>
    numbers.get(tag)?.find((nth) => {
      const [first, end] = turned[nth]?.places ?? [0, Infinity];
      return place >= first && place < end;
    }) ?? -1;
}
