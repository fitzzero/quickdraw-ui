// A chart on a page, for as long as its box is there. It knows where somebody is, hears what they do, and says where that leads.
import {
  type ChartOptions,
  type Lane,
  rangeOf,
  soundView,
  type ChartView,
  windowOf,
} from "#chart/given";
import { Hands } from "#chart/hands";
import { type Hand, hasSameNumbers, isOwn, isSameRow, looksOther, type Own } from "#chart/own";
import { Picture } from "#chart/picture";
import type { Window } from "#chart/series";
import { Ways } from "#chart/ways";
import type { Point, Rect } from "#engine/shape";
import type { Heard, Live, SketchRoom, OwnSketch, Stance } from "#engine/sketch";
import { areaIn, innerHeard, innerRoom, movedBy } from "#scene/within";

/** Only what a view says, without anything that it leaves open. */
const saidIn = (view: ChartView = {}): ChartView =>
  Object.fromEntries(Object.entries(view).filter(([, one]) => one !== undefined));
/** On anything narrower, a chart begins at its front. */
const NARROW = 600;
/** Whoever hasn't drawn for a while doesn't make up for that. */
const LONG = 100;

export class Living implements Live, Hand {
  readonly keeps = true;
  private given: ChartOptions;
  /** Where somebody is, as far as no code says that. */
  private kept: ChartView = {};
  /** Where they want to be, until code has answered. Several keys can come before the next picture, and none of them is lost. */
  private wanted: ChartView | undefined;
  private readonly wake: () => void;
  private readonly hands: Hands;
  private readonly ways = new Ways();
  private readonly picture = new Picture();
  private hand: Point | undefined;
  /** A finger is on it, and no mouse. Nothing leans then. */
  private isFinger = false;
  /** What a hand has just chosen of the time. That is there at once, but not what comes after that by itself. */
  private byHand: Window | undefined;
  private room: Pick<SketchRoom, "wide" | "isFlat" | "time"> | undefined;
  /** The part of its box that belongs to it, when it lies behind a page. */
  private area: Rect | undefined;

  constructor(own: Own, wake: () => void) {
    [this.given, this.wake] = [own.given, wake];
    own.live = this;
    this.hands = new Hands({
      view: () => this.next,
      all: () => rangeOf(this.given),
      window: () => windowOf(this.given, this.next),
      step: () => this.given.step,
      lanes: () => this.given.lanes.map(({ id }) => id),
      isFront: () => this.isFrontIn(this.next),
      partAt: (at) => this.picture.partAt(at),
      laneAt: (at) => this.picture.laneAt(at),
      change: (view) => this.change(view),
      open: (id) => this.open(id),
      back: () => this.back(),
    });
  }

  // --- where somebody is

  /** Whatever code says about it counts. When code doesn't hear of any changes, the chart remembers all else by itself. */
  private get view(): ChartView {
    const { view = {}, onView } = this.given;
    return onView ? view : { ...this.kept, ...saidIn(view) };
  }
  /** The plane goes along with a hand, unless code says where it stands and doesn't want to hear of anything else. */
  private get handOnPlane(): Point | undefined {
    const { view, onView } = this.given;
    return onView || view?.at === undefined ? this.hand : undefined;
  }
  private get next(): ChartView {
    return this.wanted ?? this.view;
  }
  private isFrontIn(view: ChartView): boolean {
    return this.isFrontFor(view, this.room ?? { isFlat: false, wide: NARROW });
  }
  private isFrontFor(
    { isFront }: ChartView,
    { isFlat, wide }: Pick<SketchRoom, "isFlat" | "wide">,
  ): boolean {
    return this.given.isSmall === true || (isFront ?? (isFlat || wide < NARROW));
  }
  private change(view: ChartView): void {
    this.byHand = windowOf(this.given, view);
    const { onView } = this.given;
    if (onView) {
      this.wanted = view;
      onView(view);
    } else {
      this.kept = view;
    }
    this.wake();
  }
  private open(id: Lane["id"]): boolean {
    const { onOpen } = this.given;
    onOpen?.(id);
    return onOpen !== undefined;
  }
  private back(): boolean {
    const { onBack, path = [] } = this.given;
    const canGo = onBack !== undefined && path.length > 0;
    if (canGo) {
      onBack();
    }
    return canGo;
  }
  press(id: Lane["id"]): void {
    this.hands.press(id);
  }
  turn(): void {
    this.change({ ...this.next, isFront: !this.isFrontIn(this.next) });
  }

  // --- what code gives, and what a hand does

