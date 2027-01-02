// Random screens with rows that go on in the next line: mixed tags, open choices, `wide + rest`,
// uniform card grids, and lists of cards across narrow and wide windows.
import { change as withChanges } from "#bones/change";
import { resolve } from "#bones/resolve";
import { type Box, entries, type Facts, isOpenChoice, type Tree } from "#bones/tree";

const WRAP_WINDOWS = [
  [390, 844],
  [920, 620],
  [240, 560],
  [640, 600],
] as const;

export const wrapWindowOf = (seed: number): readonly [number, number] =>
  WRAP_WINDOWS[seed % WRAP_WINDOWS.length] ?? [390, 844];

/** Turns rows and open row choices in a random tree into wrapping rows, or builds a card-grid screen. */
export function buildRandomWraps(
  seed: number,
  hasLists: boolean,
  makeTree: (seed: number, hasLists: boolean) => Tree,
  next: () => number,
): Tree {
  if (seed % 3 === 0) {
    return randomCardTree(seed, next, hasLists);
  }
  return wrapping(makeTree(seed, hasLists), next);
}

export function wrapping(tree: Tree, next: () => number): Tree {
  let now = tree;
  for (const { box, path } of entries(now)) {
    const canWrap = Boolean(box.row && !box.table && (box.inside || isOpenChoice(box)));
    if (canWrap && next() < 0.8) {
      const { tree: after, wrong } = withChanges(now, [
        { do: "set", box: path, facts: { wraps: true } },
      ]);
      now = wrong.length === 0 ? after : now;
    }
  }
  for (const { box, path } of entries(now)) {
    if (!box.row || !box.wraps || !box.inside) {
      continue;
    }
    now = addWrappedRests(now, path, box, next);
  }
  return now;
}
function addWrappedRests(tree: Tree, parentPath: string, parent: Box, next: () => number): Tree {
  let now = tree;
  for (const kid of parent.inside ?? []) {
    if (kid.over !== undefined || next() >= 0.45) {
      continue;
    }
    const wide = kid.wide ?? (next() < 0.65 ? 110 + Math.floor(next() * 190) : undefined);
    const facts: Facts = { rest: true, ...(wide !== undefined && { wide }) };
    const { tree: after, wrong } = withChanges(now, [
      { do: "set", box: `${parentPath}.${kid.name}`, facts, not: ["at"] },
    ]);
    now = wrong.length === 0 ? after : now;
  }
  return now;
}

const CARD_WORDS = [
  "Go",
  "Harbour",
  "Fresh bread and salted butter",
  "Low tide is at 13:20, so the little ones can look for crabs right after lunch.",
  "雨がやんだら、屋根の上の「猫」が戻る。",
] as const;

function randomCardTree(seed: number, next: () => number, hasLists: boolean): Tree {
  const one = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const cardWide = 140 + Math.floor(next() * 180);
  const scrolls = next() < 0.5 ? ({ scrolls: seed % 2 === 0 || "from the end" } as const) : {};
  const tags: Box = {
    name: "Tags",
    row: true,
    wraps: true,
    inside: [
      { name: "All", kind: "button", words: "All", on: true },
      ...(hasLists
        ? [{ name: "Tag", kind: "button", many: true } as const]
        : [{ name: "Extra", kind: "button", words: one(CARD_WORDS) } as const]),
      {
        name: "Pick",
        kind: "choice",
        row: true,
        wraps: true,
        ...(next() < 0.5 && { several: true }),
      },
    ],
  };
  const cards =
    hasLists && next() < 0.55 ? listCards(cardWide, next, one) : fixedCards(cardWide, next, one);
  const intrinsic =
    seed % 6 === 0
      ? [intrinsicWrapsInRow(one), intrinsicWrapsAtLeft(one)]
      : seed % 9 === 0
        ? [buttonCardGrid(cardWide, one)]
        : [];
  const deck: Box = {
    name: "Cards",
    row: true,
    wraps: true,
    rest: true,
    ...scrolls,
    inside: cards,
  };
  const page: Box = { name: "Page", kind: "screen", inside: [tags, ...intrinsic, deck] };
  return resolve({ boxes: [page], arrows: [] }).tree;
}
function intrinsicWrapsInRow(one: <T>(list: readonly T[]) => T): Box {
  return {
    name: "Outer",
    row: true,
    inside: [
      {
        name: "InnerDeck",
        row: true,
        wraps: true,
        inside: [
          {
            name: "InnerA",
            wide: 150,
            rest: true,
            inside: [{ name: "TextA", kind: "text", words: one(CARD_WORDS) }],
          },
          {
            name: "InnerB",
            wide: 150,
            rest: true,
            inside: [{ name: "TextB", kind: "text", words: one(CARD_WORDS) }],
          },
        ],
      },
      { name: "Side", kind: "button", words: "Save" },
    ],
  };
}
function intrinsicWrapsAtLeft(one: <T>(list: readonly T[]) => T): Box {
  return {
    name: "LeftDeck",
    row: true,
    wraps: true,
    at: "left",
    inside: [
      {
        name: "LeftA",
        wide: 150,
        rest: true,
        inside: [{ name: "LeftTextA", kind: "text", words: one(CARD_WORDS) }],
      },
      {
        name: "LeftB",
        wide: 150,
        rest: true,
        inside: [{ name: "LeftTextB", kind: "text", words: one(CARD_WORDS) }],
      },
    ],
  };
}
function buttonCardGrid(wide: number, one: <T>(list: readonly T[]) => T): Box {
  return {
    name: "Actions",
    row: true,
    wraps: true,
    inside: [
      { name: "Act1", kind: "button", words: one(CARD_WORDS), wide, rest: true },
      { name: "Act2", kind: "button", words: one(CARD_WORDS), wide, rest: true },
      { name: "Act3", kind: "button", words: one(CARD_WORDS), wide, rest: true },
    ],
  };
}
function listCards(
  wide: number,
  next: () => number,
  one: <T>(list: readonly T[]) => T,
): readonly Box[] {
  const isRest = next() < 0.75;
  const high = next() < 0.45 ? 96 + Math.floor(next() * 80) : undefined;
  return [
    {
      name: "Card",
      wide,
      ...(isRest && { rest: true }),
      ...(high !== undefined && { high }),
      many: true,
      inside: [
        { name: "Heading", kind: "title", words: one(CARD_WORDS) },
        { name: "Body", kind: "text", words: one(CARD_WORDS) },
      ],
    },
  ];
}
function fixedCards(
  wide: number,
  next: () => number,
  one: <T>(list: readonly T[]) => T,
): readonly Box[] {
  const count = 1 + Math.floor(next() * 6);
  return Array.from(
    { length: count },
    (_, k): Box => ({
      name: `Card${k}`,
      wide,
      rest: true,
      ...(k === count - 1 && next() < 0.3 && { onlyIn: "one" }),
      inside: [
        { name: `Title${k}`, kind: "title", words: one(CARD_WORDS) },
        { name: `Note${k}`, kind: "text", words: one(CARD_WORDS) },
      ],
    }),
  );
}
