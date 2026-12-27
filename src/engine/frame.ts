// Puts a frame together: the shapes of a page, and between them those of the rows that can be seen.
import { HERE, type Part } from "#engine/given";
import { type Cell, isBlock, isLifted } from "#engine/page";
import type { Drawn } from "#engine/part";
import { type Clip, Places, TIE } from "#engine/places";
import { Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";

/** One frame for the painter. On iOS, another painter gets the very same numbers. */
export interface Frame {
  readonly shapes: Shapes;
  readonly places: Places;
  /** The size of the picture, in pixels of the screen. */
  readonly wide: number;
  readonly high: number;
  /** What lies behind everything. */
  readonly ground: Color;
}
export interface Painter {
  /** Whether it can draw right now, without waiting for anything. */
  readonly isReady: () => boolean;
  readonly paint: (frame: Frame) => void;
}

/** Whoever has the page says what is in it right now. */
export interface Scene {
  /** What a part looks like, and where it lies. It's only asked about parts that can be seen. */
  readonly drawnOf: (part: Part, view: View) => Drawn;
  readonly rowsOf: (part: Part, at: number) => readonly Part[];
  /** How far a box is scrolled, in pixels of the page. */
  readonly scrolledTo: (part: Part, at: number) => number;
}
/** Where a page lies on the screen, in pixels of the screen, and how big one of its own pixels is there. */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly clip: Clip;
  /** Somebody moves it right now. Then its edges may stand between two pixels. */
  readonly isMoving?: boolean;
  /** Rows that are so far out of sight come along as well. */
  readonly more?: number;
  /** How much one sees of it, from 0 to 1. */
  readonly much?: number;
}

export class Composer {
  readonly shapes = new Shapes(256);
  readonly places = new Places();
  private readonly scene: Scene;
  constructor(scene: Scene) {
    this.scene = scene;
  }
  clear(): void {
    this.shapes.clear();
    this.places.clear();
  }

  /** Puts a page, or a row, on top of what is there already. */
  add(part: Part, view: View): void {
    const { scene, shapes, places } = this;
    const { list } = part;
    const drawn = scene.drawnOf(part, view);
    const first = places.count;
    const views = this.place(part, view);
    let from = 0;
    const lists = drawn.cuts.map(
      ({ at }) => [list.cells[at] as Cell, scene.rowsOf(part, at)] as const,
    );
    for (const [k, { before }] of drawn.cuts.entries()) {
      shapes.copy(drawn.shapes, from, before, first);
      from = before;
      for (const [cell, rows] of inTurn(lists, k)) {
        const around = views[cell.place] ?? view;
        for (const row of rows) {
          const [left, top] = standsIn(row, part, cell, around);
          if (canBeSeen(row, left, top, around)) {
            const much = (around.much ?? 1) * (row.glide ?? HERE).much;
            this.add(row, { ...around, x: left, y: top, much });
          }
        }
      }
    }
    shapes.copy(drawn.shapes, from, drawn.shapes.count, first);
  }
  /**
   * Only the places of a page, for whoever keeps its shapes: the page itself has one, and so has everything inside
   * of a box that scrolls.
   */
  place(part: Part, view: View): readonly View[] {
    const views = viewsIn(part, view, this.scene);
    for (const { x, y, scale, clip, isMoving, much } of views) {
      this.places.add(x, y, scale, clip, isMoving, much);
    }
    return views;
  }
}
/** A list, and its rows from the back to the front. */
type Rows = readonly [list: Cell, rows: readonly Part[]];
/**
 * Which rows come next when it's the turn of this list. Several lists can stand in one box, and on their way, the rows of one
 * can lie over those of another. So with the first of them comes whatever has to be below all others, and with the last one
 * whatever lies over them.
 */
function inTurn(lists: readonly Rows[], nth: number): readonly Rows[] {
  const own = lists[nth] as Rows;
  const [{ up }] = own;
  const box = isLifted(own[0]) ? [] : lists.filter(([one]) => one.up === up && !isLifted(one));
  if (box.length < 2) {
    return [own];
  }
  const those = (all: readonly Rows[], side: number): readonly Rows[] =>
    all.map(([cell, rows]) => [
      cell,
      rows.filter(({ glide }) => Math.sign(glide?.over ?? 0) === side),
    ]);
  return [
    ...those(own === box[0] ? box : [], -1),
    ...those([own], 0),
    ...those(own === box.at(-1) ? box : [], 1),
  ];
}
/** Where a page or a row is on the screen, and after it the inside of each box in it that scrolls. */
export function viewsIn(part: Part, view: View, scene: Pick<Scene, "scrolledTo">): readonly View[] {
  const { cells, scrollers } = part.list;
  const views = [view];
  for (const at of scrollers) {
    const { place } = cells[at] as Cell;
    views.push(scrolled(part, at, views[place] ?? view, scene));
  }
  return views;
}
/** What is inside of a box that scrolls: where it lies now, and what can be seen of it. */
function scrolled(part: Part, at: number, around: View, scene: Pick<Scene, "scrolledTo">): View {
  const { look, along } = part.list.cells[at] as Cell;
  const { scale, clip } = around;
  const [left, top] = [around.x + (part.x[at] ?? 0) * scale, around.y + (part.y[at] ?? 0) * scale];
  const by = part.isThere[at] ? whole(scene.scrolledTo(part, at) * scale, around) : 0;
  return {
    ...around,
    x: around.x - (along === 0 ? by : 0),
    y: around.y - (along === 1 ? by : 0),
    clip: {
      left: Math.max(clip.left, left),
      top: Math.max(clip.top, top),
      right: Math.min(clip.right, left + (part.w[at] ?? 0) * scale),
      bottom: Math.min(clip.bottom, top + (part.h[at] ?? 0) * scale),
      round: look.round * scale,
    },
  };
}
const asItIs = (size: number): number => size;
/**
 * Rows below each other, and all that is in a box that scrolls, begin on a whole pixel. So they move as
 * a whole, and no two rows round differently. Browsers do the same.
 */
const whole = (size: number, { isMoving }: View): number =>
  isMoving ? size : Math.floor(size + 0.5 + TIE);
/** On which pixels the rows of this list begin. */
export const startsIn = (list: Cell): typeof whole => (isBlock(list) ? whole : asItIs);
/** Where one sees a row on the screen right now. `around` is what its list is in, and that's a box of this part. */
export function standsIn(
  row: Part,
  { x, y }: Part,
  list: Cell,
  around: View,
): readonly [left: number, top: number] {
  const { left, top, glide = HERE } = row;
  const starts = startsIn(list);
  const across = (x[list.at] ?? 0) + left + glide.x;
  const down = (y[list.at] ?? 0) + top + glide.y;
  return [
    starts(around.x + across * around.scale, around),
    starts(around.y + down * around.scale, around),
  ];
}
/** Rows far away from what can be seen aren't even drawn. */
function canBeSeen({ w, h, list }: Part, x: number, y: number, view: View): boolean {
  const { scale, clip, more = 0 } = view;
  const by = more + list.reach * scale;
  const [right, bottom] = [x + (w[0] ?? 0) * scale + by, y + (h[0] ?? 0) * scale + by];
  return x - by < clip.right && right >= clip.left && y - by < clip.bottom && bottom >= clip.top;
}
