// Following somebody: a press on their sign, and the view goes along with what they do, wherever that is on the
// board, and from whichever side they look at it. It ends with one's own move, and nothing pulls the view back after that.
import { wordsCalled } from "#board/at-once";
import { holds, type Point } from "#board/rect";
import type { Follow } from "#board/strokes";
import { FRONT, type Turn, within } from "#board/turn";
import { isSameWhere, keyOf, touchedBy, type Where, whereIs } from "#board/whereabouts";
import type { Hand, Stroke, Who } from "#board/wire";
import { FollowView, rectOf } from "#web/board/follow-view";
import { People } from "#web/board/people";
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
  /** How the view gets there. */
  private readonly along: FollowView;
  /** Where everybody was last. And from which side they looked, in the window that they have used last. */
  private readonly places = new Map<string, Where>();
  private readonly turns = new Map<string, { readonly page: string; readonly turn: Turn }>();
  /** Where everything lay before the last stroke. */
  private before: ReadonlyMap<string, Point> = new Map();
  /** What the view shows, and what it's going to show once they have stayed there. */
  private at: Where | undefined;
  private next: Where | undefined;
  private since = 0;
  private timer = 0;

  constructor(surface: Surface, around: Around) {
    [this.surface, this.around] = [surface, around];
    this.along = new FollowView(surface, around.fly);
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
    if (all.some(({ isAway, isFollowed }) => isAway && isFollowed)) {
      this.along.letGo();
    }
  }

  private start(who: Who): void {
    const { surface } = this;
    this.stop();
    [this.whom, this.at] = [who, this.places.get(keyOf(who))];
    // From now on whatever gets selected is one's own move.
    surface.pick(undefined);
    this.along.begin(this.turns.get(keyOf(who))?.turn ?? FRONT);
    this.refresh();
    surface.ears.say(`You follow ${who.name}, until you move the board yourself.`);
    surface.ears.wake();
  }
  stop(): void {
    clearTimeout(this.timer);
    [this.at, this.next, this.timer] = [undefined, undefined, 0];
    if (this.whom) {
      this.whom = undefined;
      this.along.end();
      this.refresh();
    }
  }

  // --- where they are

  /** Whether the view is about to go where they have just drawn, or is on its way there. */
  isComing(who: Who): boolean {
    return this.isWhom(who) && (this.along.isFlying || !this.along.shows(this.next));
  }
  private isWhom(who: Who): boolean {
    return this.whom !== undefined && keyOf(this.whom) === keyOf(who);
  }
  /** `page` is the window of theirs that says it. */
  hear(by: Who, hand: Hand, page: string): void {
    const where = this.placeOf(hand);
    const { page: last = page } = this.turns.get(keyOf(by)) ?? {};
    // Another window of theirs can say that it's still there, and nobody looks at that one.
    if (page === last || where || hand.turn) {
      const turn = hand.turn ? within(hand.turn) : FRONT;
      this.turns.set(keyOf(by), { page, turn });
      if (this.isWhom(by) && !this.along.isTaken) {
        this.along.turnTo(turn);
      }
    }
    if (where) {
      this.goes(by, where);
    } else if (this.isWhom(by) && this.next && "point" in this.next) {
      // They only went past the empty board, on their way to a bar or out of the window.
      clearTimeout(this.timer);
      [this.next, this.timer] = [undefined, 0];
    }
  }
  /**
   * From the side, a mouse at the edge of the window is far out on the board. And nobody makes anything from there. So then the
   * empty board is nothing to look at, but a sentence on it is.
   */
  private placeOf(hand: Hand): Where | undefined {
    const { surface } = this;
    const where = whereIs(hand, (at) => surface.sheetAt(at, NAME)?.name);
    if (!hand.turn || !where || !("point" in where)) {
      return where;
    }
    const all = surface.sentences.from(surface.view.zoom);
    const said = all.find(({ rect }) => holds(rect, where.point));
    return said && [wordsCalled(said.id)];
  }
  /** Somebody else has drawn, and one sees it already. */
  drew(stroke: Stroke): void {
    const touched = touchedBy(stroke, (name) => {
      const rect = rectOf(this.surface, name);
      return rect && { rect, before: this.before.get(name) };
    });
    if (touched.length > 0) {
      this.goes(stroke.by, touched);
    }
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
  private goes(who: Who, where: Where): void {
    this.places.set(keyOf(who), where);
    if (!this.isWhom(who) || isSameWhere(where, this.next)) {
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
    const { whom, along } = this;
    if (whom && along.isTaken) {
      this.stop();
    } else if (whom) {
      along.step(this.at);
    }
  }
}
