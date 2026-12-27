// What the engine draws of a page. It lays the page out by itself, makes shapes of it, and puts those that
// can be seen into a frame. What stayed the same is copied.
import type { Change as Way, Shot } from "#engine/flesh";
import { Composer, type Scene, type View } from "#engine/frame";
import type { Part } from "#engine/given";
import { layOut, layOutRow, layOutStanding } from "#engine/layout";
import { type Drawn, drawPart, newDrawn } from "#engine/part";
import { type Dressed, dressed, type Touched } from "#web/dressed";
import { Gliding } from "#web/gliding";
import type { WebPainter } from "#web/painter";
import { Pictures } from "#web/pictures";
import type { Change, Twin } from "#web/twin";

export type { Touched } from "#web/dressed";

/** The size of the page, in its own pixels, and what time it is. */
export interface Now {
  readonly wide: number;
  readonly high: number;
  readonly time: number;
}
/** What a part looks like, and how far from a whole pixel it began when it was drawn. */
interface Kept extends Drawn {
  across: number;
  down: number;
}
/**
 * Only a row that stands beside another one begins between two pixels, and on its way it's just as far from a whole one. While
 * a page moves, nothing is rounded.
 */
function between(at: number, { isMoving }: View): number {
  const fine = Math.round(at * 1024) / 1024;
  return isMoving ? 0 : fine - Math.floor(fine);
}
/** So often a picture begins anew at most. */
const MOST = 9;
export class Picture implements Scene {
  /** The rows that are on their way. */
  readonly gliding: Gliding;
  private readonly twin: Twin;
  private readonly density: number;
  private readonly scale: number;
  private readonly pictures: Pictures;
  private readonly composer = new Composer(this);
  private own: Dressed;
  private drawn = new WeakMap<Part, Kept>();
  private touched: Touched;
  private isLaidOut = false;
  /** The rows of long lists that were laid out since then. */
  private done = new WeakSet<Part>();
  /** The number of the oldest picture of letters in this frame. */
  private oldest = 0;
  /** The parts in this frame, each with the first of its places. */
  private parts: { readonly part: Part; readonly first: number }[] = [];
  /** Those of them in which a box is still on its way to look otherwise. */
  private moving = new Set<Part>();
  /** The way from another skin to this one, and the oldest letters that it still needs. */
  private change: { readonly way: Way; readonly oldest: number } | undefined;
  /** On that way, every box counts, and also rows that are a bit out of sight. */
  private isWhole = false;

  constructor(twin: Twin, density: number, touched: Touched) {
    [this.twin, this.density, this.touched] = [twin, density, touched];
    this.scale = density * twin.zoom;
    this.gliding = new Gliding(twin, this.scale);
    this.pictures = new Pictures(twin.root, density, twin.zoom);
    this.own = dressed(twin, this.pictures, touched);
  }
  /** Something still moves by itself, so there has to be another picture. */
  get isMoving(): boolean {
    return this.moving.size > 0 || this.change !== undefined || this.gliding.isAny;
  }
  /** Whether this part was in the last picture. */
  shows(part: Part): boolean {
    return this.parts.some((one) => one.part === part);
  }
  /** Something in this part looks different now. */
  redraw(part: Part): void {
    const drawn = this.drawn.get(part);
    if (drawn) {
      drawn.moves = -1;
    }
  }
  /**
   * Boxes may have another size now, or stand elsewhere. The next picture shows that. With `now`, the engine knows it at
   * once, for whoever changes the page before that. So a row that is on its way goes on from where one sees it then.
   */
  move(now?: Now): void {
    if (now && this.isLaidOut) {
      this.layOut(now);
      // Whatever was about to end just beyond the edge can be in sight now.
      this.gliding.scroll();
    } else {
      this.isLaidOut = false;
    }
  }
  /** The page shows other values now. */
  follow({ parts, isMoved }: Change): void {
    for (const part of parts) {
      this.redraw(part);
    }
    if (isMoved) {
      this.move();
    }
  }
  /** A hand does something else now. Says whether one sees that. */
  touch(touched: Touched): boolean {
    const [before, { held }] = [this.touched.held, touched];
    this.touched = touched;
    const parts = new Set(this.own.dresser?.touch(touched.hovered, held));
    if (before?.part !== held?.part || before?.at !== held?.at) {
      for (const spot of [before, held]) {
        if (spot) {
          parts.add(spot.part);
        }
      }
    }
    for (const part of parts) {
      this.redraw(part);
    }
    return this.point() || parts.size > 0;
  }
  /** Says where the mouse is, in pixels of the picture. For most looks, that's all the same. */
  private point(): boolean {
    const { dresser } = this.own;
    const { mouse } = this.touched;
    if (!dresser?.point || !mouse) {
      return false;
    }
    const { left, top } = this.twin.root.getBoundingClientRect();
    return dresser.point((mouse[0] - left) * this.density, (mouse[1] - top) * this.density);
  }

