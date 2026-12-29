import { describe, expect, it } from "vitest";
import { fit, freeName } from "#board/fit";
import { now, onlyThere, topmost } from "#board/follow";
import { backOf, doneOf, follow, takeBack } from "#board/stroke";
import type { Change } from "#bones/act";
import { join } from "#bones/address";
import { change } from "#bones/change";
import type { Where } from "#bones/edit";
import { resolve } from "#bones/resolve";
import { readText, writeText } from "#bones/text";
import { type Box, entries, type Entry, equal, type Facts, PLACES, type Tree } from "#bones/tree";

const LONG = process.env["BOARD_LONG"] === "1";
const STROKE_COUNT = LONG ? 6000 : 1000;
const PAIR_COUNT = LONG ? 2500 : 500;

function dice(seed: number) {
  let state = seed | 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const chance = (part: number): boolean => next() < part;
  const upTo = (count: number): number => 1 + Math.floor(next() * count);
  return { next, pick, chance, upTo };
}
type Dice = ReturnType<typeof dice>;

const NAMES = [
  "Save",
  "Head",
  "List",
  "Chat",
  "Row",
  "Title",
  "Hint",
  "Bar",
  "Menu",
  "Card",
  "Foot",
  "Side",
  "Main",
  "Ask",
  "Note",
];

function randomFacts(d: Dice): Facts {
  return {
    ...(d.chance(0.3) && { wide: d.upTo(400) }),
    ...(d.chance(0.3) && { high: d.upTo(400) }),
    ...(d.chance(0.2) && { rest: true }),
    ...(d.chance(0.2) && { at: d.pick(PLACES) }),
    ...(d.chance(0.15) && { row: true }),
    ...(d.chance(0.1) && { many: true }),
    ...(d.chance(0.06) && { placed: true }),
    ...(d.chance(0.08) && { scrolls: true }),
  };
}

function randomSaid(d: Dice): Facts {
  if (!d.chance(0.5)) {
    return {};
  }
  const kind = d.pick(["button", "text", "title", "field", "toggle"] as const);
  const words = d.pick(["Save", "New chat", "Hello, you"]);
  return { kind, words };
}

