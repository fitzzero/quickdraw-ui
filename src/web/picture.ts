// What the engine draws of a page. It lays the page out by itself, makes shapes of it, and puts those that
// can be seen into a frame. What stayed the same is copied.
import type { Come, Dresser, Change as Way, Hand, Raised, Shot, Wave } from "#engine/flesh";
import { Composer, type Scene, type View } from "#engine/frame";
import { layOut, layOutRow, layOutStanding } from "#engine/layout";
import { type Drawn, drawPart, newDrawn } from "#engine/part";
import { type Dressed, dressed, type Point, type Touched } from "#web/dressed";
import { Gliding } from "#web/gliding";
import type { WebPainter } from "#web/painter";
import { Pictures } from "#web/pictures";
import { Seating } from "#web/seating";
import type { Change, Part, Twin } from "#web/twin";

export type { Touched } from "#web/dressed";

/** The size of the page, in its own pixels, and what time it is. */
export interface Now {
  readonly wide: number;
  readonly high: number;
  readonly seen?: number | undefined;
  readonly time: number;
  /** Where it begins in the window. */
  readonly corner: Point;
  /** Somebody wants less motion. */
  readonly isCalm: boolean;
  /** Nothing stands turned, whatever the look says. */
  readonly isFlat: boolean;
}
/** The way from another skin to this one, and the oldest letters that it still needs. */
interface Changing {
  readonly way: Way;
  /** Whoever has let things stand out in what one saw, and how far each of them had come. */
  readonly raiser: Dresser | undefined;
  readonly came: ReadonlyMap<Part, ReadonlyMap<number, Come>>;
  oldest: number;
  /** What the boxes of each part were in that skin. */
  readonly lists: ReadonlyMap<Part, Part["list"]>;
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
const isSame = (one: Touched["held"], other: Touched["held"]): boolean =>
  one?.part === other?.part && one?.at === other?.at;
/** How far these have come, by the part that each is in, and by its number there. */
function comesOf(raised: readonly Raised[]): Changing["came"] {
  const all = new Map<Part, Map<number, Come>>();
  for (const { part, at, come } of raised) {
    all.set(part, (all.get(part) ?? new Map<number, Come>()).set(at, come));
  }
  return all;
}
/** So often a picture begins anew at most. */
const MOST = 9;
/** On that way, rows come along that are out of sight by up to a whole window. When there is no room for that, it's so much of one. */
const NEAR = 1 / 4;
export class Picture implements Scene {
  /** The rows that are on their way. */
  readonly gliding: Gliding;
  /** What code draws by itself, and the boxes that it gives a place. */
  private readonly seating: Seating;
  readonly sketchedIn: Scene["sketchedIn"];
  readonly seatOf: Scene["seatOf"];
  readonly sits: Scene["sits"];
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
  private parts: Shot["parts"][number][] = [];
  /** Those of them in which a box is still on its way to look otherwise. */
  private moving = new Set<Part>();
  /** What stood out in the last picture. */
  private raised: readonly Raised[] = [];
  private change: Changing | undefined;
  /** On that way, every box counts, and also rows that are a bit out of sight. */
  private isWhole = false;
  private reach = 1;
  /** Somebody wanted less motion when the parts were drawn. */
  private isCalm = false;
  /** Nothing stood turned then. */
  private isFlat = false;