  draw(painter: WebPainter, now: Now): void {
    const { composer, pictures, twin, own } = this;
    if (this.isLaidOut) {
      // Something may have been scrolled, and an open menu goes along with its button.
      layOutStanding(twin.part, own.ruler);
    } else {
      this.layOut(now);
    }
    const { shapes, places } = this.onWay(now) ?? (this.compose(now, false), composer);
    painter.take(pictures.store, pictures.fresh);
    const size = {
      wide: Math.round(now.wide * this.scale),
      high: Math.round(now.high * this.scale),
    };
    painter.paint({ shapes, places, ...size, ground: twin.page.skin.paper.ground });
  }
  close(): void {
    this.gliding.rest();
    this.pictures.close();
  }
  private layOut(now: Now): void {
    layOut(this.twin.part, this.own.ruler, now);
    this.isLaidOut = true;
    this.done = new WeakSet();
  }
  /**
   * The page is about to change, and its rows glide from where one sees them now. What comes back is called after that. It
   * needs to know whether anything can have moved. When they can't glide, or this picture is out of date already, nothing
   * comes back, and all of them are at their places.
   */
  remember(now: Now, canGlide: boolean): ((isMoved: boolean) => void) | undefined {
    if (!canGlide || !this.isLaidOut) {
      this.gliding.rest();
      return undefined;
    }
    const glide = this.gliding.remember(this.viewOf(now));
    return (isMoved) => glide(isMoved ? () => this.layOut(now) : undefined);
  }
  private viewOf({ wide, high }: Now): View {
    const { scale } = this;
    const [right, bottom] = [Math.round(wide * scale), Math.round(high * scale)];
    return { x: 0, y: 0, scale, clip: { left: 0, top: 0, right, bottom, round: 0 } };
  }
  private compose(now: Now, isWhole: boolean): Shot {
    const { twin, composer, pictures } = this;
    if (isWhole !== this.isWhole) {
      [this.isWhole, this.drawn] = [isWhole, new WeakMap()];
    }
    const page = this.viewOf(now);
    const more = isWhole || this.gliding.isInRows ? page.clip.bottom : 0;
    const view = { ...page, isMoving: isWhole, more };
    this.own.dresser?.begin(now.time, isWhole);
    const before = this.moving;
    this.moving = new Set();
    // Whatever moved in the last picture isn't where it was. It may also be out of sight by now.
    for (const part of before) {
      this.redraw(part);
    }
    // New letters can push out older ones that this frame has used already. Then it starts again. When that doesn't end,
    // there isn't enough room for all of it, as on a page full of photos.
    for (let round = 0; round < MOST; round++) {
      if (round > 2) {
        pictures.grow();
      }
      composer.clear();
      this.parts = [];
      this.oldest = Number.POSITIVE_INFINITY;
      composer.add(twin.part, view);
      if (this.oldest >= pictures.gone) {
        break;
      }
    }
    return { shapes: composer.shapes, places: composer.places, parts: this.parts };
  }

  // --- from one skin to another

  /** What one sees on the way there. Nothing, once the page has arrived. */
  private onWay(now: Now): Shot | undefined {
    const { change } = this;
    const seen = change?.way.on(this.compose(now, true), now.time);
    if (!seen || (change?.oldest ?? 0) < this.pictures.gone) {
      this.change = undefined;
      return undefined;
    }
    return seen;
  }
  /** Keeps what one sees, so that the page can glide on from there. It still has the old skin on. */
  leave(now: Now): void {
    const { flesh } = this.twin.page.skin;
    if (flesh && this.isLaidOut) {
      const before = this.change;
      const shot = this.compose(now, true);
      const seen = before?.way.on(shot, now.time);
      const oldest = Math.min(this.oldest, (seen && before?.oldest) ?? Number.POSITIVE_INFINITY);
      this.change = { way: flesh.newChange(seen ?? shot), oldest };
    }
  }
  /** The page has put on another skin. Its letters stay in the store. */
  wear(): void {
    this.own = dressed(this.twin, this.pictures, this.touched);
    this.drawn = new WeakMap();
    this.moving.clear();
    this.isLaidOut = false;
  }

  // --- what the composer asks

  drawnOf(part: Part, view: View): Drawn {
    const { drawn, twin, pictures } = this;
    const [{ pen, dresser }, { held }] = [this.own, this.touched];
    const now = drawn.get(part) ?? { ...newDrawn(), across: 0, down: 0 };
    drawn.set(part, now);
    const [across, down] = [between(view.x, view), between(view.y, view)];
    const isElsewhere = now.across !== across || now.down !== down;
    if (now.moves !== part.moves || now.since < pen.gone() || isElsewhere) {
      [now.across, now.down] = [pictures.across, pictures.down] = [across, down];
      drawPart(part, twin.page.skin.paper, pen, now, held?.part === part ? held.at : -1);
    }
    if (dresser?.isMoving(part)) {
      this.moving.add(part);
    }
    this.oldest = Math.min(this.oldest, now.since);
    this.parts.push({ part, first: this.composer.places.count });
    return now;
  }
  rowsOf(part: Part, at: number): readonly Part[] {
    const rows = this.rowsIn(part, at);
    return this.own.dresser?.inOrder?.(rows) ?? rows;
  }
  lift(...how: Parameters<NonNullable<Scene["lift"]>>): ReturnType<NonNullable<Scene["lift"]>> {
    return this.own.dresser?.lift?.(...how);
  }
  private rowsIn(part: Part, at: number): readonly Part[] {
    const list = this.twin.listAt(part, at);
    if (!list?.isLong) {
      return list ? this.gliding.inOrder(list, list.rows) : [];
    }
    const { seen, pitch, cells } = list;
    const near = list.around(this.isWhole ? seen.length : Math.ceil(cells.reach / pitch));
    const rows = this.gliding.inOrder(list, near);
    for (const row of rows) {
      // One that is gone still looks as it did.
      if (!this.done.has(row) && row.number >= 0) {
        this.done.add(row);
        layOutRow(row, this.own.ruler, part, at);
      }
    }
    return rows;
  }
  scrolledTo(part: Part, at: number): number {
    return this.twin.scrolledTo(part, at);
  }
  /** Where the browser has a box, for whoever compares the two. */
  readonly placeOf = (at: number): readonly number[] => this.own.ruler.placeOf(at);
}
