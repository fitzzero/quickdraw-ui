// For tests only: drawings with any boxes at all, whether that makes sense or not.
import type { Change } from "#bones/act";
import { nameIn } from "#bones/address";
import { change } from "#bones/change";
import { resolve } from "#bones/resolve";
import type { WrongLine } from "#bones/text";
import { type Box, entries, type Facts, KINDS, PLACES, SIDES, type Tree } from "#bones/tree";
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

/** A box with any facts at all, whether they go together or not. */
function oddBox(dice: Dice, name: string, deep: number): Box {
  const other = (): string => dice.pick(OTHERS);
  const some: readonly (readonly [often: number, facts: () => Facts])[] = [
    [0.35, () => ({ kind: dice.pick(KINDS) })],
    [0.25, () => ({ words: dice.pick(["Hello", "", "A long line of words", "x"]) })],
    [0.3, () => ({ row: true })],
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
  const facts = some.flatMap(([often, one]) => (dice.next() < often ? [one()] : []));
  const names = dice.shuffle(NAMES).slice(0, deep === 0 ? 0 : dice.below(4));
  const inside = names.map((one) => oddBox(dice, one, deep - 1));
  return Object.assign({ name }, ...facts, inside.length > 0 && { inside }) as Box;
}
/** What is lost of a text. That nobody has drawn the state in which somebody wants to see a part is only a hint. */
export const lostIn = (wrong: readonly WrongLine[]): readonly WrongLine[] =>
  wrong.filter(({ what }) => !/^nothing in .+ is only in /.test(what));
/** Three pages with any boxes at all. What can't be is left out, as when somebody has written them. */
export const oddTree = (dice: Dice): Tree =>
  resolve({ boxes: TOPS.map((name) => oddBox(dice, name, 3)), arrows: [] }).tree;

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
    const as = dice.next() < 0.25 && { as: dice.pick(["empty", "full"]) };
    // Many are called like the box that they show, as whoever makes a part leaves one behind.
    const name = dice.next() < 0.4 ? nameIn(same) : `Same ${k}`;
    const box = { name, same, ...as, ...facts };
    add({ do: "add", ...(dice.next() < 0.6 && { into: any(now) }), box });
  }
  for (let k = 0; k < 12; k++) {
    add({ do: "connect", arrow: { from: any(now), to: any(now), does: `does ${k}` } });
  }
  return now;
}
