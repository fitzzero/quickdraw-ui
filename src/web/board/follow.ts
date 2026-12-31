// Following somebody: a press on their sign, and the view goes along with what they do, wherever that is on the
// board. It ends with one's own move, and nothing pulls the view back after that.
import { type Flight, flightOf } from "#board/flight";
import type { Point, Rect } from "#board/rect";
import type { Follow } from "#board/strokes";
import type { View } from "#board/view";
import {
  isAlike,
  isSameWhere,
  keyOf,
  touchedBy,
  watch,
  watchPoint,
  type Where,
  whereIs,
} from "#board/whereabouts";
import type { Hand, Stroke, Who } from "#board/wire";
import { People } from "#web/board/people";
import { rectOn } from "#web/board/sheets";
import type { Others } from "#web/board/others";
import type { Surface } from "#web/board/surface";

/**
 * The view only goes where somebody stays so long, in milliseconds. A mouse often passes other pages on its way. But
 * whoever never rests doesn't lose anybody either: after the longer time it goes there all the same.
 */
const [STAYS, LATEST] = [300, 1000];
/** So near above a page, somebody means that one. There is its name. */
const NAME = 30;

/** What it takes to follow somebody. */
export interface Around {
  readonly others: Pick<Others, "people" | "colorOf">;
  /** Hears about each press on a sign, and does it. `isByHand` is false for a key. */
  readonly press: (press: () => void, isByHand: boolean) => void;
  /** The view goes somewhere. A mouse that nobody moves doesn't point at anything there. */
  readonly fly: () => void;
}
export class Following {
  /** Whom. They can be away for a while, and it goes on once they are back. */
  whom: Who | undefined;
  readonly people: People;
  private readonly surface: Surface;
  private readonly around: Around;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  /** Where everybody was last. */
  private readonly places = new Map<string, Where>();
  /** Where everything lay before the last stroke. */
  private before: ReadonlyMap<string, Point> = new Map();
  /** What the view shows, and what it's going to show once they have stayed there. */
  private at: Where | undefined;
  private next: Where | undefined;
  private since = 0;
  private timer = 0;
  private flight: Flight | undefined;
  private began = 0;
  /** The view as it was in the last picture. With another one, somebody has moved it themselves. */
  private view: View | undefined;

  constructor(surface: Surface, around: Around) {
    [this.surface, this.around] = [surface, around];
    this.people = new People(({ who, isFollowed }, isByHand) =>
      around.press(() => (isFollowed ? this.stop() : this.start(who)), isByHand),
    );
  }
  /** Somebody has come or gone, or the light is another one. */
  refresh(): void {
    const { whom, around } = this;
    const { others } = around;
    const all = others.people.map(({ who, isAway }) => ({
      ...{ who, isAway, color: others.colorOf(who) },
      isFollowed: whom !== undefined && keyOf(who) === keyOf(whom),
    }));
    // Somebody whom one follows can be away for a while.
    this.people.show(all.filter(({ isAway, isFollowed }) => !isAway || isFollowed));
  }

  private start(who: Who): void {
    const { surface } = this;
    this.stop();
    [this.whom, this.at] = [who, this.places.get(keyOf(who))];
    // From now on whatever gets selected is one's own move.
    surface.pick(undefined);
    surface.goal = undefined;
    // Nobody hears from where they look. So the view shows what they do from the front.
    surface.angle.goToFront();
    this.view = surface.view;
    this.refresh();
    surface.ears.say(`You follow ${who.name}, until you move the board yourself.`);
    surface.ears.wake();
  }
  stop(): void {
    clearTimeout(this.timer);
    const { surface, flight } = this;
    // Whoever turns the board ends this, and then it can already be about their own view.
    surface.ahead = surface.ahead === flight?.to ? undefined : surface.ahead;
    [this.at, this.next, this.flight, this.timer] = [undefined, undefined, undefined, 0];
    if (this.whom) {
      this.whom = undefined;
      this.refresh();
    }
  }

  // --- where they are

