// Parts that show each other, and hundreds of changes at once: all of it takes a moment, no part ever gets into itself, and a stroke
// says the same as its changes one by one.
import { describe, expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { within } from "#bones/anew";
import { throughParts } from "#bones/circles";
import { edit } from "#bones/edit";
import { change } from "#bones/lines";
import { fromInside } from "#bones/pointing";
import { resolve, type Wrong } from "#bones/resolve";
import { statesWithin } from "#bones/shown-as";
import { readText, writeText } from "#bones/text";
import { asOf, type Box, entries, type Entry, type Facts, isSame, type Tree } from "#bones/tree";
import { Dice } from "#board/robot";
import { Room } from "#board/room";

vi.setConfig({ testTimeout: 60_000 });

const some = <T>(count: number, one: (k: number) => T): readonly T[] =>
  Array.from({ length: count }, (_, k) => one(k));

/** So long nobody waits, also on a busy machine. When each change goes through the whole chain again, it's twice as much and more. */
const MOMENT = 2000;
const COUNT = 600;
const LAST = `P${COUNT - 1}\n  End: text "x", only in open`;
const HOLDS = [...some(COUNT - 1, (k) => `P${k}\n  Next: same as P${k + 1}`), LAST];
const IS = [...some(COUNT - 1, (k) => `P${k}: same as P${k + 1}`), LAST];
const WRAPPED = [...IS, ...some(COUNT, (k) => `W${k}\n  Inner: same as P0`)];
const LIST = [...IS, ["List", ...some(COUNT, (k) => `  I${k}: same as P0`)].join("\n")];
const LARGE = ["P0\n  Next: same as P1", "P1", ...some(2400, (k) => `  T${k}: text "x"`)];

interface Row {
  readonly what: string;
  /** `Page` has a box for each of them, and all of these show `P0`. */
  readonly parts: readonly string[];
  readonly as?: string;
  readonly changes: string | readonly Change[];
  /** What one of these boxes says after that. */
  readonly box: string;
  readonly is: Facts;
}
const forAll = (line: (k: number) => string): string => some(COUNT, line).join("\n");
const show = (box: string, same: string): Change => ({ do: "set", box, facts: { same } });
// The first one also waits until the machine has warmed up, so that's the lightest.
const ROWS: readonly Row[] = [
  {
    what: "changes to boxes that show a large part",
    parts: LARGE,
    changes: some(COUNT, (k) => show(`Page.B${k}`, "P1")),
    ...{ box: "Page.B5", is: { same: "P1" } },
  },
  {
    what: "changes to the chain itself",
    parts: HOLDS,
    changes: some(COUNT / 2, (k) => show(`P${k}.Next`, `P${k + 2}`)),
    ...{ box: "P5.Next", is: { same: "P7" } },
  },
  {
    what: "lines, and each part holds the next one",
    parts: HOLDS,
    changes: forAll((k) => `set Page.B${k}: same as P1`),
    ...{ box: "Page.B5", is: { same: "P1" } },
  },
  {
    what: "lines that say a state, and each part is the next one",
    parts: IS,
    changes: forAll((k) => `set Page.B${k}: same as P1, as open`),
    ...{ box: "Page.B5", is: { same: "P1", as: "open" } },
  },
  {
    what: "changes to boxes that say a state",
    parts: HOLDS,
    as: ", as open",
    changes: some(COUNT, (k) => show(`Page.B${k}`, "P1")),
    ...{ box: "Page.B5", is: { same: "P1", as: "open" } },
  },
  {
    what: "lines for new boxes",
    parts: HOLDS,
    changes: forAll((k) => `add Page.C${k}: same as P1`),
    ...{ box: "Page.C5", is: { same: "P1" } },
  },
  {
    what: "lines that say a state, and hundreds of parts wrap a chain",
    parts: WRAPPED,
    changes: forAll((k) => `set Page.B${k}: same as W${k}, as open`),
    ...{ box: "Page.B5", is: { same: "W5", as: "open" } },
  },
  {
    what: "changes to boxes that say a state, and hundreds of parts wrap a chain",
    parts: WRAPPED,
    as: ", as open",
    changes: some(COUNT, (k) => show(`Page.B${k}`, `W${k}`)),
    ...{ box: "Page.B5", is: { same: "W5", as: "open" } },
  },
  {
    what: "changes to boxes that show a list repeating a chain",
    parts: LIST,
    as: ", as open",
    changes: some(COUNT, (k) => show(`Page.B${k}`, "List")),
    ...{ box: "Page.B5", is: { same: "List", as: "open" } },
  },
];
it.each(ROWS.map((row) => [row.what, row] as const))(
  "does hundreds of them in a moment: %s",
  (_, row) => {
    const { parts, as = "", changes, box, is } = row;
    const boxes = some(COUNT, (k) => `  B${k}: same as P0${as}`);
    const { tree, wrong } = readText(["Page: screen", ...boxes, ...parts].join("\n"));
    expect(wrong).toEqual([]);
    const start = performance.now();
    const answer = change(tree, changes);
    expect(performance.now() - start).toBeLessThan(MOMENT);
    expect(answer.wrong).toEqual([]);
    expect(answer.did).toHaveLength(typeof changes === "string" ? COUNT : changes.length);
    expect(entryAt(answer.tree, box)?.box).toEqual({ name: box.split(".")[1], ...is });
  },
);

it("finds unknown-state hints in a moment when hundreds of parts wrap a chain", () => {
  const boxes = some(COUNT, (k) => `  B${k}: same as W${k}, as shut`);
  const base = ["Page: screen", ...some(COUNT, (k) => `  B${k}: same as P0`), ...WRAPPED].join(
    "\n",
  );
  const { tree, wrong } = readText(base);
  expect(wrong).toEqual([]);
  const start = performance.now();
  const read = readText(["Page: screen", ...boxes, ...WRAPPED].join("\n"));
  const changed = change(
    tree,
    forAll((k) => `set Page.B${k}: same as W${k}, as shut`),
  );
  expect(performance.now() - start).toBeLessThan(MOMENT);
  expect(read.wrong).toHaveLength(COUNT);
  expect(changed.wrong).toHaveLength(COUNT);
  expect(read.wrong[0]).toEqual({
    line: 2,
    what: 'nothing in "W0" is only in "shut"',
    isHint: true,
  });
  expect(changed.wrong[0]).toEqual({
    line: 1,
    what: 'nothing in "W0" is only in "shut"',
    isHint: true,
  });
});

const ROOM_COUNT = 500;
it.each<readonly [string, readonly string[], readonly Change[], Facts]>([
  [
    "each part holds the next one",
    HOLDS,
    some(ROOM_COUNT, (k) => show(`Page.B${k}`, "P1")),
    { same: "P1", as: "open" },
  ],
  [
    "hundreds of parts wrap a chain",
    WRAPPED,
    some(ROOM_COUNT, (k) => show(`Page.B${k}`, `W${k}`)),
    { same: "W5", as: "open" },
  ],
])("does hundreds of changes in one Room.take stroke in a moment: %s", (_, parts, changes, is) => {
  const boxes = some(ROOM_COUNT, (k) => `  B${k}: same as P0, as open`);
  const text = [...parts, "Page: screen", ...boxes].join("\n");
  const room = new Room({ n: 0, text, beside: {} }, () => performance.now());
  room.patience = MOMENT;
  const start = performance.now();
  const answered = room.take(
    { id: "s1", page: "p1", at: 0, changes },
    { id: "a", name: "Agent", isAgent: true },
  );
  expect(performance.now() - start).toBeLessThan(MOMENT);
  expect(answered.wrong).toEqual([]);
  expect(answered.stroke?.changes).toHaveLength(ROOM_COUNT);
  expect(entryAt(room.tree, "Page.B5")?.box).toEqual({ name: "B5", ...is });
});

const NAMES = ["A", "B", "C", "D", "E", "F"];
/** Three levels of boxes with few names. About half of those that hold nothing repeat any other one, so many go in circles. */
function anyDrawing(dice: Dice): Tree {
  const boxes = (level: number): readonly Box[] =>
    dice
      .shuffle(NAMES)
      .slice(0, level === 0 ? 3 + dice.below(4) : 1 + dice.below(3))
      .map((name) => {
        const inside = level === 2 || dice.next() < 0.3 ? [] : boxes(level + 1);
        return { name, ...(inside.length > 0 && { inside }) };
      });
  const shape = { boxes: boxes(0), arrows: [] };
  const paths = entries(shape).map(({ path }) => path);
  const filled = (list: readonly Box[]): readonly Box[] =>
    list.map((box) =>
      box.inside
        ? { ...box, inside: filled(box.inside) }
        : { ...box, ...(dice.next() < 0.55 && { same: dice.pick(paths) }) },
    );
  return { ...shape, boxes: filled(shape.boxes) };
}
/** Leaves out what can't be, until nothing is wrong any more. */
function inOrder(raw: Tree): Tree {
  const { tree, wrong } = resolve(raw);
  return wrong.length === 0 ? tree : inOrder(tree);
}

describe("a part never gets into itself", () => {
  const inItself = <T extends Pick<Wrong, "what">>(wrong: readonly T[]): readonly T[] =>
    wrong.filter(({ what }) => what.includes("can't be a part of itself"));
  interface Asked {
    readonly asked: string | Change;
    /** The box that could get into itself by that. */
    readonly box: string;
    /** The drawing with that in it, made by hand. What goes along with a box that moves, only the change itself knows. */
    readonly byHand?: Tree;
  }
  function anyChange(dice: Dice, tree: Tree, name: string): Asked {
    const paths = entries(tree).map(({ path }) => path);
    const [box, into, same] = [dice.pick(paths), dice.pick(paths), dice.pick(paths)];
    const thrown = dice.next();
    if (thrown < 0.6) {
      const byHand = edit(tree, box, (old) => ({ name: old.name, same }));
      return { asked: show(box, same), box, byHand };
    }
    if (thrown < 0.7) {
      return { asked: { do: "move", box, into }, box };
    }
    const added = { name, inside: [{ name: "One", same }, { name: "Two" }] };
    const line = `add ${into}.${name}\n  One: same as ${same}\n  Two`;
    return {
      asked: thrown < 0.85 ? line : { do: "add", into, box: added },
      box: `${into}.${name}.One`,
      byHand: within(tree, into, (list) => [...list, added]),
    };
  }

  it("as `resolve` says about the whole drawing, whatever somebody changes", () => {
    const count = { done: 0, refused: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      const dice = new Dice(seed);
      let tree = inOrder(anyDrawing(dice));
      for (let k = 0; k < 20; k++) {
        const { asked, box, byHand } = anyChange(dice, tree, `New ${k}`);
        const { tree: after, wrong } = change(tree, typeof asked === "string" ? asked : [asked]);
        // One that nobody has noticed would be a page that never ends.
        expect(resolve(after).tree, `${seed}`).toBe(after);
        const isRefused = inItself(wrong).length > 0;
        if (isRefused && byHand) {
          const all = inItself(resolve(byHand).wrong).map((lost) => lost.box);
          expect(all, `${JSON.stringify(asked)} in\n${writeText(tree)}`).toContain(box);
        }
        if (isRefused && typeof asked === "string") {
          // Of a line for a new box, only that piece can't be.
          expect(inItself(wrong)[0]?.what).toMatch(/^`same as .+` is left out: "One" can't be/);
        }
        count.refused += isRefused ? 1 : 0;
        count.done += after === tree ? 0 : 1;
        tree = after;
      }
    }
    expect(count.done, JSON.stringify(count)).toBeGreaterThan(1500);
    expect(count.refused, JSON.stringify(count)).toBeGreaterThan(200);
  });

  it("also where a drawing is full of circles already, and for any of its boxes", () => {
    const count = { in: 0, out: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      const dice = new Dice(seed);
      const tree = anyDrawing(dice);
      const partOf = ({ box }: Entry): readonly Entry[] =>
        [entryAt(tree, box.same ?? "") ?? []].flat();
      const all = entries(tree).filter((one) => partOf(one).length > 0);
      for (const those of [all, all.filter(() => dice.next() < 0.5), ...all.map((one) => [one])]) {
        const [isItself, wasItself] = [
          fromInside(tree)(those, partOf),
          throughParts(tree)(those, partOf),
        ];
        for (const one of those) {
          const [part = one] = partOf(one);
          const was = wasItself(one, part);
          expect(isItself(one, part), `${one.path} on ${seed}`).toBe(was);
          count[was ? "in" : "out"] += 1;
        }
      }
    }
    expect(Math.min(count.in, count.out), JSON.stringify(count)).toBeGreaterThan(1000);
  });

  it("and it's said once, by the box that would have done it", () => {
    const say = (text: string, asked: string): readonly string[] =>
      change(readText(text).tree, asked).wrong.map(({ what }) => what);
    // Through the box around it.
    expect(say("A\n  C\n    B\nE: same as A.C", "set A.C.B: same as E")).toEqual([
      '`same as E` is left out: "B" can\'t be a part of itself',
    ]);
    // In a new box, only that piece is left out, whoever shows whom, and also with a short address.
    expect(say("A", "add B\n  O: same as B\n  P")).toEqual([
      '`same as B` is left out: "O" can\'t be a part of itself',
    ]);
    expect(say("A\n  C\nF\n  E: same as A.C", "add C.N\n  O: same as E\n  P")).toEqual([
      '`same as E` is left out: "O" can\'t be a part of itself',
    ]);
    // Of two boxes with one address, the one that is there already has nothing to do with it.
    expect(say("D\n  K", "add D.K\n  N\n    O: same as K")).toEqual([
      '"K" is already there, give one of them another name. So the 2 lines below it aren\'t done either',
    ]);
  });
});

describe("a stroke says the same as its changes one by one", () => {
  /** Of the boxes with a state that show another part now: how many have kept it. And how many boxes have come back. */
  const count = { stays: 0, goes: 0, back: 0 };
  function atOnce(tree: Tree, all: readonly Change[]): Tree {
    const { tree: after, did } = change(tree, all);
    let now = tree;
    const says = all.flatMap((one) => {
      const before = now;
      const { tree: next, did: step } = change(before, [one]);
      now = next;
      if (step.length > 0 && one.do === "set" && one.facts.same) {
        const [was, is] = [before, next].map((drawn) => entryAt(drawn, one.box)?.box.as);
        count[is ? "stays" : "goes"] += was ? 1 : 0;
      }
      count.back += step.length > 0 && one.do === "add" ? 1 : 0;
      return step.map((each) => each.says);
    });
    const about = `${JSON.stringify(all)} in\n${writeText(tree)}`;
    expect(
      did.map((each) => each.says),
      about,
    ).toEqual(says);
    expect(isSame(after, now), about).toBe(true);
    return after;
  }

  it("whatever they do to parts and their states", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const dice = new Dice(seed);
      const state = (): string => dice.pick(["open", "shut", "slow"]);
      const part = (): string => `P${dice.below(6)}`;
      // So few of them that the same one is asked for again and again. Each knows a state and shows another one, or it is another one.
      const parts = some(6, (k) => {
        const same = k === 0 ? "text" : `same as P${dice.below(k)}`;
        const own = `\n  Own: text, only in ${state()}\n  Next: ${same}`;
        return `P${k}${k > 0 && dice.next() < 0.3 ? `: ${same}` : own}`;
      });
      const boxes = some(3, (k) => `  B${k}: same as ${part()}, as ${state()}`);
      const { tree } = readText(["Home: screen", ...boxes, ...parts].join("\n"));
      const all = some(30, () => {
        const [box, own] = [`Home.B${dice.below(3)}`, part()];
        return dice.pick<Change>([
          ...[show(box, part()), show(box, part()), show(own, part()), show(`${own}.Next`, part())],
          { do: "set", box, facts: { as: state() } },
          { do: "set", box: `${own}.Own`, facts: { onlyIn: state() } },
          // What is gone can come back, and it's the very same box.
          { do: "remove", box: own },
          { do: "add", box: entryAt(tree, own)?.box ?? { name: own } },
        ]);
      });
      atOnce(tree, all);
    }
    expect(Math.min(...Object.values(count)), JSON.stringify(count)).toBeGreaterThan(50);
  });

  it("also for a box that was gone while its part has changed", () => {
    const { tree } = readText(`Home: screen
  One: same as Other, as open
Other
  In: text, only in open
Late: same as Bar
Bar
  In: text, only in open
  Go: text`);
    const late = entryAt(tree, "Late")?.box ?? expect.fail();
    const after = atOnce(tree, [
      // From here on it's known that one can see `Late` in that state.
      ...[show("Home.One", "Late"), show("Home.One", "Other")],
      { do: "remove", box: "Late" },
      // Nobody shows `Bar` now, and nothing in there knows that state any more.
      { do: "remove", box: "Bar.In" },
      ...[show("Home.One", "Bar"), show("Home.One", "Other")],
      { do: "set", box: "Home.One", facts: { as: "open" } },
      { do: "add", box: late },
      show("Home.One", "Late"),
    ]);
    expect(entryAt(after, "Home.One")?.box).toEqual({ name: "One", same: "Late" });
  });

  it("also when wrapper parts repeat a chain, as data and as lines with hints", () => {
    const AGENT = { id: "a", name: "Agent", isAgent: true } as const;
    const roomCount = { done: 0, wrong: 0, hints: 0 };
    for (let seed = 1; seed <= 200; seed++) {
      const dice = new Dice(seed);
      const state = (): string => dice.pick(["open", "shut", "slow"]);
      const chainPart = (): string => `P${dice.below(4)}`;
      const allPart = (): string => dice.pick([chainPart(), `W${dice.below(3)}`]);
      const parts = some(4, (k) => {
        const same = k === 0 ? "text" : `same as P${dice.below(k)}`;
        const own = `\n  Own: text, only in ${state()}\n  Next: ${same}`;
        return `P${k}${k > 0 && dice.next() < 0.4 ? `: ${same}` : own}`;
      });
      const wrappers = some(3, (k) => {
        const as = dice.next() < 0.35 ? `, as ${state()}` : "";
        const only = dice.next() < 0.35 ? `, only in ${state()}` : "";
        return `W${k}\n  Inner: same as ${chainPart()}${as}${only}`;
      });
      const boxes = some(3, (k) => `  B${k}: same as ${allPart()}, as ${state()}`);
      const { tree } = readText(["Home: screen", ...boxes, ...parts, ...wrappers].join("\n"));
      const all = some(30, () => {
        const [box, target, wrap] = [`Home.B${dice.below(3)}`, allPart(), `W${dice.below(3)}`];
        return dice.pick<Change>([
          ...[show(box, allPart()), show(box, wrap), show(`${wrap}.Inner`, chainPart())],
          { do: "set", box, facts: { as: state() } },
          { do: "set", box: `${wrap}.Inner`, facts: { onlyIn: state() } },
          { do: "set", box: `${chainPart()}.Own`, facts: { onlyIn: state() } },
          { do: "remove", box: target },
          { do: "add", box: entryAt(tree, target)?.box ?? { name: target } },
        ]);
      });
      const after = atOnce(tree, all);
      // Lines with hints across wrapper chains match single-line execution and uncached `statesWithin`.
      const lines = some(3, (k) => `set Home.B${k}: same as ${allPart()}, as ${state()}`);
      const batchLines = change(after, lines.join("\n"));
      let stepTree = after;
      const stepSays: string[] = [];
      const stepWrong = lines.flatMap((line, idx) => {
        const step = change(stepTree, line);
        stepTree = step.tree;
        stepSays.push(...step.did.map((one) => one.says));
        return step.wrong.map((w) => ({ ...w, line: idx + 1 }));
      });
      expect(
        batchLines.did.map((one) => one.says),
        `${seed}`,
      ).toEqual(stepSays);
      expect(batchLines.wrong, `${seed}`).toEqual(stepWrong);
      expect(isSame(batchLines.tree, stepTree), `${seed}`).toBe(true);
      roomCount.hints += batchLines.wrong.filter((w) => w.isHint).length;
      const expectedHints = entries(batchLines.tree).flatMap(({ box }) => {
        const known = box.as === undefined ? undefined : statesWithin(batchLines.tree, box);
        return asOf(box).filter((one) => known?.has(one) === false);
      });
      const readHints = readText(writeText(batchLines.tree))
        .wrong.filter((w) => w.isHint)
        .map((w) => / only in "(\w+)"/.exec(w.what)?.[1]);
      expect(readHints.sort(), `${seed}`).toEqual(expectedHints.sort());
      // Room.take multi-change stroke vs single-step strokes without `isTaken` or no-op changes.
      const text = writeText(tree);
      const batchRoom = new Room({ n: 0, text, beside: {} }, () => 1000);
      const singleRoom = new Room({ n: 0, text, beside: {} }, () => 1000);
      let sim = tree;
      const roomChanges: Change[] = [];
      for (const one of all) {
        const tried = change(sim, [one]);
        const isBadAdd = one.do === "add" && tried.wrong.length > 0;
        if (!isBadAdd && (tried.tree !== sim || tried.wrong.length > 0)) {
          roomChanges.push(one);
          sim = tried.tree;
        }
      }
      if (roomChanges.length === 0) {
        continue;
      }
      const batchAns = batchRoom.take({ id: "b", page: "p1", at: 0, changes: roomChanges }, AGENT);
      const singleWrong: string[] = [];
      const singleChanges: Change[] = [];
      for (const [k, one] of roomChanges.entries()) {
        const ans = singleRoom.take(
          { id: `s${k}`, page: "p1", at: singleRoom.n, changes: [one] },
          AGENT,
        );
        singleWrong.push(...ans.wrong);
        singleChanges.push(...(ans.stroke?.changes ?? []));
      }
      expect(batchAns.wrong, `${seed}`).toEqual(singleWrong);
      expect(batchAns.stroke?.changes ?? [], `${seed}`).toEqual(singleChanges);
      expect(isSame(batchRoom.tree, singleRoom.tree), `${seed}`).toBe(true);
      expect(
        batchRoom.since(0).flatMap((k) => k.did.map((d) => d.says)),
        `${seed}`,
      ).toEqual(singleRoom.since(0).flatMap((k) => k.did.map((d) => d.says)));
      roomCount.done += singleChanges.length;
      roomCount.wrong += singleWrong.length;
    }
    expect(roomCount.hints, JSON.stringify(roomCount)).toBeGreaterThan(50);
    expect(roomCount.done, JSON.stringify(roomCount)).toBeGreaterThan(500);
    expect(roomCount.wrong, JSON.stringify(roomCount)).toBeGreaterThan(50);
  });

  it("forgets a wrapper whose target chain changed while the wrapper was gone", () => {
    const { tree } = readText(`Home: screen
  One: same as Other, as open
Other
  In: text, only in open
Wrap
  Inner: same as Mid
Mid: same as Leaf
Leaf
  In: text, only in open
  Go: text`);
    const wrap = entryAt(tree, "Wrap")?.box ?? expect.fail();
    const after = atOnce(tree, [
      ...[show("Home.One", "Wrap"), show("Home.One", "Other")],
      { do: "remove", box: "Wrap" },
      { do: "remove", box: "Leaf.In" },
      ...[show("Home.One", "Leaf"), show("Home.One", "Other")],
      { do: "set", box: "Home.One", facts: { as: "open" } },
      { do: "add", box: wrap },
      show("Home.One", "Wrap"),
    ]);
    expect(entryAt(after, "Home.One")?.box).toEqual({ name: "One", same: "Wrap" });

    // Also when an intermediate link hid the chain behind `as`, then dropped `as` while the wrapper was gone.
    const hidden = readText(`Home: screen
  One: same as Other, as open
Other
  In: text, only in open
Wrap
  Inner: same as Mid
Mid: same as Leaf, as shut
Leaf
  In: text, only in open
  Out: text, only in shut`).tree;
    const hiddenWrap = entryAt(hidden, "Wrap")?.box ?? expect.fail();
    const revealed = atOnce(hidden, [
      ...[show("Home.One", "Wrap"), show("Home.One", "Other")],
      { do: "set", box: "Home.One", facts: { as: "open" } },
      { do: "remove", box: "Wrap" },
      { do: "set", box: "Mid", facts: {}, not: ["as"] },
      { do: "add", box: hiddenWrap },
      show("Home.One", "Wrap"),
    ]);
    expect(entryAt(revealed, "Home.One")?.box).toEqual({ name: "One", same: "Wrap", as: "open" });
  });

  it("matches single-step Room.take with missedMoves and a held box", () => {
    const text = `Home: screen
  One: same as Other, as open
  Two: same as Other, as open
Other
  In: text, only in open
Wrap
  Inner: same as P0
P0: same as P1
P1
  In: text, only in open
  Go: text
Held
  Stay: text`;
    const other = { id: "o", name: "Other" } as const;
    const agent = { id: "a", name: "Agent", isAgent: true } as const;
    const setup = (): Room => {
      const room = new Room({ n: 0, text, beside: {} }, () => 1000);
      room.take(
        { id: "r1", page: "other", at: 0, changes: [{ do: "rename", box: "P0", name: "P0New" }] },
        other,
      );
      room.hold({ box: "Held", does: "carries" }, other, "other");
      return room;
    };
    const batch = setup();
    const single = setup();
    const changes: readonly Change[] = [
      show("Home.One", "Wrap"),
      { do: "remove", box: "Held" },
      show("Home.Two", "P0"),
      { do: "remove", box: "P1.In" },
      show("Home.One", "P0"),
      show("Home.Two", "Wrap"),
    ];
    const batchAns = batch.take({ id: "b1", page: "p1", at: 0, changes }, agent);
    const singleWrong: string[] = [];
    const singleChanges: Change[] = [];
    for (const [k, one] of changes.entries()) {
      const ans = single.take({ id: `s${k}`, page: "p1", at: 0, changes: [one] }, agent);
      singleWrong.push(...ans.wrong);
      singleChanges.push(...(ans.stroke?.changes ?? []));
    }
    expect(batchAns.wrong).toEqual(singleWrong);
    expect(batchAns.wrong).toHaveLength(1);
    expect(batchAns.stroke?.changes).toEqual(singleChanges);
    expect(isSame(batch.tree, single.tree)).toBe(true);
    expect(batch.since(1).flatMap((k) => k.did.map((d) => d.says))).toEqual(
      single.since(1).flatMap((k) => k.did.map((d) => d.says)),
    );
    expect(entryAt(batch.tree, "Home.One")?.box).toEqual({ name: "One", same: "P0New" });
    expect(entryAt(batch.tree, "Home.Two")?.box).toEqual({ name: "Two", same: "Wrap" });
    expect(entryAt(batch.tree, "Held")).toBeDefined();
  });
});