  constructor(twin: Twin, density: number, touched: Touched) {
    [this.twin, this.density, this.touched] = [twin, density, touched];
    this.scale = density * twin.zoom;
    this.gliding = new Gliding(twin, this.scale);
    this.seating = new Seating(twin);
    ({ sketchedIn: this.sketchedIn, seatOf: this.seatOf, sits: this.sits } = this.seating);
    this.pictures = new Pictures(twin.root, density, twin.zoom);
    this.own = dressed(this.gliding, this.pictures, touched);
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
    const [before, { dresser }] = [this.touched, this.own];
    this.touched = touched;
    const parts = new Set(dresser?.touch(touched.hovered, touched.held));
    if (!isSame(before.held, touched.held)) {
      for (const spot of [before.held, touched.held]) {
        if (spot) {
          parts.add(spot.part);
        }
      }
    }
    for (const part of parts) {
      this.redraw(part);
    }
    const hasMoved = touched.mouse?.join() !== before.mouse?.join();
    return parts.size > 0 || (hasMoved && dresser?.isLeaning?.() === true);
  }
  /**
   * Says whether there has to be another picture, because something still moves by itself. When nothing does, and an element
   * has gone somewhere since the last time, it calls `settle`.
   */
  draw(painter: WebPainter, now: Now, settle: () => void): boolean {
    const { pictures, twin, own, change, touched } = this;
    // A row that has just come can have made a column wider.
    if (this.isLaidOut && !twin.fields.tables?.hasMoved()) {
      // Something may have been scrolled, and an open menu goes along with its button.
      layOutStanding(twin.part, own.ruler, now.seen);
    } else {
      this.layOut(now);
    }
    const seen = this.onWay(now, painter);
    const shot = seen ?? this.compose(now, false);
    const isMoving = this.moving.size > 0 || this.change !== undefined || this.gliding.isAny;
    const mouse = touched.mouse && this.inPage(touched.mouse, now);
    const hand = { mouse, much: 1, isMoving, isFlat: now.isFlat };
    this.raise(shot, hand, seen && change);
    const { shapes, places } = shot;
    painter.take(pictures.store, pictures.fresh, this.change !== undefined);
    const size = {
      wide: Math.round(now.wide * this.scale),
      high: Math.round(now.high * this.scale),
    };
    painter.paint({ shapes, places, ...size, ground: twin.page.skin.paper.ground });
    if (this.seating.settle()) {
      settle();
    }
    if (!isMoving) {
      this.gliding.leaning.settle(settle);
    }
    return isMoving || painter.isWaiting();
  }
  /** Where that is in the window, from the corner of the page and in pixels of the screen. */
  private inPage([x, y]: Point, { corner: [left, top] }: Now): Point {
    return [(x - left) * this.density, (y - top) * this.density];
  }
  /**
   * What has come toward the hand stands out of the picture, and takes its element along. On the way from another look, all of
   * that goes on from what one saw last. When nothing stands out in the new one, the one before it lets that go back.
   */
  private raise(shot: Shot, own: Hand, change: Changing | undefined): void {
    const { dresser } = this.own;
    const { raiser, came, lists, way }: Partial<Changing> = change ?? {};
    const [listOf, cameOf] = [(one: Part) => lists?.get(one), (one: Part) => came?.get(one)];
    const hand = { ...own, way: way && { part: way.part, wave: way.wave, listOf, cameOf } };
    const raised = dresser?.raise
      ? dresser.raise(shot, hand)
      : raiser?.raise?.(shot, { ...hand, much: 0 });
    this.raised = raised ?? [];
    this.gliding.leaning.stand(this.raised);
  }
  /** The browser draws the page from here on. So nothing is on its way, and all boxes stand where the layout has them. */
  rest(): void {
    this.gliding.rest();
    this.seating.rest();
  }
  close(): void {
    this.rest();
    this.pictures.close();
  }
  private layOut(now: Now): void {
    this.gliding.leaning.flat(() => layOut(this.twin.part, this.own.ruler, now));
    this.isLaidOut = true;
    this.done = new WeakSet();
  }
  /**
   * The page is about to change, and its rows glide from where one sees them now. What comes back is called after that. It
   * needs to know whether anything can have moved. When they can't glide, or this picture is out of date already, all of
   * them are at their places. Until that call, nothing leans.
   */
  remember(now: Now, canGlide: boolean): (isMoved: boolean) => void {
    if (!canGlide || !this.isLaidOut) {
      const stand = this.gliding.leaning.lie();
      this.gliding.rest();
      return stand;
    }
    const glide = this.gliding.remember(this.viewOf(now));
    return (isMoved) => glide(isMoved ? () => this.layOut(now) : undefined);
  }
  private viewOf({ wide, high }: Now): View {
    const { scale } = this;
    const [right, bottom] = [Math.round(wide * scale), Math.round(high * scale)];
    const page = { x: 0, y: 0, scale, clip: { left: 0, top: 0, right, bottom, round: 0 } };
    // While what lay behind the last page still goes, one doesn't see the boxes of this one yet.
    const much = this.seating.sketches?.much() ?? 1;
    return much < 1 ? { ...page, much } : page;
  }
  private compose(now: Now, isWhole: boolean): Shot {
    const { twin, composer, pictures } = this;
    const { isCalm, isFlat } = now;
    if (isWhole !== this.isWhole || isCalm !== this.isCalm || isFlat !== this.isFlat) {
      [this.isWhole, this.isCalm, this.isFlat] = [isWhole, isCalm, isFlat];
      this.drawn = new WeakMap();
    }
    const page = this.viewOf(now);

    this.own.dresser?.begin(now.time, isWhole, isCalm);
    const moment = { time: now.time, isCalm, isFlat, paper: twin.page.skin.paper };
    this.seating.sketches?.begin(moment, this);
    const before = this.moving;
    this.moving = new Set();
    // Whatever moved in the last picture isn't where it was. It may also be out of sight by now.
    for (const part of before) {
      this.redraw(part);
    }
    // New letters can push out older ones that this frame has used already. Then it starts again. When that doesn't end,
    // there isn't enough room for all of it, as on a page full of photos.
    for (let round = 0; round < MOST; round++) {
      if (round > 2 && isWhole && this.reach === 1) {
        this.reach = NEAR;
      } else if (round > 2) {
        pictures.grow();
      }
      const far = isWhole ? this.reach : Number(this.gliding.isInRows);
      composer.clear();
      this.seating.begin();
      this.parts = [];
      this.oldest = Number.POSITIVE_INFINITY;
      const view = { ...page, isMoving: isWhole, more: page.clip.bottom * far };
      composer.add(twin.part, view, page.much !== undefined);
      if (this.oldest >= pictures.gone) {
        break;
      }
    }
    return { shapes: composer.shapes, places: composer.places, parts: this.parts };
  }

