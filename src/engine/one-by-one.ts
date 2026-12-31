// An order in which each thing comes after all those that it waits for.

/** Two things, by their numbers. The second one waits for the first. */
export interface Before {
  readonly first: number;
  readonly then: number;
  /** It's no more than a wish. So it doesn't count where the first one waits for the second, over however many others. */
  readonly isWish?: boolean;
}
/**
 * All numbers below `count` in such an order. Where some of them wait for each other in a circle, the smallest of those left
 * doesn't wait any longer. The same pairs always give the same order. And each pair is looked at once, so thousands of them
 * take no time.
 */
export function oneByOne(count: number, all: readonly Before[]): readonly number[] {
  const [needs, wishes] = [new Uint32Array(count), new Uint32Array(count)];
  const next: Before[][] = [];
  const add = ({ then, isWish }: Before, by: 1 | -1): void => {
    const own = isWish ? wishes : needs;
    own[then] = (own[then] ?? 0) + by;
  };
  for (const one of all) {
    (next[one.first] ??= []).push(one);
    add(one, 1);
  }
  const turns: number[] = [];
  const isDone = new Set<number>();
  /** Those that wait for nobody, and those that only have wishes left. */
  const [ready, patient]: [number[], number[]] = [[], []];
  const look = (one: number): void => {
    if (needs[one] === 0) {
      (wishes[one] === 0 ? ready : patient).push(one);
    }
  };
  for (let one = 0; one < count; one++) {
    look(one);
  }
  let [k, m, smallest] = [0, 0, 0];
  while (turns.length < count) {
    const one = k < ready.length ? ready[k++] : m < patient.length ? patient[m++] : smallest++;
    if (one !== undefined && !isDone.has(one)) {
      isDone.add(one);
      turns.push(one);
      for (const pair of next[one] ?? []) {
        add(pair, -1);
        look(pair.then);
      }
    }
  }
  return turns;
}
