// Code fills a drawing: for each box it gives what the drawing leaves open. The types of it are
// in needs.ts.
import { type Needed, needs } from "#bones/needs";
import { wrongWords } from "#bones/resolve";
import type { Drawing } from "#draw/check";
import type { Fill, Item, Rows } from "#draw/needs";

/** A screen of a drawing with what code gives to it. */
export interface Filled {
  readonly drawing: Drawing;
  readonly screen: string;
  /** By the keys that `needs` tells. */
  readonly values: unknown;
}

/** Gives a screen of a drawing what its boxes need. */
export const fill = <D, const N extends keyof D & string>(
  drawing: Drawing<D>,
  screen: N,
  values: Fill<Drawing<D>, N>,
): Filled => ({ drawing, screen, values: checked(needs(drawing, screen), values) });

/**
 * A row for each item. What the rows share with their page is a value of its own: so the engine
 * can copy each row whose item is still the same.
 */
export const each = <T extends Item, const V, S = undefined>(
  items: readonly T[] | undefined,
  row: (item: T, shared: S) => V,
  ...shared: undefined extends S ? [shared?: S] : [shared: S]
): {
  // The compiler learns T and S from what stands in the brackets, never from what is expected:
  // in a row of a row it would take S for something else and ask for a third value.
  readonly items: readonly NoInfer<T>[] | undefined;
  readonly row: (item: NoInfer<T>, shared: NoInfer<S>) => V;
  readonly shared: NoInfer<S>;
} => ({ items, row, shared: shared[0] as S });

interface Values {
  readonly says?: unknown;
  readonly [key: string]: unknown;
}
const isObject = (value: unknown): value is Values =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The same values. Throws when something that can be used has empty words, which no type can see. */
function checked({ box, entry, inside }: Needed, value: unknown): unknown {
  if (!isObject(value)) {
    return value;
  }
  const why = wrongWords(box, value.says);
  if (why !== undefined) {
    throw new Error(`${entry.path}: ${why}`);
  }
  const given = inside.filter(({ key }) => key in value);
  return {
    ...value,
    ...Object.fromEntries(given.map((one) => [one.key, checkedIn(one, value[one.key])])),
  };
}
/** Rows are checked when the engine makes them. */
function checkedIn(needed: Needed, value: unknown): unknown {
  if (needed.group !== "rows" || !isObject(value)) {
    return checked(needed, value);
  }
  const { row } = value as unknown as Rows<unknown>;
  return {
    ...value,
    row: (item: never, shared: never) => checked(needed, row(item, shared)),
  };
}
