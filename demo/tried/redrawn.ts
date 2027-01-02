// Random changes to the drawing of an open page. After each one the page has to be what a new one would be, and every
// box that is still there has to have the element that it had before.
import {
  type Change,
  change,
  entries,
  type Facts,
  type Tree,
  type Where,
} from "@fitzzero/quickdraw-ui/bones";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { now } from "#board/follow";
import { Dice } from "#board/robot";
import { nameIn } from "#bones/address";
import { SIDES } from "#bones/tree";
import { Trial } from "#twin/trial";
import { randomMenu, randomTable, randomTree, withFaces } from "../same/random";
import { type Elements, Room } from "./room";

const PAGE = "Page";
const nothing = (): void => undefined;

const FACTS: readonly Facts[] = [
  ...[{ row: true as const }, { scrolls: true as const }, { many: true as const }],
  ...[{ rest: true as const }, { on: true as const }, { high: 70 }, { wide: 120 }],
  ...[{ at: "right" as const }, { words: "Something else" }, { over: PAGE }],
  ...[{ onlyIn: "one" }, { onlyIn: "two" }, { kind: "field" as const }, { kind: "text" as const }],
  ...[{ table: true as const }, { kind: "slider" as const }],
  ...[
    { kind: "field" as const, lines: 3 },
    { kind: "field" as const, lines: { upTo: 4 } },
  ],
];
/** What a box can lose without another one in its place. */
const LOSES = new Set([
  ...["wide", "high", "lines", "row", "table", "rest", "scrolls", "many", "at", "onlyIn", "over"],
  "near",
]);
const canLose = (fact: string): fact is keyof Facts => LOSES.has(fact);
/** Something that somebody could do to a drawing. Not all of it is possible. */
function anyChange(tree: Tree, dice: Dice): Change {
  const all = entries(tree);
  const { path, box } = dice.pick(all);
  const [other, name] = [dice.pick(all), `New ${dice.below(1000)}`];
  const into = other.box.inside ? other.path : (other.parent?.path ?? PAGE);
  const beside = all.filter(({ parent }) => parent?.path === into);
  const place = dice.pick<Where>([
    ...(["first", "last"] as const),
    ...beside.map((one) => ({ before: one.box.name })),
  ]);
  return dice.pick<Change>([
    { do: "rename", box: path, name },
    { do: "remove", box: path },
    { do: "move", box: path, into, place },
    { do: "move", box: path, into, place },
    { do: "add", into, box: { name, ...dice.pick(FACTS) }, place },
    { do: "add", into, box: { name, inside: [{ name: "Inside" }] }, place },
    { do: "set", box: path, facts: dice.pick(FACTS) },
    {
      do: "set",
      box: path,
      facts: { over: PAGE, near: [{ side: dice.pick(SIDES), to: other.path }] },
    },
    { do: "set", box: path, facts: {}, not: Object.keys(box).filter(canLose) },
  ]);
}

/** Any title can become the main one, and keeps its element. */
const isAlike = (one: Element, other: Element): boolean =>
  one.tagName === other.tagName || [one, other].every((title) => title.matches("h1,h2"));
/** How many boxes have kept their elements, and which of them have got another one although they are still there. */
function compare(
  before: Elements,
  after: Elements,
  to: (path: string) => string,
): readonly [stayed: number, others: readonly string[]] {
  const pairs = [...before].flatMap(([path, elements]) =>
    elements.map((element, at) => ({ path, element, is: after.get(to(path))?.[at] })),
  );
  const there = pairs.filter(
    ({ path, element, is }) => is && isAlike(is, element) && nameIn(to(path)) !== "",
  );
  const others = there.filter(({ element, is }) => is !== element);
  return [there.length, others.map(({ path }) => path)];
}

export interface Redrawn {
  readonly wrong: readonly string[];
  /** So many changes were possible, and so many boxes stayed. */
  readonly changes: number;
  readonly stayed: number;
}
export function redraw(seed: number, steps: number): Redrawn {
  const [dice, open, fresh] = [new Dice(seed), new Room(), new Room()];
  const [wrong, done]: [string[], string[]] = [[], []];
  // Some have a menu that stands at one of their boxes, and some a table.
  const make = [randomMenu, randomTree, randomTable, randomTree][seed % 4] ?? randomTree;
  let [tree, stayed] = [make(seed, true), 0];
  const trial = new Trial({ tree, page: PAGE, onChange: nothing, onSay: nothing });
  const filled = () => withFaces(trial.filled());
  const playing = play(open.page, filled(), { skin: bones, isPlain: true });
  for (let k = 0; k < steps; k++) {
    // Something else is open, or in another state.
    for (const { all } of dice.next() < 0.5 ? trial.looks : []) {
      dice.pick(all).choose();
    }
    playing.show(filled());
    const one = anyChange(tree, dice);
    const { tree: next, moved, wrong: refused } = change(tree, [one]);
    const to = (path: string): string => now(path, moved);
    const before = open.elements(tree, trial.at);
    if (refused.length > 0 || !trial.show(next, to)) {
      continue;
    }
    done.push(JSON.stringify(one));
    playing.show(filled(), { to });
    tree = next;
    const [same, others] = compare(before, open.elements(tree, trial.at), to);
    stayed += same;
    wrong.push(
      ...others.map((path) => `seed ${seed}: ${path} is another one after ${done.at(-1)}`),
    );
    const other = play(fresh.page, filled(), { skin: bones, isPlain: true });
    const [is, should] = [open.says, fresh.says];
    other.close();
    const at = should.findIndex((line, number) => line !== is[number]);
    if (at !== -1 || is.length !== should.length) {
      wrong.push(`seed ${seed}: ${is[at]} instead of ${should[at]} after ${done.join(", ")}`);
    }
    fresh.empty();
  }
  playing.close();
  open.leave();
  fresh.leave();
  return { wrong, changes: done.length, stayed };
}
