// Draws the boxes of a page of which some have a thickness, and knows how far each of them has come toward the hand. A
// thing has a place of its own, and so does everything in it: words, faces and buttons. So all of that goes along with it,
// and while it only leans, no shape on the page is made anew.
import type { View } from "#engine/frame";
import type { Part } from "#engine/given";
import type { Cell, Cells } from "#engine/page";
import { PLACE, type Places } from "#engine/places";
import { type Rect, SHAPE, type Shapes } from "#engine/shape";
import { Tailor } from "#flesh/dresser";
import { kindOf, mixColor, MORE, type Numbers, put } from "#flesh/numbers";
import type { Settled } from "#skin/skin";
import { onto, type Pose, poseOf } from "#solid/lean";
import { STANDS } from "#solid/shader";

/** Behind the numbers of a flat box: how thick it is, how far it has come, and by how much it leans. They glide as well. */
const THICK = 18;
/** Among those: how far its shadow falls, and how soft that is. */
const [FALLS, SOFT] = [12, 13];
/** With each pixel that it comes nearer, its shadow gets softer by so many. */
const SOFTER = 1.5;

/** How far a thing has come, and by how much it leans at most. */
type Risen = readonly [rises: number, leans: number];
/** What stands at a place: a thing, by its number, and where that would be if it didn't lean. */
type Own = readonly [thing: number, place: number];

const known = new WeakMap<Cells, readonly number[]>();
/** For each box the thing that it is or that it's in, by its number, or -1. */
function thingsOf(list: Cells): readonly number[] {
  const things = known.get(list) ?? find(list);
  known.set(list, things);
  return things;
}
function find({ cells }: Cells): readonly number[] {
  const things = cells.map(() => -1);
  for (const { at, end, look, rows, box, holds } of cells) {
    const { hover, press } = look.states ?? {};
    // Of a switch, only the knob comes and goes. And a list is as many things as it has rows.
    const isOne = !rows && (box.kind !== "toggle" || holds);
    if (isOne && [hover, press].some((state) => state?.rises || state?.leans)) {
      things.fill(at, at, end);
    }
  }
  return things;
}

export class Carpenter extends Tailor {
  private readonly risen = new WeakMap<Part, Map<number, Risen>>();
  private readonly owns = new WeakMap<Part, readonly Own[]>();
  private mouse: readonly [x: number, y: number] | undefined;

  // --- one box

  protected override numbersOf(state: Settled, look: Cell["look"]): Numbers {
    const { rises = 0, leans = 0 } = state;
    return [...super.numbersOf(state, look), look.thick ?? 0, rises, leans];
  }
  protected override put(part: Part, cell: Cell, rect: Rect, shapes: Shapes, all: Numbers): void {
    const [thick = 0, rises = 0, leans = 0] = all.slice(THICK);
    const own = this.risen.get(part) ?? new Map<number, Risen>();
    this.risen.set(part, own);
    own.set(cell.at, [rises, leans]);
    const from = shapes.count;
    // Its shadow stays where the page is, however far it comes.
    const more = (k: number): number =>
      k === FALLS ? rises : k === SOFT ? Math.max(0, rises) * SOFTER : 0;
    super.put(part, cell, rect, shapes, rises === 0 ? all : all.map((one, k) => one + more(k)));
    thicken(shapes, from, thick + Math.min(0, rises));
  }
  /** It stands on its track, and goes into that while somebody presses. */
  knob(part: Part, cell: Cell, rect: Rect, shapes: Shapes): void {
    const { place, look } = cell;
    const to = this.stateOf(part, cell);
    if (!to) {
      return;
    }
    const [all] = this.now(part, cell, to);
    const [thick = 0, risen = 0] = all.slice(THICK);
    // One that is on stands out as far as one that is off.
    const rises = to === look.states?.on ? 0 : risen;
    const [, , , ink = 0] = all;
    const [light, edge] = [0.25, 0.55].map((white) => mixColor(ink, WHITE, white));
    const from = shapes.count;
    put(shapes, { ...rect, y: rect.y - rises - 1 }, place, [
      ...[light ?? ink, ink, mixColor(ink, BLACK, 0.2), edge ?? ink, edge ?? ink, ink],
      ...[KNOB, 0, 0, 1, 0, 1, 1 + Math.max(0, rises), 4, 0, 0, 1, rect.high / 2],
    ]);
    thicken(shapes, from, thick + Math.min(0, rises));
  }

  // --- all boxes of a part

