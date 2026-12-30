// Nobody gets pushed. Whoever has scrolled goes on seeing the same things at the same place, whatever comes, goes or
// gets another size around them. Browsers do that in their own ways, and not all of them do. So the style sheets switch
// it off, and this is the one rule for all.
//
// Whoever is where a list opens sees what comes in there: at its top, or at the end of one that opens at its end. A
// browser stays there by itself. Whoever is only a few pixels away from such an end is there as well, unless they scroll
// right now: they see what comes in, and also the last lines of what is still being written.
import { outwards } from "#web/focus";
import { isNewAtEnd } from "#web/own";
import { pull, Scroller, scrollersIn, type Seen, type Stand } from "#web/scroller";
import type { Twin } from "#web/twin";

/** What has happened on a page since somebody looked. */
export interface Moved {
  /** Rows that somebody put elsewhere. Nobody follows those. */
  readonly went: ReadonlySet<Element>;
  /** Boxes that weren't there before, and lists with a new row at their end. */
  readonly came: ReadonlySet<Element>;
  /** One has pressed something oneself, so one wants to see what has come of it. */
  readonly isOwn?: boolean;
  /** Somebody types in here. So whatever this stands in is up to the browser, which shows the cursor. */
  readonly typed?: Element | undefined;
}
const NONE: ReadonlySet<Element> = new Set();

interface View {
  readonly scroller: Scroller;
  /** Where it was when everything stood there. */
  stand: Stand;
  /** So far somebody has scrolled it since the picture before. */
  went: number;
  /** Where one is away from where it opens. One that is cut off can get higher where nobody sees it. */
  seen: readonly Seen[] | undefined;
}
/** What one sees in every box that one has scrolled. */
export class Sight {
  /** Something that it has held on to is out of sight by now, as in a smaller window. */
  isOut = false;
  readonly twin: Twin;
  private readonly views: readonly View[];
  constructor(twin: Twin) {
    this.twin = twin;
    this.views = scrollersIn(twin).map((scroller) => ({
      ...{ scroller, stand: scroller.stand, went: 0 },
      seen: scroller.isAway ? scroller.seen(true) : undefined,
    }));
  }
  /** Whether nobody has scrolled since then. */
  get isStill(): boolean {
    return this.views.every(({ scroller, stand }) => scroller.by === stand.by);
  }
  /** Somebody may be scrolling already, and the browser only says so with its next picture. */
  notice(): void {
    for (const { scroller, stand } of this.views) {
      if (scroller.by !== stand.by) {
        pull(scroller.view);
      }
    }
  }
  /**
   * Somebody has scrolled this, and what they see has moved along. So when another size comes in the same moment, nobody is
   * taken back or pushed.
   */
  follow(view: Element): void {
    const one = this.views.find(({ scroller }) => scroller.view === view);
    if (!one) {
      return;
    }
    const { scroller, stand, seen } = one;
    const went = scroller.wentFrom(stand, one.went);
    const { long } = scroller;
    /** How far out of sight something begins. */
    const farOf = ([, from]: Seen): number => Math.max(-from, from - long, 0);
    [one.stand, one.went] = [scroller.stand, went];
    one.seen = scroller.isAway
      ? seen
          ?.map(([thing, from]): Seen => [thing, from - went])
          .sort((first, second) => farOf(first) - farOf(second))
      : undefined;
  }
  /** Brings what one saw to the same place again. */
  hold(moved: Partial<Moved> = {}): void {
    const { typed } = moved;
    for (const one of this.views) {
      const { scroller, seen } = one;
      if (seen && !(typed && scroller.view.contains(typed))) {
        this.settle(one, seen, moved);
        one.stand = scroller.stand;
      }
    }
  }
  private settle(
    one: View,
    seen: readonly Seen[],
    { went = NONE, came = NONE, isOwn = false }: Partial<Moved>,
  ): void {
    const { scroller, stand } = one;
    const sees = seen.find(([some]) => isThere(some, scroller, went));
    const isAtEnd = scroller.isNearEnd(stand) && !scroller.isPulled;
    const isNew = (isOwn || isAtEnd) && isNewAtEnd(this.twin, came, scroller);
    if (isNew || (isAtEnd && sees && isOther(one, sees))) {
      scroller.goTo(0);
      // One is at the end from now on, whatever one saw before.
      one.seen = undefined;
    } else if (sees) {
      const [thing, before] = sees;
      // At the end, one stays as far from that as before, however much room there is by now.
      scroller.goTo(isAtEnd ? stand.by : scroller.by + scroller.from(thing) - before);
      const from = isAtEnd ? scroller.from(thing) : before;
      this.isOut ||= !scroller.shows(from);
      // Everything else can stand anywhere by now, until somebody looks again.
      one.seen = [[thing, from]];
    }
  }
}
/** The same for one box, and only for a moment. What comes back brings what one sees in there right now to its place again. */
export const holdIn = (twin: Twin, view: HTMLElement): (() => void) =>
  new Scroller(twin, view).hold();
/** What isn't there any more has no place, and neither has a line that a row doesn't show now. */
const isThere = (thing: Element, { view }: Scroller, went: ReadonlySet<Element>): boolean =>
  thing.getClientRects().length > 0 &&
  [...outwards(thing, view)].every((outer) => !went.has(outer));
/** Whether there is more now from where something begins to the end of all that scrolls, or less. */
function isOther({ scroller, stand }: View, [thing, before]: Seen): boolean {
  const { end = 0 } = scroller.stand;
  return Math.abs(end - scroller.from(thing) - ((stand.end ?? 0) - before)) > 1;
}
