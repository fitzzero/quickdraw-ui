// Code fills a drawing: for each box it gives what the drawing leaves open. The types of it are
// in needs.ts.
//
// This is a door of its own, for a page whose drawing comes as data. So it only imports types: whatever else it asked for, each page
// of an app would load.
import type { Drawing } from "#draw/check";
import type { Fill, Item } from "#draw/needs";
import type { Sketch } from "#engine/sketch";

export type { Drawing } from "#draw/check";
export type {
  Button,
  Choice,
  ChoiceSeveral,
  Each,
  Field,
  Files,
  Fill,
  Item,
  Link,
  Option,
  Picture,
  Press,
  Slider,
  Toggle,
} from "#draw/needs";

/** A screen of a drawing with what code gives to it. */
export interface Filled {
  readonly drawing: Drawing;
  readonly screen: string;
  /** By the keys that `needs` tells. */
  readonly values: unknown;
  /** What code draws behind all of its boxes. */
  readonly behind?: Sketch | undefined;
}

// Both hand on what they get, as it is. An app fills its page anew for every picture, and the
// engine can only leave alone what is still the same object.

/** Gives a screen of a drawing what its boxes need. With `behind`, code also draws something behind all of them. */
export const fill = <D, const N extends keyof D & string>(
  drawing: Drawing<D>,
  screen: N,
  values: Fill<Drawing<D>, N>,
  { behind }: Pick<Filled, "behind"> = {},
): Filled => (behind ? { drawing, screen, values, behind } : { drawing, screen, values });

/** A row for each item. What the rows share with their page is a value of its own. */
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
