// What a scene on a page is made of, and whether another one shows the same. An app makes its scene anew for every picture, and most
// of them are only the same once more.
import type { Id } from "#engine/list";
import type { Given } from "#scene/given";

export interface Own {
  readonly given: Given;
  /** The one on the page, once there is one. */
  live?: { readonly turn: () => void; readonly press: (id: Id) => void };
}
/** What a row of a list is about. */
export interface Item {
  readonly id: Id;
  readonly name: string;
}
/** So many of them are kept. Whoever has more names than that only makes some rows once more than needed. */
const MANY = 4000;
const ITEMS = new Map<string, Item>();
/**
 * An app makes its scene anew for every picture, and a row of a list only stays as it is when its item is the same object. So
 * whatever says the same is the same object here.
 */
export function itemsOf(all: readonly Item[]): readonly Item[] {
  if (ITEMS.size > MANY) {
    ITEMS.clear();
  }
  return all.map(({ id, name }) => {
    const key = JSON.stringify([id, name]);
    const item = ITEMS.get(key) ?? { id, name };
    ITEMS.set(key, item);
    return item;
  });
}
/** All that were made here. Other sketches are made of something else. */
const OWN = new WeakSet<object>();
export function ownFor(given: Given): Own {
  const own: Own = { given };
  OWN.add(own);
  return own;
}
export const isOwn = (of: object): of is Own => OWN.has(of);

/** Whether two of these say the same. They are plain data: numbers, words, and lists and objects of those. */
function isAlike(one: unknown, other: unknown): boolean {
  if (one === other) {
    return true;
  }
  if (typeof one !== "object" || typeof other !== "object" || !one || !other) {
    return false;
  }
  const [names, others] = [Object.keys(one), Object.keys(other)];
  return (
    names.length === others.length &&
    names.every((name) => isAlike(one[name as keyof typeof one], other[name as keyof typeof other]))
  );
}
/** Whether there is something else in the scene now. */
export const hasOtherThings = (one: Given, other: Given): boolean =>
  one.most !== other.most ||
  one.grows !== other.grows ||
  !isAlike(one.things, other.things) ||
  !isAlike(one.plots, other.plots);
/** Whether one sees something else, though everything stands where it did. */
export const looksOther = (one: Given, other: Given): boolean =>
  one.chosen !== other.chosen ||
  one.named !== other.named ||
  one.within !== other.within ||
  one.canTurn !== other.canTurn ||
  one.draw !== other.draw ||
  !isAlike(one.stand, other.stand);
