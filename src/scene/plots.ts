// How the floor is shared. Every plot is as large as its part of all of them, and a thing on it takes as much of the floor as the
// same thing would on any other plot.
import type { Id } from "#engine/list";
import type { Spot } from "#engine/shape";
import { type Given, isTower, type Plot } from "#scene/given";
import type { Feet } from "#scene/order";

/** In pixels of space, around the middle of all of it. So high is the highest tower. */
export const [WIDE, DEEP, TALL] = [790, 480, 300];
/** Between two plots, and between the edge of one and what stands on it. */
const [GAP, EDGE] = [14, 5];
/** What is almost nothing still has some height. */
const LEAST = 9;
/** So many plots stand beside each other. When there are many more, they stand in rows. */
const ROW = 6;

/** A plot with its place. */
export interface Laid extends Feet {
  readonly plot: Plot;
}
export interface Land {
  readonly plots: readonly Laid[];
  /** So large a piece of the floor is for one. */
  readonly each: number;
}
const sumOf = (plots: readonly Plot[]): number =>
  plots.reduce((sum, { size }) => sum + Math.max(0, size), 0);

/** All that somebody has given. Without any plots, everything stands on one that has room for it, and some to spare. */
export function plotsOf({ plots = [], things }: Pick<Given, "plots" | "things">): readonly Plot[] {
  if (sumOf(plots) > 0) {
    return plots;
  }
  const taken = things.reduce((sum, thing) => sum + (isTower(thing) ? thing.floor : 0), 0);
  return [{ id: NOWHERE, name: "", size: Math.max(1e-6, taken * 2) }];
}
const NOWHERE = "";

/**
 * The small plots stand in front, and the large ones behind them, so nobody hides anybody. When somebody looks from the right side,
 * that's where the small ones are.
 */
export function landOf(plots: readonly Plot[], isFromRight = false): Land {
  const order = [...plots].sort((one, other) => one.size - other.size);
  const count = Math.ceil(order.length / ROW) > 1 ? Math.round(Math.sqrt(order.length / 2)) : 1;
  const rows = Array.from({ length: count }, (_, k) =>
    order.slice(
      Math.round((k * order.length) / count),
      Math.round(((k + 1) * order.length) / count),
    ),
  );
  const wideFor = (row: readonly Plot[]): number => WIDE - GAP * (row.length - 1);
  // The same size is the same piece of floor everywhere, though each row has gaps of its own.
  const each =
    (DEEP - GAP * (count - 1)) / rows.reduce((sum, row) => sum + sumOf(row) / wideFor(row), 0);
  const laid: Laid[] = [];
  let near = -DEEP / 2;
  for (const row of rows) {
    const deep = (each * sumOf(row)) / wideFor(row);
    let from = -WIDE / 2;
    for (const plot of row) {
      const to = from + (Math.max(0, plot.size) * each) / deep;
      const [left, right] = isFromRight ? [-to, -from] : [from, to];
      laid.push({ plot, left, right, near, far: near + deep });
      from = to + GAP;
    }
    near += deep + GAP;
  }
  return { plots: laid, each };
}
/** Where things can stand on a plot. */
export const insideOf = ({ left, right, near, far }: Feet): Feet => {
  const by = Math.min(EDGE, (right - left) / 6, (far - near) / 6);
  return { left: left + by, right: right - by, near: near + by, far: far - by };
};
export const tallOf = ({ most, grows = "root" }: Given, high: number): number => {
  const part = Math.max(0, Math.min(1, high / (most || 1)));
  return LEAST + (TALL - LEAST) * (grows === "root" ? Math.sqrt(part) : part);
};
const FLOOR: Feet = { left: -WIDE / 2, right: WIDE / 2, near: -DEEP / 2, far: DEEP / 2 };
/** Where a point is in space that counts from 0 to 1 over a plot, or over the whole floor. */
export function spotOn({ plots }: Land, [x, y, z]: Spot, id?: Id): Spot {
  const { left, right, near, far } = plots.find(({ plot }) => plot.id === id) ?? FLOOR;
  return [left + (right - left) * x, TALL * y, near + (far - near) * z];
}
