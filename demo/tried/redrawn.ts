// Random changes to the drawing of an open page. After each one the page has to be what a new one would be, and every
// box that is still there has to have the element that it had before.
import {
  type Change,
  change,
  entries,
  type Facts,
  SIDES,
  type Tree,
  type Where,
} from "@fitzzero/quickdraw-ui/bones";
import { now } from "@fitzzero/quickdraw-ui/board";
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { join, nameIn } from "#bones/address";
import { Dice } from "#board/robot";
import { prepare } from "#engine/page";
import { Trial } from "#twin/trial";
import { randomMenu, randomTree, withFaces } from "../same/random";

const PAGE = "Page";
const nothing = (): void => undefined;

/** A room for one page, out of sight, but laid out. */
class Room {
  readonly page = document.createElement("div");
  private readonly host = document.createElement("div");
  private readonly root = this.host.attachShadow({ mode: "open" });
  constructor() {
    this.host.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none";
    this.page.style.cssText = "width:390px;height:844px";
    this.root.append(this.page);
    document.body.append(this.host);
  }
  /** What one would see and hear there, element by element. */
  get says(): readonly string[] {
    const sheets = [...this.root.querySelectorAll("style[data-qd]")];
    return [
      ...[...this.page.querySelectorAll<HTMLElement>(":scope>:not(canvas)")].flatMap((one) => [
        ...sayAll(one),
      ]),
      ...sheets.flatMap(({ outerHTML }) => outerHTML.split("\n")),
    ];
  }
  /**
   * The elements of all boxes by their addresses, but for lists and what is in their rows. What lies on top has one more
   * around it, and a field for many lines has one in it.
   */
  elements(tree: Tree, page: string): Elements {
    const { cells } = prepare(tree, page, bones);
    const pathOf = (at: number): string => {
      const { within = -1, box } = cells[at] ?? {};
      return within < 0 || !box ? page : join(pathOf(within), box.name);
    };
    return new Map(
      cells.flatMap(({ id, at, rows }) => {
        const element = this.page.querySelector(`.b${id}`);
        const own =
          element && !rows
            ? [
                element,
                element.closest(`.o:has(>.b${id})`),
                element.querySelector(":scope>textarea"),
              ]
            : [];
        return own.length > 0 ? [[pathOf(at), own.filter((one) => one !== null)] as const] : [];
      }),
    );
  }
  empty(): void {
    this.root.replaceChildren(this.page);
    this.page.replaceChildren();
  }
  leave(): void {
    this.host.remove();
  }
}

/**
 * Which row Tab goes to depends on what somebody did before, so that isn't in here. Neither is where a menu stood that
 * nobody sees right now, nor whether a picture has come already.
 */
function* sayAll(element: HTMLElement): Generator<string> {
  const isAway = element.style.visibility === "hidden";
  const about = [...element.attributes]
    .filter(
      ({ name, value }) =>
        !["aria-level", "tabindex"].includes(name) && !(name === "style" && value === ""),
    )
    .map(({ name, value }) => {
      const isOpen = (name === "style" && isAway) || name === "data-picture";
      return `${name}="${isOpen ? "" : value}"`;
    });
  const words = [...element.childNodes].flatMap((node) => (node instanceof Text ? node.data : []));
  yield [tagOf(element), ...about.sort(), ...words.filter((one) => one !== "")].join(" ");
  for (const kid of element.children) {
    yield* sayAll(kid as HTMLElement);
  }
  yield `end of ${tagOf(element)}`;
}
/** Which title is the main one, a new page says with its tag, and one that has changed in `aria-level`. */
const tagOf = (element: Element): string => {
  const level = element.getAttribute("aria-level");
  return level !== null && element.matches("h1,h2") ? `H${level}` : element.tagName;
};

const FACTS: readonly Facts[] = [
  ...[{ row: true as const }, { scrolls: true as const }, { many: true as const }],
  ...[{ rest: true as const }, { on: true as const }, { high: 70 }, { wide: 120 }],
  ...[{ at: "right" as const }, { words: "Something else" }, { over: PAGE }],
  ...[{ onlyIn: "one" }, { onlyIn: "two" }, { kind: "field" as const }, { kind: "text" as const }],
  ...[
    { kind: "field" as const, lines: 3 },
    { kind: "field" as const, lines: { upTo: 4 } },
  ],
];
/** What a box can lose without another one in its place. */
const LOSES = new Set([
  ...["wide", "high", "lines", "row", "rest", "scrolls", "many", "at", "onlyIn", "over", "near"],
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
type Elements = ReadonlyMap<string, readonly Element[]>;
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
  // Every other drawing has a menu that stands at one of its boxes.
  let [tree, stayed] = [(seed % 2 === 0 ? randomMenu : randomTree)(seed, true), 0];
  const trial = new Trial({ tree, page: PAGE, onChange: nothing, onSay: nothing });
  const filled = (): Filled => withFaces(trial.filled());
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
