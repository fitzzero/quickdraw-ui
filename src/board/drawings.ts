// For tests only: drawings with any boxes at all, whether that makes sense or not.
import type { Change } from "#bones/act";
import { nameIn } from "#bones/address";
import { change } from "#bones/change";
import { resolve } from "#bones/resolve";
import { TAKES } from "#bones/takes";
import type { WrongLine } from "#bones/text";
import {
  type Box,
  entries,
  type Facts,
  KINDS,
  packedStates,
  PLACES,
  SIDES,
  type Tree,
} from "#bones/tree";
import type { Dice } from "#board/robot";

/** One page shows a part as usual, and two others always as somebody sees it who is signed out. */
export const SIGNED = `Home: screen, 1280 x 800, row
  Side: same as Side
  Main: rest
Welcome: screen, 1280 x 800, row
  Side: same as Side, as signed out
  Main: rest
Late: screen, 1280 x 800, row
  Side: same as Side, as signed out
  Main: rest
Side: 280 wide
  List: rest
    Bed: link, many, only in filled
    Hint: text "No beds yet.", only in empty
  Me: button, 40 high, only in signed in
  Sign in: button, 64 high, only in signed out
  Card: same as Card
Card: 200 x 90
  Name: text, only in signed in
  Who: text "Nobody", 30 high, only in signed out
Side.Me -> Home: goes there
Side.Sign in -> Home: opens
`;

const TOPS = ["Page", "Home", "Part"];
const NAMES = [...TOPS, "Box", "Head", "Row", "Column", "Hint", "List"];
const OTHERS = [...TOPS, "Page.Box", "Box", "Page.Row.Box", "Home.List", "Nobody"];

/** All of them but those that have come later. Some boxes get one of those by their throw, so all others are still what they were. */
const LATER = [
  ["tick", 0.34],
  ["choice", 0.33],
  ["slider", 0.32],
] as const;
const FIRST_KINDS = KINDS.filter((kind) => !LATER.some(([one]) => one === kind));
/** A box with any facts at all, whether they go together or not. */
function oddBox(dice: Dice, name: string, deep: number): Box {
  const other = (): string => dice.pick(OTHERS);
  const some: readonly (readonly [often: number, facts: (thrown: number) => Facts])[] = [
    [
      0.35,
      (thrown) => {
        const kind = dice.pick(FIRST_KINDS);
        const [later] = LATER.find(([, from]) => thrown > from) ?? [];
        return { kind: later ?? kind };
      },
    ],
    [0.25, () => ({ words: dice.pick(["Hello", "", "A long line of words", "x"]) })],
    // Code gives some of them a place. That's the same throw, so every other drawing is still the one that it was.
    [0.3, (thrown) => ({ row: true, ...(thrown < 0.06 && { placed: true }) })],
    [0.3, () => ({ wide: dice.pick([1, 40, 390, 5000]) })],
    [0.3, () => ({ high: dice.pick([1, 40, 844, 5000]) })],
    [0.1, () => ({ many: true })],
    [0.25, () => ({ rest: true })],
    [0.15, () => ({ scrolls: deep % 2 === 0 || "from the end" })],
    [0.15, () => ({ on: true })],
    [0.15, () => ({ disabled: true })],
    [0.1, () => ({ kind: "field", lines: dice.pick([1, 6, { upTo: 5 }]) })],
    [0.2, () => ({ at: dice.pick(PLACES) })],
    [0.1, () => ({ over: other() })],
    [0.12, () => ({ same: other() })],
    [0.08, () => ({ near: [{ side: dice.pick(SIDES), to: other() }] })],
    [0.25, () => ({ onlyIn: dice.pick(["empty", "full"]) })],
  ];
  const facts = some.flatMap(([often, one]) => {
    const thrown = dice.next();
    return thrown < often ? [one(thrown)] : [];
  });
  const names = dice.shuffle(NAMES).slice(0, deep === 0 ? 0 : dice.below(4));
  const inside = names.map((one) => oddBox(dice, one, deep - 1));
  return Object.assign({ name }, ...facts, inside.length > 0 && { inside }) as Box;
}
/** What is lost of a text. That nobody has drawn the state in which somebody wants to see a part is only a hint. */
export const lostIn = (wrong: readonly WrongLine[]): readonly WrongLine[] =>
  wrong.filter(({ isHint }) => !isHint);
/** Three pages with any boxes at all. What can't be is left out, as when somebody has written them. */
export const oddTree = (dice: Dice): Tree =>
  resolve({ boxes: TOPS.map((name) => oddBox(dice, name, 3)), arrows: [] }).tree;

