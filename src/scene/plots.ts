// How the floor is shared. Every plot is as large as its part of all of them, and a thing on it takes as much of the floor as the
// same thing would on any other plot.
import type { Id } from "#engine/list";
import type { Spot } from "#engine/shape";
import { type SceneOptions, isTower, type Plot, type Tower } from "#scene/given";
import { COVERS } from "#scene/ground";
import type { Feet } from "#scene/order";

/** In pixels of space, around the middle of all of it. So high is the highest tower. */
export const [WIDE, DEEP, TALL] = [790, 480, 300];
/** Between two plots, and between the edge of one and what stands on it: a part of how wide it is, up to so many. */
const [GAP, EDGE, THIN] = [14, 5, 0.03];
/** What is almost nothing is still so high. All others are exactly as high as their number says. */
const LEAST = 9;
/** So many plots stand beside each other. When there are many more, they stand in rows. */
const ROW = 6;

/** A plot with its place. */
export interface Laid extends Feet {
  readonly plot: Plot;
}
/** The same with everything that has to stand on it. */
export interface Home {
  readonly plot: Plot;
  readonly towers: readonly Tower[];
  /** Something stands on it: a tower, a line or a pane. */
  readonly isUsed: boolean;
  /** So much of it is taken. */
  readonly taken: number;
  /** That's more than has room on it. */
  readonly isFull: boolean;
}
export interface Land {
  readonly plots: readonly Laid[];
  /** So large a piece of the floor is for one. */
  readonly each: number;
}
const sumOf = (plots: readonly Plot[]): number =>
  plots.reduce((sum, { size }) => sum + Math.max(0, size), 0);

const takenBy = (towers: readonly Tower[]): number =>
  towers.reduce((sum, { floor }) => sum + floor, 0);

/**
 * All plots, each with what stands on it. Whatever says nothing about that, or something that isn't there, stands on the largest
 * one. Without any plots, everything stands on one that has room for it, and some to spare.
 */
export function homesOf({
  plots = [],
  things,
}: Pick<SceneOptions, "plots" | "things">): readonly Home[] {
  const towers = things.filter(isTower);
  const all =
    plots.length > 0
      ? plots
      : [{ id: NOWHERE, name: "", size: Math.max(1e-6, takenBy(towers) * 2) }];
  const largest = all.reduce((one, other) => (other.size >= one.size ? other : one));
  const homes = new Map(all.map(({ id }) => [id, [] as Tower[]]));
  const used = new Set(things.map(({ on }) => on));
  for (const tower of towers) {
    (homes.get(tower.on ?? largest.id) ?? homes.get(largest.id))?.push(tower);
  }
  return all.map((plot): Home => {
    const own = homes.get(plot.id) ?? [];
    const [taken, isUsed] = [takenBy(own), own.length > 0 || used.has(plot.id)];
    // Whoever adds up tenths gets a bit more than there are.
    return { plot, towers: own, isUsed, taken, isFull: taken > plot.size * (1 + 1e-9) };
  });
}
const NOWHERE = "";
/**
 * For how much each plot gets a piece of the floor. That's its size. But where something stands, one has to see it, also when
 * nothing has room there.
 */
export function sharesOf(homes: readonly Home[]): readonly Plot[] {
  const all = homes.reduce((sum, { plot }) => sum + plot.size, 0);
  const least = all > 0 ? all * SMALL : 1;
  return homes.map(({ plot, isUsed }) =>
    plot.size === 0 && isUsed ? { ...plot, size: least } : plot,
  );
}
/** Such a part of all others is the piece for a plot without a size. */
const SMALL = 0.05;

/**
 * The small plots stand in front, and the large ones behind them, so nobody hides anybody. When somebody looks from the right side,
 * that's where the small ones are. One without a size has no piece of the floor. It isn't there, or its name would stand at another one.
 */
export function landOf(plots: readonly Plot[], isFromRight = false): Land {
  const order = plots.filter(({ size }) => size > 0).sort((one, other) => one.size - other.size);
  const count = Math.ceil(order.length / ROW) > 1 ? Math.round(Math.sqrt(order.length / 2)) : 1;
  const rows = Array.from({ length: count }, (_, k) =>
    order.slice(
      Math.round((k * order.length) / count),
      Math.round(((k + 1) * order.length) / count),
    ),
  );
  const wideFor = (row: readonly Plot[]): number => WIDE - GAP * (row.length - 1);
  const parts = rows.reduce((sum, row) => sum + sumOf(row) / wideFor(row), 0);
  // The same size is the same piece of floor everywhere, though each row has gaps of its own.
  const each = parts > 0 ? (DEEP - GAP * (count - 1)) / parts : 0;
  const laid: Laid[] = [];
  let near = -DEEP / 2;
  for (const row of rows) {
    const deep = (each * sumOf(row)) / wideFor(row);
    let from = -WIDE / 2;
    for (const plot of row) {
      const to = from + (plot.size * each) / deep;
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
  const [x, z] = [right - left, far - near].map((long) => Math.min(EDGE, long * THIN)) as [
    number,
    number,
  ];
  return { left: left + x, right: right - x, near: near + z, far: far - z };
};
/** So much of the floor each one of the numbers covers, on every plot. */
export const coversIn = ({ each }: Land): number => each * COVERS;
export const tallOf = ({ most, grows = "even" }: SceneOptions, high: number): number => {
  const part = Math.max(0, Math.min(1, high / (most || 1)));
  return Math.max(LEAST, TALL * (grows === "root" ? Math.sqrt(part) : part));
};
/** How high something is that stands so tall there, from 0 to 1. */
export const highIn = (tall: number): number => Math.max(0, Math.min(1, tall / TALL));
const FLOOR: Feet = { left: -WIDE / 2, right: WIDE / 2, near: -DEEP / 2, far: DEEP / 2 };
/** Where a point is in space that counts from 0 to 1 over a plot, or over the whole floor. */
export function spotOn({ plots }: Land, [x, y, z]: Spot, id?: Id): Spot {
  const { left, right, near, far } = plots.find(({ plot }) => plot.id === id) ?? FLOOR;
  return [left + (right - left) * x, TALL * y, near + (far - near) * z];
}
