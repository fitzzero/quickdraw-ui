// Of which layers a picture of a scene is made, from the back to the front: the floor and what lies on it, where something was, what
// shines in the floor, and then all that stands there.
import type { Id } from "#engine/list";
import { type Air, drawPlot } from "#scene/glass";
import { Kept, type Layer } from "#scene/kept";
import type { Land } from "#scene/plots";
import type { Seen } from "#scene/seen";
import { type Flag, Standing } from "#scene/tower";
import type { Town } from "#scene/town";

/** So many thin lines are on the whole floor, about. */
const LINES = 12;
/** A round number for each of them, such as 1, 2, 5 or 10. */
function stepIn({ plots }: Land): number {
  const each = plots.reduce((sum, { plot }) => sum + plot.size, 0) / LINES;
  const ten = 10 ** Math.floor(Math.log10(each || 1));
  return ([1, 2, 5].find((one) => one * ten >= each * 0.999) ?? 10) * ten;
}
/** The floor stays the same one for all pictures of a scene. */
export const newFloor = (): Kept => new Kept();
export interface Made {
  readonly town: Town;
  readonly air: Air;
  readonly floor: Kept;
  /** What an app draws on the floor by itself. */
  readonly own: Layer | undefined;
  readonly flagOf: (id: Id) => Flag | undefined;
}
export function layersOf({ town, air, floor, own, flagOf }: Made, seen: Seen): readonly Layer[] {
  const { much, order, flat } = seen;
  const towers = [...town.towers.values()];
  return [
    floorIn(floor, town, air, much),
    ...flat.map((one) => one.body(air, much)),
    ...towers.filter(({ isOutline }) => isOutline).map((one) => one.outline(air, much)),
    ...towers.filter(({ isThere }) => isThere).map((one) => one.shade(air, much)),
    ...(own ? [own] : []),
    ...order.flatMap(({ one }) =>
      one instanceof Standing
        ? [one.body(air, much), one.top(air, much, flagOf(one.id))]
        : [one.body(air, much)],
    ),
  ];
}
function floorIn(kept: Kept, { land, full }: Town, air: Air, much: number): Layer {
  const step = stepIn(land);
  return {
    ...{ kept, of: [land, air, much] },
    draw: (pen) => {
      for (const laid of land.plots) {
        const { id, size } = laid.plot;
        drawPlot(pen, laid, { lines: size / step, isFull: full.has(id) }, air, much);
      }
    },
  };
}
