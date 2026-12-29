// A scene on a page, for as long as its box is there. It knows what stands there, from where somebody looks, and what they do.
import type { Id } from "#engine/list";
import type { Point, Rect } from "#engine/shape";
import type { Heard, Live, SketchRoom, OwnSketch, Stance } from "#engine/sketch";
import { FRONT, Gaze, HOME, nameHigh } from "#scene/gaze";
import type { SceneOptions, SceneStand } from "#scene/given";
import { type Doing, Hands } from "#scene/hands";
import { hasOtherThings, isOwn, looksOther, type Own } from "#scene/own";
import { Shown } from "#scene/shown";
import { toldFor } from "#scene/told";
import { areaIn } from "#scene/within";

/** Whoever hasn't drawn for a while doesn't make up for that. */
const LONG = 100;
/** On anything narrower, a scene begins at its front. */
const NARROW = 560;
const NOWHERE: Point = [0, 0];
const isTurned = ({ canTurn }: SceneOptions): boolean => canTurn === true;

export class Living implements Live, Doing {
  readonly keeps = true;
  given: SceneOptions;
  private readonly wake: () => void;
  private readonly gaze: Gaze;
  private readonly shown: Shown;
  private readonly hands = new Hands(this);
  private room: SketchRoom | undefined;
  private area: Rect | undefined;
  /** From where code wants it to be seen, or the page. */
  private asked: SceneStand;
  /** There is something else in it than what stands there. */
  private isOld = true;

  constructor(own: Own, wake: () => void) {
    const { given } = own;
    own.live = this;
    [this.given, this.wake] = [given, wake];
    this.asked = given.stand ?? HOME;
    this.gaze = new Gaze(this.asked);
    this.shown = new Shown(this.asked.around);
  }

  // --- what code gives

  take({ of }: OwnSketch): boolean | undefined {
    if (!isOwn(of)) {
      return undefined;
    }
    const [before, next] = [this.given, of.given];
    of.live = this;
    const isOther = hasOtherThings(before, next);
    this.given = next;
    this.isOld ||= isOther;
    if (isOther) {
      this.hands.lose();
    }
    return isOther || looksOther(before, next);
  }

  // --- what a hand does

  thingAt(at: Point): Id | undefined {
    return this.shown.picture.thingAt(at);
  }
  nextTo(from: Id | undefined, way: Point): Id | undefined {
    return this.shown.picture.nextTo(from, way);
  }
  pull(by: Point): void {
    this.gaze.pull(by);
  }
  /** To the front, or back to where one sees its depth. */
  turn(): void {
    const isFront = this.gaze.aim.above >= FRONT.above;
    const depth = this.asked.above >= FRONT.above ? (this.given.stand ?? HOME) : this.asked;
    this.gaze.fly(isFront ? depth : FRONT, this.room?.isCalm);
    this.wake();
  }
  /** Somebody presses its name. */
  press(id: Id): void {
    this.given.onPress?.(id);
  }
  hear(heard: Heard): boolean {
    return this.hands.hear(heard);
  }
  told(): string | undefined {
    const { keyed } = this.hands;
    return keyed === undefined ? undefined : toldFor(keyed);
  }

  // --- a picture

  /** From where the page wants it to be seen. While that stays the same, a hand can have pulled it elsewhere. */
  private look({ isFlat, wide }: Pick<SketchRoom, "isFlat" | "wide">, isAtOnce: boolean): void {
    const asked = isFlat || wide < NARROW ? FRONT : (this.given.stand ?? HOME);
    const isOther = asked.around !== this.asked.around || asked.above !== this.asked.above;
    this.asked = asked;
    if (isOther) {
      this.gaze.fly(asked, isAtOnce);
    }
  }
  /** The part of the page that belongs to it. When its box is gone with its page, it stays where it was. */
  private areaFor(room: SketchRoom): Rect | undefined {
    this.area = areaIn(room, this.given.within) ?? this.area;
    return this.area;
  }
  draw(shapes: Parameters<Live["draw"]>[0], room: SketchRoom): number | undefined {
    const { given, gaze, hands, shown, room: last } = this;
    const area = this.areaFor(room) ?? { x: 0, y: 0, wide: room.wide, high: room.high };
    const passed = Math.max(0, room.time - (last?.time ?? room.time));
    const after = Math.min(LONG, passed);
    const isAtOnce = room.isCalm || !last;
    this.room = room;
    this.look(room, isAtOnce);
    const isOther = isAtOnce || last.wide !== room.wide || last.high !== room.high;
    gaze.move(area, isOther, nameHigh(given, room));
    shown.follow(given, room, this.isOld);
    this.isOld = false;
    const isFlying = gaze.advance(after, room.isCalm ? NOWHERE : this.leanIn(room));
    const how = {
      given,
      area,
      pointed: hands.pointed,
      ...gaze.sight(isTurned(given), room.passing),
    };
    // Whoever comes with a whole page rises with all of it, and not one after the other.
    const isThere = room.isCalm || (!last && room.passing !== undefined);
    const next = shown.draw(shapes, how, { after, all: passed, isAtOnce: isThere }, room);
    const isMoving = isFlying || next === 0;
    if (isMoving && hands.isPointing) {
      // What moves brings something else below the hand. Code hears of that after this picture, and not in the middle of it.
      void Promise.resolve().then(() => this.hands.look());
    }
    return isMoving ? 0 : next;
  }
  /** What stands in space leans a bit toward the mouse. */
  private leanIn({ wide, high }: SketchRoom): Point {
    const { mouse } = this.hands;
    return mouse ? [(mouse[0] / wide) * 2 - 1, (mouse[1] / high) * 2 - 1] : NOWHERE;
  }
  html(room: SketchRoom): string {
    const { given, gaze, hands, shown } = this;
    const area = this.areaFor(room);
    if (!area) {
      // Nobody knows yet where its place on the page is. Anywhere else, it would only jump from there.
      return "";
    }
    this.look(room, true);
    gaze.move(area, true);
    gaze.settle();
    // Whoever has seen it like this goes on from there when the engine draws it.
    this.isOld = false;
    const how = { given, area, pointed: hands.pointed, ...gaze.sight(isTurned(given)) };
    return shown.html(how, room);
  }

  // --- from one page to the next

  stand(room: SketchRoom): Stance | undefined {
    const area = this.areaFor(room);
    if (!this.room) {
      this.look(room, true);
    }
    return area && this.gaze.stance(area, isTurned(this.given));
  }
  /** What a hand has made different: from where they look at it, and at which thing they are with the keys. */
  place(): Spot | undefined {
    const [{ around, above }, { asked, hands }] = [this.gaze.aim, this];
    const isPulled = around !== asked.around || above !== asked.above;
    const at = hands.keyed;
    return isPulled || at !== undefined
      ? { ...(isPulled && { around, above }), ...(at !== undefined && { at }) }
      : undefined;
  }
  goTo(place: unknown): void {
    const { around, above, at } = (place ?? {}) as Partial<Record<keyof Spot, unknown>>;
    if (Number.isFinite(around) && Number.isFinite(above)) {
      this.gaze.fly({ around: Number(around), above: Number(above) }, this.room === undefined);
    }
    // Whoever keeps places brings the focus back to it.
    this.hands.keyed = this.given.things.find(({ id }) => id === at)?.id;
    this.wake();
  }
}
/** Where somebody is in a scene. It's plain data, and an app keeps it with the address. */
interface Spot extends Partial<SceneStand> {
  readonly at?: Id;
}
