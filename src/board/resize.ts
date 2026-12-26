// What pulling an edge of a box says. A size is a number, except at the end of the room: there the box takes
// the rest, or fills the box around it.
import type { Way } from "#bones/place";
import { again, standsStill } from "#board/again";
import { Draft } from "#board/draft";
import { type Home, homeAt, slotIn } from "#board/home";
import { cellAt, type Kid, type Laid, numberOf } from "#board/lay";
import { type Reading, readingOf } from "#board/reading";
import { type Rect, size } from "#board/rect";
import { inSteps } from "#board/size";

/** Where the edges of a box are while a hand pulls one or two of them. */
export interface Stretch {
  readonly rect: Rect;
  /** Only these directions count. */
  readonly ways: readonly Way[];
  /** How far off a hand may be, in pixels of the page. */
  readonly slack: number;
}
const SIZES = ["wide", "high"] as const;
/** No page is smaller than this, and each has a round size. */
const [PAGE, STEP] = [200, 10];

export function resize(laid: Laid, box: string, stretch: Stretch): Reading | undefined {
  const { rect, ways, slack } = stretch;
  const at = numberOf(laid.page, box);
  const { up, box: facts } = cellAt(laid.page, at);
  const draft = new Draft();
  if (up < 0) {
    const round = (pixels: number): number => Math.max(PAGE, Math.round(pixels / STEP) * STEP);
    draft.set(box, Object.fromEntries(ways.map((way) => [SIZES[way], round(size(rect, way))])));
    return readingOf(laid, "size", draft.changes, box);
  }
  const home = homeAt(laid, up);
  // What lies on top has no neighbors, so it always gets a number.
  const kid = home.kids.find(({ cell }) => cell.at === at);
  for (const way of ways) {
    const isAlong = way === home.along;
    if (kid && isWhole(home, kid, way, stretch)) {
      const still = standsStill(kid, slotIn(home), slack);
      const stand = isAlong ? still : ({ ...still, across: "fill", isFull: true } as const);
      draft.settle(box, kid.box, again(kid, home.along, stand, isAlong || kid.box.rest === true));
    } else {
      const not = isAlong && facts.rest ? (["rest"] as const) : [];
      draft.set(box, { [SIZES[way]]: inSteps(size(rect, way)) }, not);
    }
  }
  return readingOf(laid, "size", draft.changes, box);
}
/** Whether it gets as big as its room: across, all of it, and along, what the others leave. */
function isWhole(home: Home, kid: Kid, way: Way, { rect, slack }: Stretch): boolean {
  const room = size(home.inner, way);
  if (way !== home.along) {
    return size(rect, way) > room - slack;
  }
  const others = home.kids.filter((one) => one !== kid);
  const taken = others.reduce((sum, one) => sum + size(one.rect, way) + home.gap, 0);
  const isFree = !home.isEndless && !others.some(({ box }) => box.rest);
  return isFree && size(rect, way) > room - taken - slack;
}