  take({ of }: OwnSketch): boolean | undefined {
    if (!isOwn(of)) {
      return undefined;
    }
    const [before, next] = [this.given, of.given];
    of.live = this;
    this.wanted = undefined;
    // When code says nothing any more, somebody still is where they were.
    this.kept = { ...this.kept, ...saidIn(before.view) };
    const isLike = hasSameNumbers(before, next);
    // Whoever gets the same numbers once more draws the same lines.
    this.given = isLike ? { ...next, lanes: before.lanes, usual: before.usual ?? [] } : next;
    this.ways.go(before, this.given);
    if (next.onView && this.hand && next.view?.at !== before.view?.at) {
      this.keepHand();
    }
    return !isLike || looksOther(before, next);
  }
  /** While a hand is on the chart, the plane is there. Only another moment from code takes it away. */
  private keepHand(): void {
    const { hand, picture, given } = this;
    const [now, wanted] = [hand && picture.momentAt(hand), given.view?.at];
    if (now === undefined || wanted === undefined || Math.abs(now - wanted) > given.step) {
      this.hand = undefined;
    }
  }
  hear(told: Heard): boolean {
    const heard = this.area ? innerHeard(told, this.area) : told;
    if (heard.does === "point") {
      this.hand = heard.at;
      if (!this.hands.isBusy) {
        this.read();
      }
      return true;
    }
    if (heard.does === "told") {
      // It tells a table, and nobody can use one.
      return false;
    }
    if (heard.does === "down") {
      this.isFinger = !heard.isMouse;
    }
    const isHeard = this.hands.hear(heard);
    if (isHeard && heard.does === "key") {
      // From here on, the plane belongs to the keys, until the mouse goes on. And what they want of the time glides there.
      [this.hand, this.byHand] = [undefined, undefined];
    }
    return isHeard;
  }
  /** Says which moment is below the hand, but only when that's another one. */
  private read(): void {
    const { picture, handOnPlane: hand, given, next: view } = this;
    const now = hand && picture.momentAt(hand);
    if (now !== undefined) {
      const at = given.from + Math.round((now - given.from) / given.step) * given.step;
      if (at !== view.at) {
        this.change({ ...view, at });
      }
    }
  }

  // --- a picture

  /** The room that belongs to it, as if there were nothing else. When its box is gone with its page, it stays where it was. */
  private inner(room: SketchRoom): readonly [area: Rect, room: SketchRoom] | undefined {
    this.area = areaIn(room, this.given.within) ?? this.area;
    return this.area && [this.area, innerRoom(room, this.area)];
  }
  draw(shapes: Parameters<Live["draw"]>[0], whole: SketchRoom): number | undefined {
    const { given, view, ways } = this;
    const [area, room] = this.inner(whole) ?? [undefined, whole];
    const after = Math.min(LONG, Math.max(0, room.time - (this.room?.time ?? room.time)));
    this.room = room;
    const window = windowOf(given, view);
    const isMoving = ways.advance(after, {
      ...{ window, isFront: this.isFrontIn(view), lean: this.leanIn(room), isCalm: room.isCalm },
      isByHand: this.byHand !== undefined && isSameRow(window, this.byHand),
    });
    this.picture.draw(shapes, { given, view, hand: this.handOnPlane, ...ways.now }, room);
    if (area && shapes.camera) {
      shapes.camera = movedBy(shapes.camera, area);
    }
    if (isMoving && this.hand) {
      // What leans brings another moment below the hand. Code hears of that after this picture, and not in the middle of it.
      void Promise.resolve().then(() => this.read());
    }
    return isMoving ? 0 : undefined;
  }
  /** What stands in space leans a bit toward the mouse. */
  private leanIn({ wide, high, isCalm }: SketchRoom): Point {
    const { hand, isFinger, given } = this;
    const isStill = isCalm || isFinger || given.isSmall === true;
    return hand && !isStill ? [(hand[0] / wide) * 2 - 1, (hand[1] / high) * 2 - 1] : [0, 0];
  }
  html(whole: SketchRoom): string {
    const { given, view, ways, picture } = this;
    const [area, room] = this.inner(whole) ?? [];
    if (!area || !room) {
      // Nobody knows yet where its place on the page is. Anywhere else, it would only jump from there.
      return "";
    }
    this.room = room;
    // Whoever has seen it from the front goes on from there when the engine draws it.
    ways.begin();
    return picture.html({ given, view }, room, [area, whole]);
  }

  // --- from one page to the next

  stand(whole: SketchRoom): Stance | undefined {
    const { given, view, ways } = this;
    const [area, room] = this.inner(whole) ?? [];
    if (!area || !room) {
      return undefined;
    }
    const front = this.room ? ways.now.front : Number(this.isFrontFor(view, room));
    const { middle, ...stance } = this.picture.stance({ given, view, front }, room);
    return { ...stance, middle: [middle[0] + area.x, middle[1] + area.y] };
  }
  /** Where somebody has gone in it, unless code keeps that by itself. */
  place(): ChartView | undefined {
    const { kept } = this;
    const isElsewhere = Object.values(kept).some((one) => one !== undefined);
    return this.isKeeper && isElsewhere ? kept : undefined;
  }
  /** It remembers by itself where somebody is. */
  private get isKeeper(): boolean {
    const { onView, isSmall } = this.given;
    return !onView && !isSmall;
  }
  goTo(place: unknown): void {
    if (this.isKeeper) {
      this.kept = soundView(place);
      this.wake();
    }
  }
}
