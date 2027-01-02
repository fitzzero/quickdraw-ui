// Random drawings and random changes, from fixed seeds. They find what nobody thinks of.
import { expect, it, vi } from "vitest";
import { entryAt, fits, isIn, short } from "#bones/address";
import { type Change, change, type Where } from "#bones/index";
import { saidAs } from "#bones/names";
import { resolve } from "#bones/resolve";
import { TAKES } from "#bones/takes";
import { readText, sayArrow, sayBox, type WrongLine, writeText } from "#bones/text";
import {
  type Arrow,
  type Box,
  entries,
  equal,
  type Facts,
  isFilled,
  isSame,
  KINDS,
  PLACES,
  SIDES,
  type Tree,
} from "#bones/tree";
import { sayFacts, type Shorten } from "#bones/words";

// They take about five seconds here, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });

/** Names and words that look like something else in a line. */
const NAMES = [
  ...["Save", "Head", "List", "Chat row", "row", "rest", "first", "last", "only in", "over Home"],
  ...["not many", "same as", "3D model", "12 wide", "390 x 844", "A-B", "x>y", "`tick`", "it's"],
  ...["button", "into", "after Save", "🙂", "A  B", "- dash", "1) one", "to the top level"],
  ...["Save -", "back\\slash", "set", "日本"],
  // What the short text would take for an arrow, or for quotes.
  ...["Pay → done", "→", "a => b", "x –> y", "“Pay”", "The „new“ one", "‘one’ of", "“→”"],
];
/** With so few, an address often fits several boxes. */
const FEW = NAMES.slice(0, 4);
const WORDS = ["Save", 'Say "hi"', "a, b: c", "x -> y", "a\nb", "\\", '"', "", "\t", "日本"];
/** One can say that a part is in a state that nobody has drawn yet. */
const STATES: readonly NonNullable<Facts["as"]>[] = ["busy", "signed out", ["busy", "as usual"]];
const DOES = [
  ...["", "opens", "goes there: now", "a -> b", 'says "hi", then stops', '"quoted"'],
  ...["says “hi”, „ho“ → stops", "‘one’"],
];

