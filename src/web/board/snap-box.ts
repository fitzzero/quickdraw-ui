// A pull of a box on its page: it clicks into the sizes of the boxes beside it.
import { guidesBeside, type Sized } from "#board/as-large";
import { type Laid, numberOf } from "#board/lay";
import type { Reading } from "#board/reading";
import type { Point, Rect, Way } from "#board/rect";
import { type Pulled, SizePull } from "#board/size-pull";
import { BESIDE, type Off, offBy } from "#board/snap";
import { around, entryAt } from "#bones/address";
import { type Clicked, type Reach, Snapping } from "#web/board/snapping";

export type { Reach };
/** For each edge of a box that a hand has, how far that one goes when the box gets one pixel larger. */
export type Shares = ReadonlyMap<Way, number>;
/** Where a box stands: on which page, in which other box, and behind how many. */
export const spotOf = ({ page }: Laid, box: string): string =>
  `${page.screen} ${around(box)} ${numberOf(page, box)}`;

export class BoxSnapping extends Snapping {
  private size = new SizePull();

  /** The page is another one now. So what the hand has held there says nothing any more. */
  forget(): void {
    this.size = new SizePull();
  }
  /** How large a box gets. `corner` is where its page begins, and `rect` how large the hand has the box. */
  pull(laid: Laid, box: string, corner: Point, rect: Rect, shares: Shares): Sized | undefined {
    const ways = [...shares.keys()];
    const sized = this.size.pull(laid, box, { rect, ways, off: this.offFor(shares) });
    this.click([this.seen(sized, ways)], corner);
    return sized;
  }
  /**
   * A new box has found this place. There it gets as large as something beside it, where that's about what the hand has
   * pulled. `drawn` is how large that is.
   */
  fit(landing: Reading | undefined, drawn: Rect, corner: Point): Reading | undefined {
    if (!landing || landing.how === "cut") {
      this.land(landing);
      return landing;
    }
    const { after, box, changes, how } = landing;
    const facts = entryAt(after.tree, box)?.box;
    const ways = ([0, 1] as const).filter((way) => facts?.[way === 0 ? "wide" : "high"]);
    const rect = { ...landing.rect, wide: drawn.wide, high: drawn.high };
    const off = this.offFor(new Map(ways.map((way) => [way, 1])));
    const sized = off && this.size.pull(after, box, { rect, ways, off, isDrawn: true });
    // One sees already how large it is. So this only says what it's as large as.
    const like = this.seen(
      sized,
      ways.filter((way) => sized?.as[way]?.says),
    );
    this.click([like, { guides: [], holds: [spotOf(after, box)] }], corner);
    return sized
      ? { ...sized.reading, how, changes: [...changes, ...sized.reading.changes] }
      : landing;
  }
  /** A box goes to this place now, or to none. */
  land(reading: Reading | undefined): void {
    this.click([{ guides: [], holds: reading ? [spotOf(reading.after, reading.box)] : [] }]);
  }

  private offFor(shares: Shares): Pulled["off"] {
    const { most, surface } = this;
    const { zoom } = surface.view;
    // In the middle of its room, a box gets larger by two pixels for each one of the hand.
    const offIn = (way: Way): Off => offBy(most ?? 0, zoom * (shares.get(way) ?? 1));
    return most === undefined ? undefined : [offIn(0), offIn(1)];
  }
  private seen(sized: Sized | undefined, ways: readonly Way[]): Clicked {
    const { zoom } = this.surface.view;
    return {
      guides: sized ? guidesBeside(sized, ways, BESIDE / zoom) : [],
      holds: sized?.as.flatMap((one, way) => (one ? `${way} ${one.key}` : [])) ?? [],
    };
  }
}
