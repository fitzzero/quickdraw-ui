// Puts a frame together: the shapes of a page, and between them those of the rows that can be seen.
import { HERE, type Part, rectOf } from "#engine/given";
import { type Cell, sharesBox, isBlock, scrollWay } from "#engine/page";
import { type Drawn, dye } from "#engine/part";
import { type Clip, Places, TIE } from "#engine/places";
import { type Point, type Rect, Shapes } from "#engine/shape";
import type { Seat } from "#engine/sketch";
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
  /** What code draws into a box, or behind a page. It's only asked about those that can be seen. */
  readonly sketchedIn?: (part: Part, at: number) => Shapes | undefined;
  /**
   * Where code wants a box that is `placed`, or a row of such a list. `null` says that it isn't there. While nobody draws
   * anything, nothing comes back, and it stands where the layout has it.
   */
  readonly seatOf?: (part: Part, at: number, row?: Part) => Seat | null | undefined;
  /**
   * Such a box is so far from where it is at rest, in pixels of the page. That's also said of one that is only scrolled out of
   * sight, because somebody can go there with the keys. Without anything, it isn't there for anybody.
   */
  readonly sits?: (part: Part, at: number, by: Point | undefined) => void;
}
/** Where a page lies on the screen, in pixels of the screen, and how big one of its own pixels is there. */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly clip: Clip;
  /** What can be seen of all the page. The first view needn't say so, because that's what its `clip` is. */
  readonly window?: Clip;
  /** Somebody moves it right now. Then its edges may stand between two pixels. */
  readonly isMoving?: boolean;
  /** Rows that are so far out of sight come along as well. */
  readonly more?: number;
  /** How much one sees of it, from 0 to 1. */
  readonly much?: number;
  /** The row in the table of places that cuts `clip.drawn` off from outside. */
  readonly around?: number | undefined;
  /** The enclosing view when `clip.drawn` omits an outer cut or outer round corner. */
  readonly parent?: View | undefined;
  /** The row in the table of places assigned to this view. */
  readonly row?: number | undefined;
}
type PlacedView = { -readonly [K in keyof View]: View[K] };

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

  /**
   * Puts a page, or a row, on top of what is there already. With `isComing`, a page shows less of its boxes, but all of its ground
   * and of what lies behind them.
   */
  add(part: Part, view: View, isComing = false): void {
    const { scene, shapes, places } = this;
    const { list } = part;
    this.dye(part);
    const drawn = scene.drawnOf(part, view);
    const first = places.count;
    const inside = part.isCut ? clipped(view, windowOf(part, 0, view)[2]) : view;
    const views = this.place(part, inside, false);
    const sketches = this.sketched(part, drawn, views, first, isComing);
    this.link(views, part, drawn.cuts, first);
    let from = this.behind(part, drawn, view, isComing);
    const lists = drawn.cuts.flatMap(({ at, isSketch }) =>
      isSketch ? [] : [[list.cells[at] as Cell, scene.rowsOf(part, at)] as const],
    );
    let nth = 0;
    for (const { before, at, isSketch } of drawn.cuts) {
      shapes.copy(drawn.shapes, from, before, first);
      from = before;
      if (isSketch) {
        const [own, place] = sketches.get(at) ?? [];
        shapes.copy(own ?? NOTHING, 0, own?.count ?? 0, place ?? 0);
        continue;
      }
      const [cell, rows] = inTurn(lists, nth);
      nth += 1;
      const around = views[cell.place] ?? view;
      for (const row of rows) {
        const rest = restOf(row, part, cell, around);
        const own = cell.box.placed ? this.seated(part, cell, [row, rest], views) : rest;
        if (own && canBeSeen(row, own)) {
          this.add(row, own);
        }
      }
    }
    shapes.copy(drawn.shapes, from, drawn.shapes.count, first);
  }
  /** Code can give the words of a box a color with their place. So that has to be known before the box is drawn. */
  private dye(part: Part): void {
    const { seatOf } = this.scene;
    for (const { at } of seatOf ? part.list.placed : []) {
      dye(part, at, seatOf?.(part, at)?.ink);
    }
  }
  /**
   * The first shapes have another place: the ground of a page when one sees less of its boxes, and a row itself when it cuts
   * off what has no room in it. Says where the others begin.
   */
  private behind({ isCut }: Part, drawn: Drawn, view: View, isComing: boolean): number {
    const count = isCut ? drawn.own : isComing ? groundOf(drawn) : 0;
    if (count > 0) {
      const { x, y, scale, clip, isMoving, much, around } = view;
      const place = this.places.add(x, y, scale, clip, isMoving, isCut ? much : 1, around);
      this.shapes.copy(drawn.shapes, 0, count, place);
    }
    return count;
  }
  /** Where one sees a row that code gives a place. Nothing, when it has none, or when that is out of sight. */
  private seated(
    part: Part,
    list: Cell,
    [row, rest]: readonly [Part, View],
    views: readonly View[],
  ): View | undefined {
    const { scene } = this;
    const seat = scene.seatOf?.(part, list.at, row);
    if (seat === undefined) {
      scene.sits?.(row, 0, [0, 0]);
      return rest;
    }
    const now = seat && seatedAt(seat, cornerOf(part, seat.by, views), rectOf(row, 0), rest);
    if (!now || now.much === 0) {
      scene.sits?.(row, 0, undefined);
      return undefined;
    }
    dye(row, 0, seat.ink);
    const isSeen = canBeSeen(row, now);
    scene.sits?.(row, 0, isSeen || isWithin(part, seat) ? apart(rest, now) : undefined);
    return isSeen ? now : undefined;
  }
  /**
   * What code draws has a place of its own, from the corner of its box. They come right after those of the page, in the order in
   * which they're drawn, and those that nobody sees have one as well. So they stay the same ones from picture to picture.
   */
  private sketched(
    part: Part,
    { cuts }: Drawn,
    views: readonly View[],
    first: number,
    isComing: boolean,
  ): ReadonlyMap<number, readonly [Shapes, place: number]> {
    const found = new Map<number, readonly [Shapes, number]>();
    for (const { at } of cuts.filter(({ isSketch }) => isSketch)) {
      const { place, look } = part.list.cells[at] as Cell;
      const { isMoving, ...around } = views[place] as View;
      const much = isComing && at === 0 ? 1 : around.much;
      const [left, top, seen] = windowOf(part, at, around);
      const { scale } = around;
      const [right, bottom] = [left + (part.w[at] ?? 0) * scale, top + (part.h[at] ?? 0) * scale];
      const clip = { left, top, right, bottom, round: look.round * scale };
      const own = this.places.add(left, top, scale, clip, isMoving, much, first + place);
      const isSeen = seen.right > seen.left && seen.bottom > seen.top;
      const shapes = isSeen ? this.scene.sketchedIn?.(part, at) : undefined;
      if (shapes) {
        found.set(at, [shapes, own]);
      }
    }
    for (const [{ camera }, own] of found.values()) {
      if (camera) {
        this.places.look(own, camera);
      }
    }
    return found;
  }
  /**
   * Only the places of a page, for whoever keeps its shapes: the page itself has one, and so has everything inside
   * of a box that scrolls.
   */
  place(part: Part, view: View, isLinked = true): readonly View[] {
    const { list, isThere } = part;
    const views = viewsIn(part, { window: view.clip, ...view }, this.scene) as PlacedView[];
    for (const one of views) {
      const { x, y, scale, clip, isMoving, much, around } = one;
      one.row = this.places.add(x, y, scale, clip, isMoving, much, around);
    }
    for (const [k, { at, around }] of list.placed.entries()) {
      const [rest, now] = [views[around], views[1 + list.scrollers.length + k]] as [View, View];
      if (isThere[at]) {
        const [, , { left, top, right, bottom }] = windowOf(part, at, now);
        const isSeen = right > left && bottom > top;
        const isReached = isSeen || isWithin(part, this.scene.seatOf?.(part, at));
        this.scene.sits?.(part, at, now.much !== 0 && isReached ? apart(rest, now) : undefined);
      }
    }
    if (isLinked) {
      this.link(views, part);
    }
    return views;
  }
  /** Links slot 10 (`around`) for cut rounded views and sketches, lazily adding shared 3+-deep intersection rows. */
  private link(views: readonly PlacedView[], part: Part, cuts?: Drawn["cuts"], first = 0): void {
    const cache = new Map<View, number>();
    const cutOf = (v: View): number => {
      const row =
        cache.get(v) ??
        (!isCutWithin(v.window, v.clip) && v.row !== undefined
          ? v.row
          : this.places.cut(v.clip, v.scale, v.isMoving));
      cache.set(v, row);
      return row;
    };
    for (const one of views) {
      if (one.parent && one.around === undefined) {
        one.around = cutOf(one.parent);
        this.places.around(one.row as number, one.around);
      }
    }
    let own = first + views.length;
    for (const { at, isSketch } of cuts ?? []) {
      if (isSketch) {
        const parent = views[(part.list.cells[at] as Cell).place] as View;
        if (isCutWithin(parent.window, parent.clip)) {
          this.places.around(own, cutOf(parent));
        }
        own++;
      }
    }
  }
}
const NOTHING = new Shapes(1);
/** So many shapes a page has below what code draws behind it. */
const groundOf = ({ cuts: [cut] }: Drawn): number =>
  cut?.isSketch && cut.at === 0 ? cut.before : 0;