  // --- from one skin to another

  /** What one sees on the way there. Nothing, once the page has arrived. */
  private onWay(now: Now, painter: WebPainter): Shot | undefined {
    const seen = this.change?.way.on(this.whole(now, painter), now.time);
    this.change = seen && this.change;
    return seen;
  }
  /** The page as it is now, with all that nobody sees of it. The painter has all of its letters after that. */
  private whole(now: Now, painter: WebPainter): Shot {
    const { change, pictures } = this;
    const shot = this.compose(now, true);
    if (change && change.oldest < pictures.gone) {
      // New letters have taken the place of those that the way still needs. The painter still has them.
      painter.keep(...change.way.letters);
      change.oldest = Number.POSITIVE_INFINITY;
    }
    painter.take(pictures.store, pictures.fresh, true);
    return shot;
  }
  /** Keeps what one sees, so that the page can glide on from there. It still has the old skin on. */
  leave(now: Now, painter: WebPainter, from?: Point): void {
    const { flesh } = this.twin.page.skin;
    if (!flesh || !this.isLaidOut) {
      return;
    }
    const shot = this.whole(now, painter);
    const seen = this.change?.way.on(shot, now.time);
    const before = seen && this.change;
    const { dresser } = this.own;
    // While a wave is on its way, the next look comes as one, too.
    const wave = from ? this.waveFrom(from, now) : before?.way.wave;
    this.change = {
      way: flesh.newChange(seen ?? shot, wave),
      oldest: Math.min(this.oldest, before?.oldest ?? Number.POSITIVE_INFINITY),
      lists: new Map(shot.parts.map(({ part }) => [part, part.list])),
      came: comesOf(this.raised),
      // In a wave, what still stands out from the look before that one goes on from there.
      raiser: dresser?.raise || !wave ? dresser : before?.raiser,
    };
  }
  /** On all pages of a window, a wave from the same place is equally quick. */
  private waveFrom(from: Point, now: Now): Wave {
    const [x, y] = from;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    return [...this.inPage(from, now), far * this.density];
  }
  /** The page has put on another skin. Its letters stay in the store. */
  wear(): void {
    this.own = dressed(this.gliding, this.pictures, this.touched);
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
    this.parts.push({ part, first: this.composer.places.count, home: twin.homeOf(part) });
    return now;
  }
  rowsOf(part: Part, at: number): readonly Part[] {
    const rows = this.rowsIn(part, at);
    return this.own.dresser?.inOrder?.(rows) ?? rows;
  }
  private rowsIn(part: Part, at: number): readonly Part[] {
    const list = this.twin.listAt(part, at);
    if (!list?.isLong) {
      return list ? this.gliding.inOrder(list, list.rows) : [];
    }
    const { seen, pitch, across, cells } = list;
    const near = list.around(this.isWhole ? seen.length : Math.ceil(cells.reach / pitch) * across);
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
  readonly placeOf = (at: number): readonly number[] =>
    this.seating.atRest(() => this.own.ruler.placeOf(at));
}