/** The same numbers for the same seed (mulberry32). */
class Dice {
  private seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  next(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  upTo(count: number): number {
    return 1 + Math.floor(this.next() * count);
  }
  pick<T>(list: readonly T[]): T {
    return list[this.upTo(list.length) - 1] as T;
  }
  some<T>(count: number, make: () => T): readonly T[] {
    return Array.from({ length: count }, make);
  }
  /** Something, or nothing. */
  maybe<T>(part: number, make: () => T): readonly T[] {
    return this.some(this.next() < part ? 1 : 0, make);
  }
}

/** `paths` are the boxes that it can point to, and `fields` those that a text can be for. */
function randomFacts(
  dice: Dice,
  part: number,
  paths: readonly string[] = [],
  fields: readonly string[] = paths,
): Facts {
  const size = (): number => dice.upTo(900);
  const near = (): Facts["near"] =>
    dice.some(dice.upTo(2), () => ({
      side: dice.pick(SIDES),
      to: dice.pick(paths),
      ...(dice.next() < 0.5 && { by: size() }),
    }));
  const all: readonly (() => Facts)[] = [
    ...[
      (): Facts => (dice.next() < 0.45 ? { row: true, wraps: true } : { row: true }),
      (): Facts => ({ rest: true }),
      (): Facts => ({ many: true }),
    ],
    ...[(): Facts => ({ wide: size() }), (): Facts => ({ high: size() })],
    ...[(): Facts => ({ scrolls: true }), (): Facts => ({ scrolls: "from the end" })],
    ...[(): Facts => ({ at: dice.pick(PLACES) })],
    ...[(): Facts => ({ kind: "field", lines: dice.pick([1, dice.upTo(9), size()]) })],
    ...[(): Facts => ({ kind: "field", lines: { upTo: dice.upTo(9) } })],
    ...[(): Facts => ({ kind: dice.pick(["button", "link", "toggle"]), on: true })],
    ...[(): Facts => ({ kind: dice.pick(["link", "field", "choice", "toggle"]), disabled: true })],
    ...[(): Facts => ({ turned: size() }), (): Facts => ({ turned: -size() })],
    ...[(): Facts => ({ onlyIn: dice.pick(NAMES) }), (): Facts => ({ placed: true })],
    ...[(): Facts => ({ kind: dice.pick(KINDS.slice(1)) }), (): Facts => ({ kind: "service" })],
    ...[(): Facts => ({ kind: dice.pick(["button", "text"]), words: dice.pick(WORDS) })],
    ...[(): Facts => ({ kind: "text", words: dice.pick(WORDS), example: true })],
    ...[(): Facts => ({ table: true }), (): Facts => ({ kind: "field", takes: dice.pick(TAKES) })],
  ];
  const pointing: readonly (() => Facts)[] = [
    () => ({ over: dice.pick(paths) }),
    () => ({ near: near() ?? [] }),
    () => ({ same: dice.pick(paths) }),
    () => ({ same: dice.pick(paths), as: dice.pick(STATES) }),
  ];
  const text = (): Facts => ({ kind: "text", for: dice.pick(fields) });
  const states = ["wrong", ["empty", "wrong"]];
  const texts = [text, (): Facts => ({ ...text(), onlyIn: dice.pick(states) })];
  const some = [...all, ...(paths.length > 0 ? pointing : []), ...(fields.length > 0 ? texts : [])];
  return Object.assign({}, ...some.flatMap((make) => dice.maybe(part, make))) as Facts;
}
/** Leaves out what can't be, until nothing is wrong any more. */
function inOrder(raw: Tree): Tree {
  const { tree, wrong } = resolve(raw);
  return wrong.length === 0 ? tree : inOrder(tree);
}
function randomTree(dice: Dice, names: readonly string[]): Tree {
  const boxes = (depth: number): readonly Box[] =>
    dice.some(dice.upTo(4), () => {
      const name = dice.pick(names);
      const facts: Facts = depth === 0 ? { kind: "screen", wide: 390 } : randomFacts(dice, 0.12);
      const isNamed = facts.kind !== undefined && dice.next() < 0.2;
      const inside = depth < 4 && dice.next() < 0.5 ? boxes(depth + 1) : [];
      return { name, ...facts, ...(isNamed && { words: name }), inside };
    });
  const { boxes: list } = inOrder({ boxes: boxes(0), arrows: [] });
  const paths = entries({ boxes: list, arrows: [] }).map(({ path }) => path);
  const fields = fieldsIn({ boxes: list, arrows: [] });
  const pointing = (all: readonly Box[]): readonly Box[] =>
    all.map((box) => {
      const { over, near, same, for: field } = randomFacts(dice, 0.12, paths, fields);
      const isPlain = !box.kind && !box.row && !box.inside;
      const isWrong = field !== undefined && dice.next() < 0.4;
      const points = {
        ...(over && { over }),
        ...(near && { near }),
        ...(isPlain && same && { same }),
        ...(!box.kind && field && { kind: "text" as const, for: field }),
        ...(!box.kind && isWrong && { onlyIn: "wrong" }),
      };
      return { ...box, ...points, ...(box.inside && { inside: pointing(box.inside) }) };
    });
  const arrows = dice.some(dice.upTo(5) - 1, () => randomArrow(dice, paths));
  return inOrder({ boxes: pointing(list), arrows });
}
const fieldsIn = (tree: Tree): readonly string[] =>
  entries(tree).flatMap(({ path, box }) => (isFilled(box.kind) ? [path] : []));
const randomArrow = (dice: Dice, paths: readonly string[]): Arrow => ({
  from: dice.pick(paths),
  to: dice.pick(paths),
  does: dice.pick(DOES),
});
/** Boxes that come along in a new one. */
const randomInside = (
  dice: Dice,
  paths: readonly string[],
  fields: readonly string[],
  depth = 0,
): readonly Box[] =>
  dice.some(dice.upTo(3), () => ({
    name: dice.pick(NAMES),
    ...randomFacts(dice, 0.06, paths, fields),
    inside: dice.next() < 0.3 && depth < 3 ? randomInside(dice, paths, fields, depth + 1) : [],
  }));
/** A change that somebody could want. Many of them can't be. */
function randomChange(dice: Dice, tree: Tree): Change {
  const paths = ["Gone", ...entries(tree).map(({ path }) => path)];
  const [box, into] = [dice.pick(paths), dice.pick(["", ...paths])];
  const name = dice.pick(dice.pick([NAMES, FEW]));
  const beside = (entryAt(tree, into)?.box.inside ?? []).map((one) => `${into}.${one.name}`);
  const neighbor = dice.pick([...beside, ...beside, dice.pick(paths)]);
  const place = dice.pick<Where>(["first", "last", { after: neighbor }, { before: neighbor }]);
  // Now and then, somebody names a box that is no field.
  const fields = dice.next() < 0.9 ? fieldsIn(tree) : paths;
  const facts = randomFacts(dice, 0.08, paths, fields);
  const [page = ""] = into.split(".", 1);
  const [near, filled] = [paths, fields].map((all) => all.filter((path) => isIn(path, page)));
  const inside = dice.next() < 0.4 ? [] : randomInside(dice, near ?? [], filled ?? []);
  const not = dice.some(dice.upTo(3) - 1, () =>
    dice.pick([
      ...(["row", "wraps", "rest", "wide", "high", "kind", "over", "near", "same", "at"] as const),
      ...(["words", "example", "lines", "placed", "for", "takes", "onlyIn"] as const),
    ]),
  );
  const arrow = dice.pick([randomArrow(dice, paths), ...tree.arrows]);
  return dice.pick<Change>([
    { do: "add", into, box: { name, ...facts, inside }, place },
    { do: "add", into, box: { name, ...facts } },
    { do: "add", into, box: { name, inside } },
    { do: "set", box, facts, not },
    { do: "set", box, facts },
    { do: "move", box, into, place },
    { do: "move", box, place },
    { do: "rename", box, name },
    { do: "remove", box },
    { do: "connect", arrow: { ...arrow, does: dice.pick(DOES) } },
    { do: dice.pick(["connect", "disconnect"] as const), arrow },
  ]);
}

const TREES = (() => {
  const dice = new Dice(1);
  return dice.some(1000, () => [randomTree(dice, NAMES), randomTree(dice, FEW)]).flat();
})();

/** That nobody has drawn the state in which somebody wants to see a part is only a hint. It stays in the drawing. */
const lostIn = (wrong: readonly WrongLine[]): readonly WrongLine[] =>
  wrong.filter(({ isHint }) => !isHint);

it("goes to text and back, 2,000 times", () => {
  const lost = TREES.filter((tree) => {
    const { tree: back, wrong } = readText(writeText(tree));
    return lostIn(wrong).length > 0 || !isSame(back.boxes, tree.boxes) || !equal(back, tree);
  });
  expect(lost.map(writeText)).toEqual([]);
});

/** Something is gone, there twice, further in, or there is a letter too many. */
function spoil(dice: Dice, text: string): string {
  const lines = text.split("\n");
  const [k, n, at] = [dice.upTo(lines.length) - 1, dice.upTo(3), dice.upTo(text.length) - 1];
  const letter = dice.pick([":", '"', ",", " -> ", ".", "\\", "\t", "\n", " ", "`", "🙂"]);
  return dice.pick([
    [...lines.slice(0, k), ...lines.slice(k + n)].join("\n"),
    [...lines.slice(0, k + n), ...lines.slice(k)].join("\n"),
    [...lines.slice(0, k), `  ${lines.slice(k).join("\n")}`].join("\n"),
    text.slice(0, at) + text.slice(at + n),
    text.slice(0, at) + letter + text.slice(at),
  ]);
}
it("never throws at a spoiled text, and names every line that it lost", () => {
  const dice = new Dice(2);
  const failed = TREES.flatMap((drawn) => {
    const text = spoil(dice, spoil(dice, writeText(drawn)));
    const { tree, wrong } = readText(text);
    const said = text.split("\n").flatMap((line, k) => (line.trim() === "" ? [] : [k + 1]));
    const named = new Set(wrong.map(({ line }) => line));
    // A box that can't stay says how many boxes go with it.
    const along = wrong.map(({ what }) => /So the (?:(\d+) boxes|box) in it/.exec(what));
    const gone = along.reduce((sum, found) => sum + (found ? Number(found[1] ?? 1) : 0), 0);
    const count = entries(tree).length + tree.arrows.length + named.size + gone;
    const isRight = count >= said.length && [...named].every((line) => said.includes(line));
    return isRight && resolve(tree).tree === tree ? [] : [text];
  });
  expect(failed).toEqual([]);
});

/** Whether everything that says the same as before is still the same object. */
const isShared = (before: Tree, after: Tree): boolean =>
  (after.arrows === before.arrows || !isSame(after.arrows, before.arrows)) &&
  entries(after).every(({ box, path }) => {
    const was = entryAt(before, path)?.box;
    return was === box || !isSame(was, box);
  });
/** What is wrong with the answer to one change, if anything is. */
function faultsOf(before: Tree, one: Change): readonly string[] {
  const { tree, did, wrong } = change(before, [one]);
  const [step] = did;
  if (!step) {
    return [
      ...(tree === before && wrong.length === 1 ? [] : ["refused, but not cleanly"]),
      ...(canBe(before, one) ? [`refused for nothing: ${wrong[0]?.what}`] : []),
    ];
  }
  const back = change(tree, step.back);
  return [
    ...(resolve(tree).tree === tree ? [] : ["what comes out isn't in order"]),
    ...(isShared(before, tree) ? [] : ["a box that stayed as it was is made anew"]),
    ...(equal(change(before, [step.done]).tree, tree) ? [] : ["done again, it's something else"]),
    ...(back.wrong.length === 0 ? [] : [`can't be taken back: ${back.wrong[0]?.what}`]),
  ];
}
/** Whether a drawing with this change in it would be in order. Slow, simple, and another way. */
function canBe(tree: Tree, one: Change): boolean {
  if (one.do !== "add" && (one.do !== "set" || one.not)) {
    return false;
  }
  const isThere = (path: string): boolean => entryAt(tree, path) !== undefined;
  const list = (boxes: readonly Box[], path: string): readonly Box[] => [
    ...boxes.map((box) => {
      const own = path === "" ? box.name : `${path}.${box.name}`;
      const facts = one.do === "set" && one.box === own ? one.facts : {};
      return { ...box, ...facts, inside: list(box.inside ?? [], own) };
    }),
    ...(one.do === "add" && one.into === path ? [one.box] : []),
  ];
  const about = one.do === "add" ? one.into === "" || isThere(one.into ?? "") : isThere(one.box);
  const raw = { ...tree, boxes: list(tree.boxes, "") };
  const read = resolve(raw);
  // In a text, a name means the nearest field that is called so. But a change says a whole address, and means only what is there.
  const isMeant = (): boolean => {
    const all = entries(raw);
    return entries(read.tree).every(({ box }, k) => box.for === all[k]?.box.for);
  };
  return about && read.wrong.length === 0 && isMeant();
}
/** The drawing with a mark on every box, so that each is found again wherever it goes. */
function marked(tree: Tree): Tree {
  let mark = 0;
  const go = (boxes: readonly Box[]): readonly Box[] =>
    boxes.map((box) => {
      mark += 1;
      return { ...box, thick: mark, ...(box.inside && { inside: go(box.inside) }) };
    });
  return { ...tree, boxes: go(tree.boxes) };
}
const marks = (tree: Tree): ReadonlyMap<number | undefined, string> =>
  new Map(entries(tree).map(({ box, path }) => [box.thick, path]));

it("takes 2,000 runs of changes back, one by one", () => {
  const dice = new Dice(3);
  const failed: unknown[] = [];
  const count = { done: 0, refused: 0 };
  for (const tree of TREES) {
    const start = marked(tree);
    const steps: { readonly before: Tree; readonly back: readonly Change[] }[] = [];
    let now = start;
    const changes = dice.some(dice.upTo(8), () => {
      const one = randomChange(dice, now);
      failed.push(...faultsOf(now, one).map((fault) => [fault, one, writeText(now)]));
      const { tree: next, did } = change(now, [one]);
      steps.push(...did.map(({ back }) => ({ before: now, back })));
      now = next;
      return one;
    });
    count.done += steps.length;
    count.refused += changes.length - steps.length;
    const { tree: whole, moved } = change(start, changes);
    const later = marks(whole);
    const others = [...marks(start)].flatMap(([mark, path]) => {
      const to = later.get(mark);
      return to === undefined || to === path ? [] : [[path, to] as const];
    });
    if (!isSame(whole, now) || !isSame(Object.fromEntries(moved), Object.fromEntries(others))) {
      failed.push(["all at once is something else", changes, writeText(start)]);
    }
    // After each one, it's the drawing from before that change, with every box in its place.
    for (const { before, back } of steps.reverse()) {
      now = change(now, back).tree;
      if (!equal(now, before)) {
        failed.push(["it isn't what it was", back, writeText(before)]);
      }
    }
    if (!equal(now, start)) {
      failed.push(["the end isn't the beginning", writeText(start)]);
    }
  }
  expect(failed.slice(0, 3)).toEqual([]);
  expect(count.done).toBeGreaterThan(5000);
  expect(count.refused).toBeGreaterThan(2000);
});

/** A change as somebody would write it, with short addresses. Not every one fits into a line. */
function lineOf(tree: Tree, one: Change): string | undefined {
  const { tree: after } = change(tree, [one]);
  const sayIn =
    (drawn: Tree): Shorten =>
    (address, withScreen, isField) => {
      const brief = short(drawn, address, withScreen);
      // A text is for the nearest field that is called so. When there are several, only the whole address says for sure which one.
      const isUnsure = isField === true && [...fits(after, brief)].length > 1;
      return saidAs(isUnsure ? address : brief);
    };
  const say = sayIn(tree);
  switch (one.do) {
    case "add": {
      const below = sayInside(one.box.inside, sayIn(after));
      // A mark at the start of a row belongs to a list, and to no name.
      const isMarked = below.some((row) => /^ +(?:[-`]|\d+\) )/.test(row));
      return isMarked ? undefined : [`add ${sayNew(one, say)}`, ...below].join("\n");
    }
    case "set": {
      const facts = sayFacts(one.facts, say);
      return one.not || one.facts.near || facts === ""
        ? undefined
        : `set ${say(one.box)}: ${facts}`;
    }
    case "move": {
      const into = one.into ? `into ${say(one.into)}` : "to the top level";
      return `move ${say(one.box)}: ${into}, ${beside(one.place, say)}`;
    }
    case "rename":
      return `rename ${say(one.box)}: ${saidAs(one.name)}`;
    case "remove":
      return `remove ${say(one.box)}`;
    default:
      return `${one.do === "connect" ? "add" : "remove"} ${sayArrow(one.arrow, say)}`;
  }
}
/** The boxes in a new one stand below it, as in a text. */
const sayInside = (boxes: readonly Box[] = [], say: Shorten, indent = "  "): readonly string[] =>
  boxes.flatMap((box) => [indent + sayBox(box, say), ...sayInside(box.inside, say, `${indent}  `)]);
const beside = (place: Where | undefined, say: Shorten): string =>
  typeof place === "object" && "after" in place ? `after ${say(place.after)}` : "first";
function sayNew({ into, box, place }: Extract<Change, { do: "add" }>, say: Shorten): string {
  const { name, words, ...others } = box;
  // As in a text: when the name is also what it says, it stands there once, in quotes.
  const facts = sayFacts(
    words === undefined || words === name ? others : { ...others, words },
    say,
  );
  const start = `${into ? `${say(into)}.` : ""}${words === name ? `"${name}"` : saidAs(name)}`;
  return `${start}: ${facts === "" ? "" : `${facts}, `}${beside(place, say)}`;
}
it("does the same for a line as for its data", () => {
  const dice = new Dice(4);
  const count = { lines: 0, blocks: 0 };
  const failed = [...TREES, ...TREES].flatMap((tree) => {
    const { tree: goal, did } = change(tree, [randomChange(dice, tree)]);
    const line = did[0] && lineOf(tree, did[0].done);
    if (line === undefined) {
      return [];
    }
    count[line.includes("\n") ? "blocks" : "lines"] += 1;
    const answer = change(tree, line);
    return equal(answer.tree, goal) && lostIn(answer.wrong).length === 0
      ? []
      : [{ line, wrong: answer.wrong, tree: writeText(tree) }];
  });
  expect(failed.slice(0, 3)).toEqual([]);
  expect(count.lines).toBeGreaterThan(2000);
  expect(count.blocks).toBeGreaterThan(100);
});