  /** Whether the view is about to go where they have just drawn, or is on its way there. */
  isComing(who: Who): boolean {
    const { whom, flight, next, surface } = this;
    const { view } = surface;
    const isWhom = whom !== undefined && keyOf(whom) === keyOf(who);
    return isWhom && (flight !== undefined || this.viewFrom(view, next) !== view);
  }
  hear(by: Who, hand: Hand): void {
    const pageAt = (at: Point): string | undefined => this.surface.sheetAt(at, NAME)?.name;
    this.goes(by, whereIs(hand, pageAt));
  }
  /** Somebody else has drawn, and one sees it already. */
  drew(stroke: Stroke): void {
    const touched = touchedBy(stroke, (name) => {
      const rect = this.rectOf(name);
      return rect && { rect, before: this.before.get(name) };
    });
    this.goes(stroke.by, touched.length > 0 ? touched : undefined);
  }
  /** A stroke has come. Nothing lies where it's going to yet, and pages can have other names. */
  follow(to: Follow): void {
    const { sheets, sentences } = this.surface;
    this.before = new Map([
      ...sheets.all.map(({ name, place }) => [to(name), place] as const),
      ...sentences.all.map(({ id, rect }) => [`"${id}`, [rect.x, rect.y]] as const),
    ]);
    const now = (where: Where | undefined): Where | undefined =>
      where && "point" in where ? where : where?.map(to);
    [this.at, this.next] = [now(this.at), now(this.next)];
    for (const [who, where] of this.places) {
      this.places.set(who, now(where) ?? where);
    }
  }
  private goes(who: Who, where: Where | undefined): void {
    if (!where) {
      return;
    }
    this.places.set(keyOf(who), where);
    if (!this.whom || keyOf(this.whom) !== keyOf(who) || isSameWhere(where, this.next)) {
      return;
    }
    clearTimeout(this.timer);
    if (isSameWhere(where, this.at)) {
      [this.next, this.timer] = [undefined, 0];
      return;
    }
    const now = performance.now();
    this.since = this.next ? this.since : now;
    this.next = where;
    const wait = Math.max(0, Math.min(STAYS, this.since + LATEST - now));
    this.timer = window.setTimeout(() => {
      [this.at, this.next, this.timer] = [where, undefined, 0];
      this.surface.ears.wake();
    }, wait);
  }

  // --- the view

  /** Right before a picture. */
  step(): void {
    const { whom, surface } = this;
    if (!whom) {
      return;
    }
    if (surface.angle.isStill) {
      // On the way to the front, the view moves along with that.
      this.view = surface.view;
    }
    if (this.isTaken) {
      this.stop();
      return;
    }
    const time = this.still.matches ? Number.POSITIVE_INFINITY : performance.now() - this.began;
    const goal = surface.ahead ?? surface.view;
    const to = this.viewFrom(goal, this.at);
    if (to !== goal) {
      this.flight = flightOf(surface.view, to, surface.pane, this.flight?.speedAt(time));
      this.began = performance.now();
      this.around.fly();
    }
    const { flight } = this;
    if (flight) {
      const passed = this.still.matches ? time : performance.now() - this.began;
      surface.view = flight.at(passed);
      this.view = surface.view;
      this.flight = passed < flight.long ? flight : undefined;
      surface.ahead = this.flight?.to;
      surface.ears.wake();
    }
  }
  /** Somebody has pushed the board, turned it or zoomed, has begun to draw, or has selected something. */
  private get isTaken(): boolean {
    const { view, goal, act, selected, angle } = this.surface;
    // Two fingers that only rest on a trackpad can say that they scroll, by nothing.
    const isMoved = goal !== undefined || !this.view || !isAlike(view, this.view);
    return isMoved || angle.isAside || act !== undefined || selected !== undefined;
  }
  /** The view in which one sees where they are. Mostly it's this one. */
  private viewFrom(view: View, at: Where | undefined): View {
    const { surface } = this;
    if (!at) {
      return view;
    }
    const die = surface.die();
    return "point" in at
      ? watchPoint(view, surface.pane, at.point, die)
      : watch(
          view,
          surface.pane,
          at.flatMap((name) => this.rectOf(name) ?? []),
          die,
        );
  }
  private rectOf(name: string): Rect | undefined {
    const sheet = this.surface.sheetNamed(name);
    return sheet ? rectOn(sheet) : this.surface.sentences.named(name.slice(1))?.rect;
  }
}
