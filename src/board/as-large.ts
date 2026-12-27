// How large a box can get that somebody pulls: as large as one beside it, as all of its room, half of that or a third, or as
// large as a finger needs it. Any other size is one in small steps.
import { homeAt } from "#board/home";
import { briefly, type Guide, sizeGuide } from "#board/in-line";
import { cellAt, isOnlyWords, type Laid, numberOf, pathOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import { distance, size, type Way } from "#board/rect";
import { roomFor } from "#board/resize";
import type { Goal } from "#board/snap";
import { entryAt } from "#bones/address";
import { type Cell, isLifted } from "#engine/page";

/** A size that a hand can mean. */
export interface Large extends Goal {
  /** What one reads behind the number, such as "as Save". */
  readonly says?: string;
  /** The box that it's as large as, by its address. */
  readonly of?: string;
}
/** All of the room is a size without a number. */
export const ALL = "all";
/** A finger needs that much, in both directions. */
const FINGER = 44;
const SIZES = ["wide", "high"] as const;

/** All sizes that a hand can mean for this box in this direction. Where two are the same, the first one says why. */
export function sizesFor(laid: Laid, path: string, way: Way): readonly Large[] {
  const at = numberOf(laid.page, path);
  const { up } = cellAt(laid.page, at);
  if (up < 0) {
    return [];
  }
  const home = homeAt(laid, up);
  const kid = home.kids.find(({ cell }) => cell.at === at);
  const all = kid && roomFor(home, kid, way);
  const hasEnd = kid && !(way === home.along ? home.isEndless : home.canGrow);
  // Two halves have room beside each other, and so do three thirds.
  const { inner, gap } = homeAt(laid, up, way);
  const part = (count: number): number => Math.floor((inner.wide - gap * (count - 1)) / count);
  return [
    ...(all === undefined ? [] : [{ at: all, key: ALL }]),
    ...likeOf(laid, at, way),
    { at: FINGER, key: "finger" },
    ...(hasEnd && way === 0
      ? [
          { at: part(2), key: "half", says: "· half" },
          { at: part(3), key: "third", says: "· a third" },
        ]
      : []),
  ];
}
/** As large as another box there, the nearest one first. */
function likeOf(laid: Laid, at: number, way: Way): readonly Large[] {
  const { page, part } = laid;
  const [own, { up }] = [rectOf(part, at), cellAt(page, at)];
  return (
    besideOf(laid, at)
      // What takes the rest beside it gets smaller as this one gets larger.
      .filter(({ box, up: home }) => !(box.rest && home === up && cellAt(page, up).along === way))
      .map((cell) => ({ cell, rect: rectOf(part, cell.at) }))
      .sort((one, two) => distance(one.rect, own) - distance(two.rect, own))
      .map(({ cell, rect }) => {
        const of = pathOf(page, cell.at);
        // One calls it whatever it says, or else by its name.
        const { name, words = "" } = cell.box;
        const says = `as ${briefly(words) || briefly(name)}`;
        return { at: Math.round(size(rect, way)), key: `as ${of}`, says, of };
      })
  );
}
/** The boxes that one sees beside this one. A row that nobody drew isn't one of them, but whatever is in it is. */
function besideOf({ page, part }: Laid, at: number): readonly Cell[] {
  const homeOf = ({ up }: Cell): number => {
    const home = cellAt(page, up);
    return home.isBare && home.up >= 0 ? homeOf(home) : up;
  };
  const home = homeOf(cellAt(page, at));
  return page.cells.filter(
    (cell) =>
      ![at, 0].includes(cell.at) &&
      part.isThere[cell.at] === true &&
      // Nobody sees how large the box around some words is.
      !(cell.isBare || isLifted(cell) || isOnlyWords(cell)) &&
      homeOf(cell) === home,
  );
}

// --- what comes of a pull

export interface Sized {
  readonly reading: Reading;
  /** What it's as large as now, across and down. */
  readonly as: readonly (Large | undefined)[];
}
/** Whether both are as large afterwards. The other one can have changed along with this one. */
export function isAsLarge({ after, rect }: Reading, as: Large | undefined, way: Way): boolean {
  const at = as?.of === undefined ? -1 : numberOf(after.page, as.of);
  return at < 0 || Math.abs(size(rectOf(after.part, at), way) - size(rect, way)) < 1;
}
/** How large it is, as a line beside it with its number. The one that it's as large as has the same line. */
export function guidesBeside(sized: Sized, ways: readonly Way[], out: number): readonly Guide[] {
  const { reading, as } = sized;
  const { page, part } = reading.after;
  return ways.flatMap((way) => {
    const of = as[way]?.of;
    return [
      sizeGuide(way, reading.rect, out, saysOf(sized, way)),
      ...(of === undefined ? [] : [sizeGuide(way, rectOf(part, numberOf(page, of)), out)]),
    ];
  });
}
/** Its number, and why it's that one. Without a number, it takes what there is. */
function saysOf({ reading: { after, box, rect }, as }: Sized, way: Way): string {
  const now = entryAt(after.tree, box)?.box;
  if (now?.[SIZES[way]] === undefined) {
    return now?.rest ? "rest" : "fills";
  }
  return [Math.round(size(rect, way)), as[way]?.says ?? []].flat().join(" ");
}
