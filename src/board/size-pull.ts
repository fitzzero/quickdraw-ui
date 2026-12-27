// One pull at the edges of a box, from the moment when the hand goes down until it lets go: how large the box gets, and why.
import { ALL, isAsLarge, type Large, type Sized, sizesFor } from "#board/as-large";
import type { Laid } from "#board/lay";
import { type Rect, size, start, stretch, type Way } from "#board/rect";
import { resize } from "#board/resize";
import { LEAST } from "#board/size";
import { Hold, type Off } from "#board/snap";

/** What a hand has pulled. */
export interface Pulled {
  /** How large it would be then. */
  readonly rect: Rect;
  readonly ways: readonly Way[];
  /** How far off the hand may be across and down, in pixels of the page. Without that, it clicks into nothing. */
  readonly off: readonly [across: Off, down: Off] | undefined;
  /** It's a new box. Whether that one fills its room is settled already. */
  readonly isDrawn?: boolean;
}
const BOTH = [0, 1] as const;
/** Nobody can pull a box over the edge of its room, but the last bit of that needn't be a whole pixel. */
const SLACK = 0.5;

export class SizePull {
  private readonly holds = [new Hold<Large>(), new Hold<Large>()] as const;
  /** How wide and how high the hand has it, but these don't tremble along. */
  private readonly calm: [across?: number, down?: number] = [];
  /** They only depend on the page, and while somebody pulls, that's always the one from before. */
  private known: { readonly laid: Laid; readonly box: string; readonly all: Sizes } | undefined;

  /** For a new box, nothing comes back when it isn't as large as anything. It's on the page already as it is. */
  pull(laid: Laid, box: string, pulled: Pulled): Sized | undefined {
    const { ways, off, isDrawn } = pulled;
    /** What it only seemed to be as large as. */
    const wrong = new Set<Large>();
    for (;;) {
      const goals = this.sizesOf(laid, box).map((all) => all.filter((one) => !wrong.has(one)));
      const rect = within(pulled, goals);
      const as = BOTH.map((way) =>
        ways.includes(way) && off
          ? this.holds[way].near(size(rect, way), of(goals[way], isDrawn), off[way])[0]
          : undefined,
      );
      const clicked = ways.filter((way) => as[way]);
      if (isDrawn && clicked.length === 0) {
        this.keep(as);
        return undefined;
      }
      const large = ways.reduce((now, way) => {
        const [first, long] = [start(now, way), size(now, way)];
        const by = off && !isDrawn ? this.follow(way, long, off[way]) : long;
        return stretch(now, way, first, first + (as[way]?.at ?? by));
      }, rect);
      const reading = resize(laid, box, {
        ...{ rect: large, slack: SLACK, ways: isDrawn ? clicked : ways },
        exact: off ? clicked : ways,
      });
      const lies = clicked.filter((way) => reading && !isAsLarge(reading, as[way], way));
      if (lies.length === 0) {
        this.keep(as);
        return reading && { reading, as };
      }
      lies.forEach((way) => as[way] && wrong.add(as[way]));
    }
  }
  private keep(as: Sized["as"]): void {
    BOTH.forEach((way) => this.holds[way].keep(as[way]));
  }
  /** Where it clicks into nothing, its size goes in steps. That one is the same for as long as the hand holds still. */
  private follow(way: Way, long: number, { tremble }: Off): number {
    const calm = this.calm[way] ?? long;
    // Beyond that, the hand has really moved, and then it's all of the way.
    const next = Math.abs(long - calm) > tremble ? long : calm;
    this.calm[way] = next;
    return next;
  }
  private sizesOf(laid: Laid, box: string): Sizes {
    if (this.known?.laid !== laid || this.known.box !== box) {
      this.known = { laid, box, all: BOTH.map((way) => sizesFor(laid, box, way)) };
    }
    return this.known.all;
  }
}
/** Those across, and those down. */
type Sizes = readonly (readonly Large[])[];
const of = (goals: readonly Large[] = [], isDrawn = false): readonly Large[] =>
  isDrawn ? goals.filter(({ key }) => key !== ALL) : goals;
/** More than all of its room is still that, and nothing is smaller than a box can be. */
const within = ({ rect, ways }: Pulled, goals: Sizes): Rect =>
  ways.reduce((now, way) => {
    const all = goals[way]?.find(({ key }) => key === ALL)?.at ?? Number.POSITIVE_INFINITY;
    const first = start(now, way);
    return stretch(now, way, first, first + Math.max(LEAST, Math.min(size(now, way), all)));
  }, rect);