/** Whether code wants something inside of the box that it draws into. Whoever scrolls there sees it. */
function isWithin({ w, h }: Part, seat: Seat | null | undefined): boolean {
  const [{ by = 0 }, [x = -1, y = -1]] = [seat ?? {}, seat?.at ?? []];
  return x >= 0 && y >= 0 && x <= (w[by] ?? 0) && y <= (h[by] ?? 0);
}
/** A list, and its rows from the back to the front. */
type Rows = readonly [list: Cell, rows: readonly Part[]];
/**
 * Which list comes next when it's the turn of this one. Several can stand in one box, and on their way, the rows of one can
 * lie over those of another. There, the list with the highest row comes last. A page does the same with its elements.
 */
function inTurn(lists: readonly Rows[], nth: number): Rows {
  const own = lists[nth] as Rows;
  const box = lists.filter(([one]) => sharesBox(own[0], one));
  const levelOf = ([, rows]: Rows): number => rows.at(-1)?.glide?.level ?? 0;
  const order = [...box].sort((one, other) => levelOf(one) - levelOf(other));
  return order[box.indexOf(own)] ?? own;
}
/**
 * Where a page or a row is on the screen, after it the inside of each box in it that scrolls, and then each box that code gives
 * a place.
 */
export function viewsIn(
  part: Part,
  view: View,
  scene: Pick<Scene, "scrolledTo" | "seatOf">,
): readonly View[] {
  const { cells, scrollers, placed } = part.list;
  const views: View[] = [view];
  // What code places can hold something that scrolls, and the other way around. So whatever is needed first comes first.
  const viewAt = (place: number): View => {
    const known = views[place];
    if (known) {
      return known;
    }
    const at = scrollers[place - 1];
    if (at !== undefined) {
      return (views[place] = scrolled(part, at, viewAt((cells[at] as Cell).place), scene));
    }
    const { at: own = 0, around = 0 } = placed[place - 1 - scrollers.length] ?? {};
    // Nothing goes along with itself, whatever it draws.
    const rest = (views[place] = viewAt(around));
    const seat = scene.seatOf?.(part, own);
    if (seat === undefined) {
      return (views[place] = { ...rest });
    }
    const home = seat && viewAt((cells[seat.by] as Cell).place);
    return (views[place] = home ? moved(part, own, rest, [seat, home]) : { ...rest, much: 0 });
  };
  for (let place = 1; place <= scrollers.length + placed.length; place++) {
    viewAt(place);
  }
  return views;
}
/** All that is on a box that code gives a place. It counts from the corner of the page, as before. */
function moved(part: Part, at: number, rest: View, [seat, home]: readonly [Seat, View]): View {
  const rect = rectOf(part, at);
  const [left, top] = windowOf(part, seat.by, home);
  const now = seatedAt(seat, [left, top], rect, rest);
  return { ...now, x: now.x - rect.x * rest.scale, y: now.y - rect.y * rest.scale };
}
/** Where code wants something of this size. It counts from this corner. */
function seatedAt(
  { at, from, much }: Seat,
  [left, top]: Point,
  { wide, high }: Pick<Rect, "wide" | "high">,
  rest: View,
): View {
  const { scale } = rest;
  return {
    ...rest,
    x: left + (at[0] - from[0] * wide) * scale,
    y: top + (at[1] - from[1] * high) * scale,
    much: (rest.much ?? 1) * much,
  };
}
/** The corner of a box on the screen. */
function cornerOf(part: Part, at: number, views: readonly View[]): Point {
  const { place } = part.list.cells[at] as Cell;
  const [left, top] = windowOf(part, at, views[place] as View);
  return [left, top];
}
/** So far something is from where it is at rest, in pixels of the page. */
const apart = (rest: View, now: View): Point => [
  (now.x - rest.x) / rest.scale,
  (now.y - rest.y) / rest.scale,
];
const clipped = (view: View, clip: Clip): View => ({
  ...view,
  clip,
  around: undefined,
  parent: needsAround(clip.drawn ?? clip, view) ? view : undefined,
});
/** What is inside of a box that scrolls: where it lies now, and what can be seen of it. */
function scrolled(part: Part, at: number, around: View, scene: Pick<Scene, "scrolledTo">): View {
  const way = scrollWay(part.list.cells[at] as Cell);
  const by = part.isThere[at] ? whole(scene.scrolledTo(part, at) * around.scale, around) : 0;
  return {
    ...clipped(around, windowOf(part, at, around)[2]),
    x: around.x - (way === 0 ? by : 0),
    y: around.y - (way === 1 ? by : 0),
  };
}
/** Where a box has its corner on the screen, and what one sees through it. */
function windowOf(
  { x, y, w, h, list }: Part,
  at: number,
  { scale, clip, window, ...around }: View,
): readonly [left: number, top: number, clip: Clip] {
  const [left, top] = [around.x + (x[at] ?? 0) * scale, around.y + (y[at] ?? 0) * scale];
  const box = {
    left,
    top,
    right: left + (w[at] ?? 0) * scale,
    bottom: top + (h[at] ?? 0) * scale,
    round: (list.cells[at] as Cell).look.round * scale,
  };
  const own = cutBy(clip, box);
  return [
    left,
    top,
    window ? { ...own, drawn: box.round > 0 ? box : cutBy(within(window, clip), box) } : own,
  ];
}
const cutBy = (clip: Clip, box: Clip): Clip => ({
  left: Math.max(clip.left, box.left),
  top: Math.max(clip.top, box.top),
  right: Math.min(clip.right, box.right),
  bottom: Math.min(clip.bottom, box.bottom),
  round: box.round,
});
/** Only what is cut off within the window. Beyond that, nobody sees anything anyway. */
const within = (window: Clip, { left, top, right, bottom, round }: Clip): Clip => ({
  left: left > window.left ? left : Number.NEGATIVE_INFINITY,
  top: top > window.top ? top : Number.NEGATIVE_INFINITY,
  right: right < window.right ? right : Number.POSITIVE_INFINITY,
  bottom: bottom < window.bottom ? bottom : Number.POSITIVE_INFINITY,
  round,
});
/** Whether `clip` is narrower than `drawn` on any edge inside `window`. */
export function isCutWithin(
  window: Clip | undefined,
  clip: Clip,
  drawn = clip.drawn ?? clip,
): boolean {
  if (!window) {
    return false;
  }
  const outer = within(window, clip);
  return (
    outer.left > drawn.left ||
    outer.top > drawn.top ||
    outer.right < drawn.right ||
    outer.bottom < drawn.bottom
  );
}
/** Whether `drawn` needs its enclosing view in slot 10, for a straight outer cut or an outer round corner. */
function needsAround(drawn: Clip, { clip, window }: View): boolean {
  if (!window) {
    return false;
  }
  const { left, top, right, bottom, round } = clip.drawn ?? clip;
  return (
    isCutWithin(window, clip, drawn) ||
    (round > 0 &&
      (drawn.left < left + round || drawn.right > right - round) &&
      (drawn.top < top + round || drawn.bottom > bottom - round))
  );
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
/** The same with all that one has to know about it there. */
function restOf(row: Part, part: Part, list: Cell, around: View): View {
  const [x, y] = standsIn(row, part, list, around);
  return { ...around, x, y, much: (around.much ?? 1) * (row.glide ?? HERE).much };
}
/** Rows far away from what can be seen aren't even drawn. */
function canBeSeen({ w, h, list }: Part, { x, y, scale, clip, more = 0 }: View): boolean {
  const by = more + list.reach * scale;
  const [right, bottom] = [x + (w[0] ?? 0) * scale + by, y + (h[0] ?? 0) * scale + by];
  return x - by < clip.right && right >= clip.left && y - by < clip.bottom && bottom >= clip.top;
}
