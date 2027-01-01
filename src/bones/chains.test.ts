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
import { readText, writeText } from "#bones/text";
import { type Box, entries, type Entry, type Facts, isSame, type Tree } from "#bones/tree";
import { Dice } from "#board/robot";

vi.setConfig({ testTimeout: 60_000 });

const some = <T>(count: number, one: (k: number) => T): readonly T[] =>
  Array.from({ length: count }, (_, k) => one(k));

/** So long nobody waits, also on a busy machine. When each change goes through the whole chain again, it's twice as much and more. */
const MOMENT = 2000;
const COUNT = 600;
const LAST = `P${COUNT - 1}\n  End: text "x", only in open`;
const HOLDS = [...some(COUNT - 1, (k) => `P${k}\n  Next: same as P${k + 1}`), LAST];
const IS = [...some(COUNT - 1, (k) => `P${k}: same as P${k + 1}`), LAST];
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
});
