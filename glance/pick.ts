// Which questions and changes a round asks: always the same ones for the same seed.
import { type Ask, ASKS, type Question } from "./ask";
import { type Change, type ChangeKind, CHANGES } from "./change";

/** Numbers that look random and are the same for the same seed, on every machine. */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function shuffle<T>(list: readonly T[], next01: () => number): T[] {
  return list
    .map((one) => ({ one, at: next01() }))
    .sort((a, b) => a.at - b.at)
    .map(({ one }) => one);
}

/** The kinds that judge a choice between the two wordings and that a drawing has few of. */
const RARE: readonly Ask[] = [
  "over",
  "again",
  "grows",
  "many",
  "state",
  "scrolls",
  "words",
  "next",
];

type Piles = Map<Ask, Question[]>;

const pilesOf = (all: readonly Question[], next01: () => number): Piles =>
  new Map(
    ASKS.map((ask) => [
      ask,
      shuffle(
        all.filter((one) => one.ask === ask),
        next01,
      ),
    ]),
  );

/**
 * Questions about one drawing for the round that chooses the words: first up to three of
 * each rare kind, then an even mix of the others.
 */
export function pickForWords(all: readonly Question[], total: number, seed: number): Question[] {
  const next01 = random(seed);
  const piles = pilesOf(all, next01);
  const picked = RARE.flatMap((ask) => piles.get(ask)?.splice(0, 3) ?? []).slice(0, total);
  const others = [...piles]
    .filter(([ask]) => !RARE.includes(ask))
    .map(([, pile]) => pile)
    .sort((a, b) => a.length - b.length);
  while (picked.length < total && others.some((pile) => pile.length > 0)) {
    for (const pile of others) {
      const one = pile.pop();
      if (one && picked.length < total) {
        picked.push(one);
      }
    }
  }
  return shuffle(picked, next01);
}

/**
 * Questions for a round that judges every kind, so that over all drawings every kind comes
 * up about as often. A kind that only a few of the later drawings have goes first.
 */
export function pickEven(
  drawings: ReadonlyMap<string, readonly Question[]>,
  total: (drawing: string) => number,
  seed: number,
): Map<string, Question[]> {
  const next01 = random(seed);
  const left = [...drawings].map(([name, all]) => ({ name, piles: pilesOf(all, next01) }));
  const kinds = ASKS.filter((ask) => left.some(({ piles }) => piles.get(ask)?.length));
  const goal = [...drawings.keys()].reduce((sum, name) => sum + total(name), 0) / kinds.length;
  const used = new Map<Ask, number>(kinds.map((ask) => [ask, 0]));
  return new Map(
    left.map(({ name, piles }, index) => {
      const picked: Question[] = [];
      /** How many this drawing should take, when the later ones take as many. */
      const share = (ask: Ask): number => {
        const chances = left.slice(index).filter((one) => one.piles.get(ask)?.length).length;
        return (goal - (used.get(ask) ?? 0)) / chances;
      };
      while (picked.length < total(name)) {
        const [first] = kinds
          .filter((ask) => piles.get(ask)?.length)
          .sort((a, b) => share(b) - share(a));
        const one = first && piles.get(first)?.pop();
        if (!one) {
          break;
        }
        picked.push(one);
        used.set(one.ask, (used.get(one.ask) ?? 0) + 1);
      }
      return [name, shuffle(picked, next01)];
    }),
  );
}

/** Whether two changes can go into one call: neither changes a box that the other one names. */
export const fit = (a: Change, b: Change): boolean =>
  !a.touched.some((name) => b.names.includes(name)) &&
  !b.touched.some((name) => a.names.includes(name));

/**
 * Picks three changes of three kinds for every drawing, and all three can go together. Over
 * all drawings every kind comes up about as often.
 */
export function pickThree(
  drawings: ReadonlyMap<string, readonly Change[]>,
  seed: number,
): Map<string, Change[]> {
  const next01 = random(seed);
  const used = new Map<ChangeKind, number>();
  const times = (kind: ChangeKind): number => used.get(kind) ?? 0;
  return new Map(
    [...drawings].map(([name, all]) => {
      const kinds = shuffle(CHANGES, next01).sort((a, b) => times(a) - times(b));
      const picked: Change[] = [];
      for (const kind of kinds) {
        const found = shuffle(all, next01).find(
          (one) => one.kind === kind && picked.every((other) => fit(one, other)),
        );
        if (found && picked.length < 3) {
          picked.push(found);
          used.set(kind, times(kind) + 1);
        }
      }
      return [name, picked];
    }),
  );
}

/** Picks ten changes, the kinds a drawing has in turn. */
export function pickTen(all: readonly Change[], seed: number): Change[] {
  const next01 = random(seed);
  const piles = CHANGES.map((kind) =>
    shuffle(
      all.filter((one) => one.kind === kind),
      next01,
    ),
  ).filter((pile) => pile.length > 0);
  const picked: Change[] = [];
  while (picked.length < 10 && piles.some((pile) => pile.length > 0)) {
    for (const pile of piles) {
      const one = pile.pop();
      if (one && picked.length < 10) {
        picked.push(one);
      }
    }
  }
  return picked;
}
