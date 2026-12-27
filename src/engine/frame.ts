// Puts a frame together: the shapes of a page, and between them those of the rows that can be seen.
import type { Part } from "#engine/given";
import { type Cell, isBlock } from "#engine/page";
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
    const { list, x, y } = part;
    const drawn = scene.drawnOf(part, view);
    const first = places.count;
    const views = this.place(part, view);
    let from = 0;
    for (const { before, at } of drawn.cuts) {
      shapes.copy(drawn.shapes, from, before, first);
      from = before;
      const cell = list.cells[at] as Cell;
      const around = views[cell.place] ?? view;
      const { scale } = view;
      const starts = isBlock(cell) ? whole : asItIs;
      for (const row of scene.rowsOf(part, at)) {
        const left = starts(around.x + ((x[at] ?? 0) + row.left) * scale, view);
        const top = starts(around.y + ((y[at] ?? 0) + row.top) * scale, view);
        if (canBeSeen(row, left, top, around)) {
          this.add(row, { ...around, x: left, y: top });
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
    const { cells, scrollers } = part.list;
    const views = [view];
    this.keep(view);
    for (const at of scrollers) {
      const { place } = cells[at] as Cell;
      const inner = this.scrolled(part, at, views[place] ?? view);
      views.push(inner);
      this.keep(inner);
    }
    return views;
  }
  private keep({ x, y, scale, clip, isMoving, much }: View): void {
    this.places.add(x, y, scale, clip, isMoving, much);
  }
  /** What is inside of a box that scrolls: where it lies now, and what can be seen of it. */
  private scrolled(part: Part, at: number, around: View): View {
    const { look, along, box } = part.list.cells[at] as Cell;
    const way = box.scrolls ? along : 1;
    const { scale, clip } = around;
    const [left, top] = [
      around.x + (part.x[at] ?? 0) * scale,
      around.y + (part.y[at] ?? 0) * scale,
    ];
    const by = part.isThere[at] ? whole(this.scene.scrolledTo(part, at) * scale, around) : 0;
    return {
      ...around,
      x: around.x - (way === 0 ? by : 0),
      y: around.y - (way === 1 ? by : 0),
      clip: {
        left: Math.max(clip.left, left),
        top: Math.max(clip.top, top),
        right: Math.min(clip.right, left + (part.w[at] ?? 0) * scale),
        bottom: Math.min(clip.bottom, top + (part.h[at] ?? 0) * scale),
        round: look.round * scale,
      },
    };
  }
}
const asItIs = (size: number): number => size;
/**
 * Rows below each other, and all that is in a box that scrolls, begin on a whole pixel. So they move as
 * a whole, and no two rows round differently. Browsers do the same.
 */
const whole = (size: number, { isMoving }: View): number =>
  isMoving ? size : Math.floor(size + 0.5 + TIE);
/** Rows far away from what can be seen aren't even drawn. */
function canBeSeen({ w, h, list }: Part, x: number, y: number, view: View): boolean {
  const { scale, clip, more = 0 } = view;
  const by = more + list.reach * scale;
  const [right, bottom] = [x + (w[0] ?? 0) * scale + by, y + (h[0] ?? 0) * scale + by];
  return x - by < clip.right && right >= clip.left && y - by < clip.bottom && bottom >= clip.top;
}