  close(part: Part, { words, count }: Shapes): void {
    const things = thingsOf(part.list);
    const first = 1 + part.list.scrollers.length;
    const owns: Own[] = [];
    for (let shape = 0; shape < count; shape++) {
      const at = shape * SHAPE + 5;
      const word = words[at] ?? 0;
      const [thing, place] = [things[word >>> 20] ?? -1, word & 0xffff];
      if (thing >= 0) {
        const own = owns.findIndex(([one, other]) => one === thing && other === place);
        const number = own < 0 ? owns.push([thing, place]) - 1 : own;
        words[at] = ((word & 0xffff0000) | (first + number)) >>> 0;
      }
    }
    this.owns.set(part, owns);
  }
  lift(
    part: Part,
    views: readonly View[],
    places: Places,
  ): ((list: Cell) => View | undefined) | undefined {
    const [page] = views;
    const owns = this.owns.get(part) ?? [];
    if (!page || (owns.length === 0 && !page.pose)) {
      return undefined;
    }
    const first = places.count - views.length;
    for (const [, place] of owns) {
      const { x, y, scale, clip, isMoving, much } = views[place] ?? page;
      places.add(x, y, scale, clip, isMoving, much);
    }
    const poses = this.posesIn(part, views, page);
    const rows = new Map<Pose, number>();
    const things = [...views.map(() => -1), ...owns.map(([thing]) => thing)];
    for (const [k, thing] of things.entries()) {
      const pose = poses(thing);
      if (pose) {
        const row = rows.get(pose) ?? places.add(0, 0, 1, page.clip);
        rows.set(pose, row);
        places.data.set(pose, row * PLACE);
        places.data[(first + k) * PLACE + 9] = row;
      }
    }
    const all = thingsOf(part.list);
    return ({ at, place }) => {
      const pose = poses(all[at] ?? -1);
      return pose && { ...(views[place] ?? page), pose };
    };
  }
  /** How each thing of a part leans right now, or nothing for one that doesn't. -1 stands for the part itself. */
  private posesIn(
    part: Part,
    views: readonly View[],
    page: View,
  ): (thing: number) => Pose | undefined {
    const [things, found] = [thingsOf(part.list), new Map([[-1, page.pose]])];
    const poses = (thing: number): Pose | undefined => {
      if (!found.has(thing)) {
        const { up, place } = part.list.cells[thing] as Cell;
        const [outer, own] = [
          poses(things[up] ?? -1),
          this.poseIn(part, thing, views[place] ?? page),
        ];
        found.set(thing, outer && own ? onto(outer, own) : (outer ?? own));
      }
      return found.get(thing);
    };
    return poses;
  }
  private poseIn(part: Part, at: number, { x, y, scale }: View): Pose | undefined {
    const [rises, leans] = this.risen.get(part)?.get(at) ?? [0, 0];
    if (rises === 0 && leans === 0) {
      return undefined;
    }
    const [wide, high] = [(part.w[at] ?? 0) * scale, (part.h[at] ?? 0) * scale];
    const thing = {
      x: x + (part.x[at] ?? 0) * scale + wide / 2,
      y: y + (part.y[at] ?? 0) * scale + high / 2,
      ...{ wide, high, scale, leans, rises: rises * scale },
      thick: (part.list.cells[at]?.look.thick ?? 0) * scale,
    };
    return poseOf(thing, this.mouse);
  }

  // --- the hand

  point(x: number, y: number): boolean {
    const [lastX, lastY] = this.mouse ?? [];
    this.mouse = [x, y];
    const canLean = this.hovered.some(({ part, at }) => this.risen.get(part)?.get(at)?.[1]);
    return canLean && (lastX !== x || lastY !== y);
  }
  /** What has come toward the hand lies over all others. */
  inOrder(rows: readonly Part[]): readonly Part[] {
    const upOf = (row: Part): number => Math.max(0, this.risen.get(row)?.get(0)?.[0] ?? 0);
    return rows.some((row) => upOf(row) > 0)
      ? [...rows].sort((one, other) => upOf(one) - upOf(other))
      : rows;
  }
}
const [WHITE, BLACK, KNOB] = [0xffffffff, 0x000000ff, 0x00000099];
/** Says of all boxes from there on how thick they are. The numbers of each end in the shape behind it. */
function thicken(shapes: Shapes, from: number, thick: number): void {
  const stands = Math.max(0, Math.round(thick * 16));
  for (let shape = from; shape < shapes.count; shape++) {
    if (kindOf(shapes, shape) === MORE) {
      shapes.words[shape * SHAPE + STANDS] = stands;
    }
  }
}
