// The view of whoever follows somebody: it flies to where they are, and turns to the side from which they look. Until one moves
// the board oneself.
import { type Flight, flightOf } from "#board/flight";
import type { Rect } from "#board/rect";
import { FRONT, isFace, isFront, isSameTurn, nearest, type Turn } from "#board/turn";
import type { View } from "#board/view";
import { isAlike, watch, watchPoint, type Where } from "#board/whereabouts";
import { rectOn } from "#web/board/sheets";
import { isNear, type Surface } from "#web/board/surface";

/** Where a page or a sentence is on the board, by the names that a `Where` has. */
export function rectOf(surface: Surface, name: string): Rect | undefined {
  const sheet = surface.sheetNamed(name);
  return sheet ? rectOn(sheet) : surface.sentences.named(name.slice(1))?.rect;
}

export class FollowView {
  private readonly surface: Surface;
  /** The view goes somewhere by itself. */
  private readonly onFly: () => void;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");
  /** Where they are is always found from the front. This is the view from there, whichever side one looks from. */
  private front: View;
  /** The view as it was in the last picture, and the side. With another one, somebody has moved or turned it themselves. */
  private view: View;
  private turn: Turn = FRONT;
  private flight: Flight | undefined;
  private began = 0;
  /** All that one sees from the front stays in sight while the board turns. Otherwise the view from the side is found anew. */
  private isKept = true;

  constructor(surface: Surface, onFly: () => void) {
    [this.surface, this.onFly] = [surface, onFly];
    [this.front, this.view] = [surface.view, surface.view];
  }
  /** From wherever one looks right now, it goes to this side. */
  begin(turn: Turn): void {
    const { surface } = this;
    const { angle } = surface;
    // Whoever has looked from the side already can have begun there. Then something else than that stays in sight.
    const isKept = isFront(angle.at) && !angle.isStill;
    [this.turn, surface.goal] = [angle.goal, undefined];
    this.turnTo(FRONT);
    [this.front, this.view, this.isKept] = [surface.ahead ?? surface.view, surface.view, isKept];
    this.turnTo(turn);
  }
  /** Nobody follows any more. */
  end(): void {
    const { surface, flight } = this;
    // Whoever turns the board ends this, and then it can already be about their own view.
    surface.ahead = surface.ahead === flight?.to ? undefined : surface.ahead;
    this.flight = undefined;
    this.letGo();
  }
  /** The board turns to where they look from. At rest, the view goes along with that. */
  turnTo(turn: Turn): void {
    const { surface, flight } = this;
    const { angle } = surface;
    if (isSameTurn(turn, this.turn)) {
      return;
    }
    this.turn = turn;
    this.isKept &&= !flight && (angle.isStill || isFront(angle.at));
    surface.turnTo(turn);
    this.isKept &&= surface.goal === undefined;
    surface.goal = undefined;
    this.onFly();
  }
  /** Nobody pulls the die any more. So the board goes on into the nearest view, as when one lets go of it oneself. */
  letGo(): void {
    if (!isFace(this.turn) && isSameTurn(this.surface.angle.goal, this.turn)) {
      this.turnTo(nearest(this.turn));
    }
  }
  get isFlying(): boolean {
    return this.flight !== undefined;
  }
  /** Somebody has pushed the board, turned it or zoomed, has begun to draw, or has selected something. */
  get isTaken(): boolean {
    const { view, goal, act, selected, angle } = this.surface;
    // While the board turns, the view moves along with that. And two fingers that only rest on a trackpad can say that they
    // scroll, by nothing.
    const isThere = angle.isUntouched || isAlike(view, this.view);
    const isTurned = !isSameTurn(angle.goal, this.turn);
    return (
      goal !== undefined || !isThere || isTurned || act !== undefined || selected !== undefined
    );
  }

  /** Whether one sees where they are, or will once the view is there. */
  shows(at: Where | undefined): boolean {
    return this.frontFor(at) === this.front;
  }
  /** The view from the front in which one sees where they are. Mostly it's the same one. */
  private frontFor(at: Where | undefined): View {
    const { front, surface } = this;
    const { pane } = surface;
    if (!at) {
      return front;
    }
    const die = surface.die();
    return "point" in at
      ? watchPoint(front, pane, at.point, die)
      : watch(
          front,
          pane,
          at.flatMap((name) => rectOf(surface, name) ?? []),
          die,
        );
  }
  /** Right before a picture. */
  step(at: Where | undefined): void {
    const { surface } = this;
    const { angle } = surface;
    if (angle.isUntouched) {
      this.view = surface.view;
    }
    if (angle.isAside && !this.flight && !angle.isStill && surface.view === this.view) {
      // Nobody has moved it. But it has just flown here, or the window is another one.
      this.isKept = false;
    }
    const front = this.frontFor(at);
    if (front !== this.front || (!this.isKept && (angle.isAside || this.flight))) {
      this.front = front;
      this.goTo(angle.viewFor(front));
    }
    const { flight, passed } = this;
    if (flight) {
      surface.view = flight.at(passed);
      this.view = surface.view;
      this.flight = passed < flight.long ? flight : undefined;
      surface.ahead = this.flight?.to;
      surface.ears.wake();
    }
  }
  /** So many milliseconds of the flight are over. */
  private get passed(): number {
    return this.still.matches ? Number.POSITIVE_INFINITY : performance.now() - this.began;
  }
  private goTo(to: View): void {
    const { surface, flight, passed } = this;
    this.isKept = true;
    if (!flight && isNear(surface.view, to)) {
      // Nothing moves. But from the side, only this very view is the one with which the next turn begins.
      [surface.view, this.view] = [to, to];
      return;
    }
    this.flight = flightOf(surface.view, to, surface.pane, flight?.speedAt(passed));
    this.began = performance.now();
    this.onFly();
  }
}
