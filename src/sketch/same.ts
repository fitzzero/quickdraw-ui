// An app makes its chart or its scene anew for every picture, and a row of a list only stays as it is when its item is the same
// object. So whatever says the same is the same object here, however often somebody makes it.

/** So many of them are kept. Whoever has more than that only makes some rows once more than needed. */
const MANY = 4000;
const KNOWN = new Map<string, unknown>();
/** It has to be plain data: numbers, words, and lists and objects of those. */
export function same<T extends object>(own: T): T {
  if (KNOWN.size > MANY) {
    KNOWN.clear();
  }
  const key = JSON.stringify(own);
  const known = (KNOWN.get(key) ?? own) as T;
  KNOWN.set(key, known);
  return known;
}
/** What a row of names is about. */
export interface Item {
  readonly id: string | number;
  readonly name: string;
}
export const itemsOf = (all: readonly Item[]): readonly Item[] =>
  all.map(({ id, name }) => same({ id, name }));
