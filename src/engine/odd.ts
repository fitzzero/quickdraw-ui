// What is odd about a chart or a scene, for whoever watches a page: numbers that are none, and boxes that cover it. All else of it is still
// there. But somebody sees something else than an app means, and nothing would say why.
import type { ChartOptions } from "#chart/given";
import { isInTheWay } from "#engine/colors";
import { isObject, type Part, rectOf } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Rect } from "#engine/shape";
import { calledIn, type OwnSketch } from "#engine/sketch";
import type { SceneOptions } from "#scene/given";

/** What is odd, and what about it. However often its number changes, somebody only hears once of each. */
export type Odd = readonly [about: string, what: string];

/** What code has handed over, when it's one of these two. Whatever an app draws by itself is made of what it likes. */
function askedIn({ of }: OwnSketch): Partial<ChartOptions & SceneOptions> | undefined {
  const { asked } = of as { readonly asked?: unknown };
  return isObject(asked) ? asked : undefined;
}
/** What it shows comes from this. A chart or a scene also knows who draws it right now, and nobody sees that. */
export const madeOf = (sketch: OwnSketch): unknown => askedIn(sketch) ?? sketch.of;
export function oddIn(sketch: OwnSketch): readonly Odd[] {
  const { lanes, things, plots = [], stand, from, step, most } = askedIn(sketch) ?? {};
  if (lanes) {
    return [...noNumbers("this chart", { most, from, step }), ...lanes.flatMap(oddInLane)];
  }
  return [
    ...(things ? noNumbers("this scene", { most }) : []),
    ...(stand ? noNumbers("the `stand` of this scene", { ...stand }, SEEN) : []),
    ...plots.flatMap(({ name, size }) => noNumbers(`the plot "${name}"`, { size })),
    // Whatever is no line and no pane is a tower, also without its numbers.
    ...(things ?? []).flatMap((thing) =>
      "through" in thing || "upper" in thing
        ? []
        : noNumbers(`"${thing.name}"`, { floor: thing.floor, high: thing.high }),
    ),
  ];
}
const ZERO = "It counts as 0";
const SEEN = "So one looks from the usual place";
const noNumbers = (
  whose: string,
  all: Readonly<Record<string, unknown>>,
  then = ZERO,
): readonly Odd[] =>
  Object.entries(all).flatMap(([name, one]): readonly Odd[] =>
    Number.isFinite(one)
      ? []
      : [[`${whose} ${name}`, `the \`${name}\` of ${whose} is ${String(one)}. ${then}`]],
  );
/** Values that somebody has looked through already. A lane that has new ones has a new array. */
const RIGHT = new WeakSet<object>();
function oddInLane({ name, of }: ChartOptions["lanes"][number]): readonly Odd[] {
  if (RIGHT.has(of)) {
    return [];
  }
  const [below, none] = [
    of.find((one) => one !== null && one < 0),
    of.findIndex((one) => one !== null && !Number.isFinite(one)),
  ];
  const lane = `the lane "${name}"`;
  const odd: readonly (Odd | undefined)[] = [
    below === undefined
      ? undefined
      : [`${lane} below`, `${lane} has a value of ${below}. ${FROM_NONE}`],
    none < 0 ? undefined : [`${lane} none`, `${lane} has a value of ${String(of[none])}. ${GAP}`],
  ];
  const found = odd.filter((one) => one !== undefined);
  if (found.length === 0) {
    RIGHT.add(of);
  }
  return found;
}
const FROM_NONE = "A chart is for amounts from 0 up, so its line is at 0 there";
const GAP = "That's a gap in its line, as with `null`";

/** From such a part of its room on, a box covers what lies behind the page. A panel beside it, or a name, may lie over a bit of it. */
const MOST = 0.5;
/**
 * The boxes that lie over a chart or a scene behind the page, and have a fill or an edge. Below such a box nobody sees it, and no hand
 * gets to it.
 */
export function coveredBy(page: Part, behind: OwnSketch | undefined): readonly Cell[] {
  const { lanes, things, within } = (behind && askedIn(behind)) ?? {};
  if (!lanes && !things) {
    return [];
  }
  const { cells } = page.list;
  const home = cells.find((cell) => calledIn(cell) === within) ?? cells[0];
  const room = rectOf(page, home?.at ?? 0);
  return cells.filter(
    (cell) =>
      cell.at > 0 &&
      cell.box.over === undefined &&
      page.isThere[cell.at] &&
      isInTheWay(page, cell) &&
      sharedBy(rectOf(page, cell.at), room) > MOST,
  );
}
/** Such a part of the second one lies below the first one. */
function sharedBy(one: Rect, room: Rect): number {
  const [wide, high] = [
    Math.min(one.x + one.wide, room.x + room.wide) - Math.max(one.x, room.x),
    Math.min(one.y + one.high, room.y + room.high) - Math.max(one.y, room.y),
  ];
  return (Math.max(0, wide) * Math.max(0, high)) / (room.wide * room.high || 1);
}