const STATES = ["filled", "empty", "loading", "slow", "off"];
/**
 * A part with up to three levels of lists. Each of them has states of its own, such as "empty 2". Some of its boxes are only there in one
 * of them, or while two hold at once.
 */
export function partWithStates(dice: Dice, name: string): Box {
  let count = 0;
  const inside = (left: number): readonly Box[] => {
    const own = ` ${++count}`;
    const known = dice.shuffle(STATES).slice(0, 1 + dice.below(4));
    const some = (many: number): Facts["onlyIn"] =>
      packedStates(
        dice
          .shuffle(known)
          .slice(0, many)
          .map((one) => `${one}${own}`),
      );
    return Array.from({ length: 1 + dice.below(4) }, (_, k): Box => {
      const thrown = dice.next();
      const onlyIn = thrown < 0.25 ? undefined : some(thrown < 0.75 ? 1 : 2);
      return {
        ...{ name: `Box ${k}`, ...(onlyIn !== undefined && { onlyIn }) },
        ...(left > 0 && dice.next() < 0.5 ? { inside: inside(left - 1) } : { kind: "text" }),
      };
    });
  };
  return { name, inside: inside(2) };
}

/** A dozen more boxes and pages that repeat something in a drawing, and as many arrows between any two. */
export function withSame(dice: Dice, tree: Tree): Tree {
  const any = (one: Tree): string => dice.pick(entries(one)).path;
  let now = tree;
  const add = (one: Change): void => {
    // What can't be isn't there.
    now = change(now, [one]).tree;
  };
  for (let k = 0; k < 12; k++) {
    const some: readonly Facts[] = [
      ...[{ wide: 100 }, { high: 40 }, { rest: true }, { many: true }, { scrolls: true }],
      ...[{ at: "middle" }, { onlyIn: "empty" }, { over: any(now) }],
      { near: [{ side: dice.pick(SIDES), to: any(now) }] },
    ] as readonly Facts[];
    const facts = Object.assign({}, ...some.filter(() => dice.next() < 0.12)) as Facts;
    const same = any(now);
    const thrown = dice.next();
    // Many are called like the box that they show, as whoever makes a part leaves one behind.
    const name = thrown < 0.4 ? nameIn(same) : `Same ${k}`;
    // And some always show it in one state. That's the same throw, so every other drawing is still the one that it was.
    const at = (thrown * 10) % 1;
    const as = at < 0.25 && { as: at < 0.125 ? "empty" : "full" };
    const box = { name, same, ...as, ...facts };
    add({ do: "add", ...(dice.next() < 0.6 && { into: any(now) }), box });
  }
  for (let k = 0; k < 12; k++) {
    add({ do: "connect", arrow: { from: any(now), to: any(now), does: `does ${k}` } });
  }
  return now;
}
/** How often each of them is one of these. */
const OFTEN = [
  ["field", 0.65],
  ["slider", 0.7],
  ["choice", 0.8],
  ["toggle", 0.9],
] as const;
/** A few fields, choices, switches and sliders more, each with texts for it. */
export function withFields(dice: Dice, tree: Tree): Tree {
  let now = tree;
  for (let k = 0; k < 4; k++) {
    for (const one of fieldWith(dice, now, `Field ${k}`)) {
      now = change(now, [one]).tree;
    }
  }
  return now;
}
/** Any drawing. In every other one, much repeats something, and in half of all, there are fields with their texts. */
export function anyTree(dice: Dice, seed: number): Tree {
  const odd = oddTree(dice);
  const tree = seed % 2 === 0 ? odd : withSame(dice, odd);
  return seed % 4 < 2 ? tree : withFields(dice, tree);
}
/**
 * A field, a choice, a switch or a slider, and texts for it: a label, a hint, and what is wrong with it. Not all of them can be where
 * they are.
 */
function fieldWith(dice: Dice, tree: Tree, name: string): readonly Change[] {
  const all = entries(tree);
  const { path: into, parent } = dice.pick(all);
  const thrown = dice.next();
  const [kind] = OFTEN.find(([, until]) => thrown < until) ?? (["tick"] as const);
  const field = `${into}.${name}`;
  const text = (says: string, more: Facts = {}): Change => ({
    do: "add",
    into: dice.next() < 0.6 ? into : (parent?.path ?? dice.pick(all).path),
    place: dice.pick(["first", "last"]),
    box: { name: `${name} ${says}`, kind: "text", words: says, for: field, ...more },
  });
  const takes = dice.pick([undefined, ...TAKES]);
  return [
    { do: "add", into, box: { name, kind, ...(kind === "field" && takes && { takes }) } },
    ...[text("label"), text("hint"), text("mistake", { onlyIn: "wrong" })].filter(
      () => dice.next() < 0.7,
    ),
  ];
}
