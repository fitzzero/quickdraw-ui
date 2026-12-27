// Nobody gets pushed. Whoever has scrolled goes on seeing the same things at the same place, whatever comes, goes or
// gets another size around them. Browsers do that in their own ways, and not all of them do. So the style sheets switch
// it off, and this is the one rule for all.
//
// Whoever is where a list opens sees what comes in there: at its top, or at the end of one that opens at its end. A
// browser stays there by itself.
import { outwards } from "#web/focus";
import { isNewAtEnd } from "#web/own";
import { type Scroller, scrollersIn } from "#web/scroller";
import type { Twin } from "#web/twin";

/** What has happened on a page since somebody looked. */
export interface Moved {
  /** Rows that somebody put elsewhere. Nobody follows those. */
  readonly went: ReadonlySet<Element>;
  /** Boxes that weren't there before, and lists with a new row at their end. */
  readonly came: ReadonlySet<Element>;
  /** One has pressed something oneself, so one wants to see what has come of it. */
  readonly isOwn?: boolean;
}
const NOTHING: Moved = { went: new Set(), came: new Set() };

/** What one sees in every box that one has scrolled, as it was when this was made. */
export class Sight {
  /** In a smaller window, something that it has held on to is out of sight by now. */
  isOut = false;
  private readonly twin: Twin;
  private readonly views: readonly {
    readonly scroller: Scroller;
    readonly by: number;
    /** Where one is away from where it opens. One that is cut off can get higher where nobody sees it. */
    readonly seen: ReturnType<Scroller["seen"]> | undefined;
  }[];
  constructor(twin: Twin) {
    this.twin = twin;
    this.views = scrollersIn(twin).map((scroller) => ({
      ...{ scroller, by: scroller.by },
      seen: scroller.isAway ? scroller.seen(true) : undefined,
    }));
  }
  /** Whether nobody has scrolled since then. */
  get isStill(): boolean {
    return this.views.every(({ scroller, by }) => scroller.by === by);
  }
  /** Brings what one saw to the same place again. */
  hold({ went, came, isOwn }: Moved = NOTHING): void {
    for (const { scroller, seen } of this.views) {
      if (!seen) {
        continue;
      }
      if (isOwn && isNewAtEnd(this.twin, came, scroller)) {
        scroller.goTo(0);
        continue;
      }
      const isStill = (thing: Element): boolean =>
        thing.isConnected && [...outwards(thing, scroller.view)].every((one) => !went.has(one));
      const [thing, before = 0] = seen.find(([one]) => isStill(one)) ?? [];
      if (thing) {
        scroller.goTo(scroller.by + scroller.from(thing) - before);
        this.isOut ||= before >= scroller.long;
      }
    }
  }
}