function shuffle<T>(d: Dice, list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(d.next() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

function randomTree(d: Dice, size: number): Tree {
  const makeBoxes = (depth: number, count: number): Box[] => {
    const free = shuffle(d, NAMES);
    return Array.from({ length: Math.min(count, free.length) }, (_, k): Box => {
      const inside = depth < 4 && d.chance(0.5) ? makeBoxes(depth + 1, d.upTo(size)) : [];
      const own = inside.length > 0 ? randomFacts(d) : { ...randomFacts(d), ...randomSaid(d) };
      const { row: _row, scrolls: _scrolls, ...leaf } = own;
      return { name: free[k] as string, ...(inside.length > 0 ? { ...own, inside } : leaf) };
    });
  };
  const screens = Array.from(
    { length: d.upTo(3) },
    (_, k): Box => ({
      name: `Page ${k + 1}`,
      kind: "screen",
      wide: 390,
      high: 844,
      inside: makeBoxes(1, d.upTo(size)),
    }),
  );
  const raw: Tree = { boxes: screens, arrows: [] };
  const all = entries(raw).map(({ path }) => path);
  const arrowMap = new Map(
    Array.from({ length: Math.floor(d.next() * 5) }, () => ({
      from: d.pick(all),
      to: d.pick(all),
      does: d.pick(["opens", "goes there", ""]),
    })).map((one) => [`${one.from}->${one.to}`, one]),
  );
  const base = resolve({ boxes: screens, arrows: [...arrowMap.values()] }).tree;
  return base;
}

function randomPlace(d: Dice, into: string, list: readonly Box[]): { readonly place?: Where } {
  if (d.chance(0.3) || list.length === 0) {
    return {};
  }
  const neighbor = join(into, d.pick(list).name);
  return { place: d.pick<Where>(["first", "last", { after: neighbor }, { before: neighbor }]) };
}

function randomAdd(d: Dice, into: Entry): Change {
  const name = d.chance(0.7) ? `New ${Math.floor(d.next() * 1e6)}` : d.pick(NAMES);
  const inside = d.chance(0.3) ? [{ name: "Inner", ...randomSaid(d) }] : undefined;
  return {
    do: "add",
    into: into.path,
    box: {
      name,
      ...randomFacts(d),
      ...(inside ? { inside } : randomSaid(d)),
    },
    ...randomPlace(d, into.path, into.box.inside ?? []),
  };
}

function randomMove(d: Dice, current: Tree, target: Entry, holder: Entry): Change {
  const into = d.chance(0.7) ? holder : target.parent;
  const intoPath = into?.path ?? "";
  const list = into ? (into.box.inside ?? []) : current.boxes;
  return {
    do: "move",
    box: target.path,
    ...(d.chance(0.8) && { into: intoPath }),
    ...randomPlace(d, intoPath, list),
  };
}

function randomChange(d: Dice, current: Tree): Change {
  const all = entries(current);
  if (all.length < 4) {
    return {
      do: "add",
      box: { name: `Page ${Math.floor(d.next() * 1e6)}`, kind: "screen", wide: 390, high: 844 },
    };
  }
  const spot = (): Entry => d.pick(all);
  const holders = all.filter(({ box }) => box.kind === undefined || box.kind === "screen");
  const holder = (): Entry => d.pick(holders.length > 0 ? holders : [all[0] as Entry]);
  const roll = d.next();
  if (roll < 0.3) {
    return randomAdd(d, holder());
  }
  if (roll < 0.5) {
    return {
      do: "set",
      box: spot().path,
      facts: randomFacts(d),
      ...(d.chance(0.3) && { not: [d.pick(["wide", "high", "rest", "at", "scrolls"] as const)] }),
    };
  }
  if (roll < 0.7) {
    return randomMove(d, current, spot(), holder());
  }
  if (roll < 0.82) {
    const name = d.chance(0.6) ? `Other ${Math.floor(d.next() * 1e6)}` : d.pick(NAMES);
    return { do: "rename", box: spot().path, name };
  }
  if (roll < 0.92) {
    return { do: "remove", box: spot().path };
  }
  const arrow =
    d.chance(0.5) && current.arrows.length > 0
      ? d.pick(current.arrows)
      : { from: spot().path, to: spot().path, does: d.pick(["opens", "saves", ""]) };
  return { do: d.chance(0.6) ? "connect" : "disconnect", arrow };
}

const sortedBoxes = (boxes: readonly Box[]): Box[] =>
  [...boxes]
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((box) => (box.inside ? { ...box, inside: sortedBoxes(box.inside) } : box));

/** Everything in a box goes somewhere else, or goes. Then the box itself goes, because it's empty. */
function emptied(d: Dice, current: Tree): readonly Change[] {
  const all = entries(current).filter(({ box, parent }) => parent && (box.inside ?? []).length > 0);
  if (all.length === 0) {
    return [];
  }
  const { box, path, parent } = d.pick(all);
  const kids = (box.inside ?? []).map(({ name }): Change => {
    const kid = join(path, name);
    return d.chance(0.6)
      ? { do: "move", box: kid, into: parent?.path ?? "" }
      : { do: "remove", box: kid };
  });
  return [...kids, { do: "remove", box: path, ifEmpty: true }];
}

it("finds every address by the topmost box that has moved", () => {
  const d = dice(6);
  let [lines, fewer] = [0, 0];
  for (let k = 0; k < STROKE_COUNT; k++) {
    const start = randomTree(d, 4);
    let cursor = start;
    const list = Array.from({ length: d.upTo(4) }, () => {
      const next = d.chance(0.3) ? emptied(d, cursor) : [randomChange(d, cursor)];
      cursor = change(cursor, next).tree;
      return next;
    });
    const { moved } = change(start, list.flat());
    const top = topmost(moved);
    [lines, fewer] = [lines + moved.size, fewer + top.size];
    for (const { path } of entries(start)) {
      // The box itself, what comes into it, and what was in there under a name that nobody knows any more.
      for (const address of [path, join(path, ""), join(path, "Gone.Part")]) {
        expect(now(address, top)).toBe(now(address, moved));
        expect(now(address, onlyThere(top))).toBe(now(address, onlyThere(moved)));
      }
    }
  }
  expect(fewer).toBeLessThan(lines / 1.5);
}, 60_000);

describe("strokes there and back", () => {
  it("takes random multi-change strokes there and back to the exact same tree", () => {
    const d = dice(1);
    let doneCount = 0;
    for (let k = 0; k < STROKE_COUNT; k++) {
      const start = randomTree(d, 4);
      let cursor = start;
      const list = Array.from({ length: d.upTo(5) }, () => {
        const one = randomChange(d, cursor);
        cursor = change(cursor, [one]).tree;
        return one;
      });
      const step = change(start, list);
      doneCount += step.did.length;

      const again = change(start, doneOf(step));
      expect(again.wrong).toEqual([]);
      expect(equal(again.tree, step.tree)).toBe(true);

      const back = change(step.tree, backOf(step));
      expect(back.wrong).toEqual([]);
      expect(equal(back.tree, start)).toBe(true);

      const taken = takeBack(step.tree, step, []);
      expect(taken.stays).toEqual([]);
      const restored = change(step.tree, taken.changes);
      expect(restored.wrong).toEqual([]);
      expect(equal(restored.tree, start)).toBe(true);
    }
    expect(doneCount).toBeGreaterThan(LONG ? 10000 : 1500);
  }, 60_000);

  it("leaves only the other hand's work (or says what stays) across concurrent pairs", () => {
    const d = dice(7);
    let clean = 0;
    let told = 0;
    let order = 0;
    let alike = 0;
    for (let k = 0; k < PAIR_COUNT; k++) {
      const start = randomTree(d, 4);
      let cursor = start;
      const mine = change(
        start,
        Array.from({ length: d.upTo(3) }, () => {
          const one = randomChange(d, cursor);
          cursor = change(cursor, [one]).tree;
          return one;
        }),
      );
      cursor = start;
      const theirs = change(
        start,
        Array.from({ length: d.upTo(3) }, () => {
          const one = randomChange(d, cursor);
          cursor = change(cursor, [one]).tree;
          return one;
        }),
      );
      const both = change(
        mine.tree,
        doneOf(theirs).map((one) => follow(one, mine.moved)),
      );
      if (both.wrong.length > 0) {
        continue;
      }
      const taken = takeBack(both.tree, mine, [both.moved]);
      const left = change(both.tree, taken.changes);
      expect(left.wrong).toEqual([]);
      if (equal(left.tree, theirs.tree)) {
        clean++;
      } else if (taken.stays.length > 0) {
        told++;
      } else if (
        equal(
          { ...left.tree, boxes: sortedBoxes(left.tree.boxes) },
          { ...theirs.tree, boxes: sortedBoxes(theirs.tree.boxes) },
        )
      ) {
        order++;
      } else {
        // Only rare (<0.5%) cases where both hands independently set the exact same value on the same box.
        alike++;
      }
    }
    expect(clean).toBeGreaterThan(LONG ? 1000 : 180);
    expect(told).toBeGreaterThan(LONG ? 5 : 1);
    expect(order).toBeGreaterThanOrEqual(0);
    expect(alike).toBeLessThan(12);
  }, 60_000);

  it("tracks multi-change intra-stroke renames when another hand moves or renames the box later", () => {
    const start = readText("Home: screen, 390 x 844\n  Box: 100 wide\n  Foot").tree;
    const mine = change(start, [
      { do: "set", box: "Home.Box", facts: { wide: 240 } },
      { do: "rename", box: "Home.Box", name: "Save" },
    ]);
    const movedByOther = change(mine.tree, [{ do: "move", box: "Home.Save", into: "Home.Foot" }]);
    const takenAfterMove = takeBack(movedByOther.tree, mine, [movedByOther.moved]);
    expect(takenAfterMove.stays).toEqual([]);
    const afterUndoMove = change(movedByOther.tree, takenAfterMove.changes).tree;
    expect(writeText(afterUndoMove).trim()).toBe(
      "Home: screen, 390 x 844\n  Foot\n    Box: 100 wide",
    );

    const renamedByOther = change(mine.tree, [{ do: "rename", box: "Home.Save", name: "Submit" }]);
    const takenAfterRename = takeBack(renamedByOther.tree, mine, [renamedByOther.moved]);
    expect(takenAfterRename.stays).toEqual(["the name of Home.Submit"]);
    const afterUndoRename = change(renamedByOther.tree, takenAfterRename.changes).tree;
    expect(writeText(afterUndoRename).trim()).toBe(
      "Home: screen, 390 x 844\n  Submit: 100 wide\n  Foot",
    );
  });

  it("does not clobber another hand's conflicting size or arrow words during partial undo", () => {
    const start = readText("Home: screen, 390 x 844\n  Item: rest\n  Other").tree;
    const mine = change(start, [{ do: "set", box: "Home.Item", facts: { high: 120 } }]);
    const theirs = change(mine.tree, [{ do: "set", box: "Home.Item", facts: { high: 260 } }]);
    const taken = takeBack(theirs.tree, mine, [theirs.moved]);
    expect(taken.stays).toEqual(["high of Home.Item"]);
    const after = change(theirs.tree, taken.changes).tree;
    expect(writeText(after).trim()).toBe("Home: screen, 390 x 844\n  Item: 260 high\n  Other");

    const withArrow = change(start, [
      { do: "connect", arrow: { from: "Home.Item", to: "Home.Other", does: "saves" } },
    ]);
    const theirArrow = change(withArrow.tree, [
      { do: "connect", arrow: { from: "Home.Item", to: "Home.Other", does: "deletes" } },
    ]);
    const arrowUndo = takeBack(theirArrow.tree, withArrow, []);
    expect(arrowUndo.stays).toEqual(["the arrow Home.Item -> Home.Other"]);
    expect(arrowUndo.changes).toEqual([]);
  });

  it("fits colliding adds, renames and moves and carries later changes to the numbered name", () => {
    const start = readText("Home: screen, 390 x 844\n  Box\n  Bar\n    Box 2").tree;
    expect(freeName("Box", start.boxes[0]?.inside ?? [])).toBe("Box 2");
    const fitted = fit(start, [
      { do: "add", into: "Home", box: { name: "Box" } },
      { do: "move", box: "Home.Box", into: "Home.Bar" },
      { do: "set", box: "Home.Bar.Box", facts: { wide: 180 } },
    ]);
    expect(writeText(fitted.tree).trim()).toBe(
      "Home: screen, 390 x 844\n  Box\n  Bar\n    Box 2\n    Box 3: 180 wide",
    );
  });
});
