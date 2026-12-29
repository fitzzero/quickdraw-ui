// What an open board takes in memory, and that nobody loses anything when its oldest strokes let go of the drawing before them.
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { entries } from "#bones/tree";
import { Copy } from "#board/copy";
import { KEEP, Room } from "#board/room";
import { clone } from "#board/shaky";
import type { Sent, Who } from "#board/wire";

vi.setConfig({ testTimeout: 60_000 });

const ada: Who = { id: "ada", name: "Ada" };
const ben: Who = { id: "ben", name: "Ben" };
const helper: Who = { id: "helper", name: "Helper", isAgent: true };

const COUNT = 2000;
const rows = (count: number): readonly string[] =>
  Array.from({ length: count }, (_, k) => `  Row ${k}: button "Save ${k}"`);
const large = (count = COUNT): Room =>
  new Room({ n: 0, text: ["Home: screen", ...rows(count), ""].join("\n"), beside: {} }, () => 0);
function draw(room: Room, page: string, who: Who, changes: readonly Change[], undoes?: string) {
  const sent = { id: `${page}${room.n}`, page, at: room.n, changes, ...(undoes && { undoes }) };
  const { stroke, wrong } = room.take(clone(sent), who);
  expect(wrong).toEqual([]);
  return stroke;
}
/** Somebody else goes on for so many strokes, each on another row. */
function goOn(room: Room, strokes: number): void {
  for (let k = 0; k < strokes; k++) {
    const box = `Home.Row ${COUNT - 10 - (room.n % 1000)}`;
    draw(room, "b", ben, [{ do: "set", box, facts: { words: `Now ${room.n}` } }]);
  }
}
const withDrawing = (room: Room): number => room.since(0).filter(({ before }) => before).length;

describe("an open board with 2,000 boxes and 400 strokes", () => {
  it("keeps the drawing before each stroke, as long as all of them take less than its limit", () => {
    const room = large();
    const before = room.weight;
    goOn(room, KEEP + 10);
    expect(withDrawing(room)).toBe(KEEP);
    expect(room.weight - before).toBeLessThan(room.memory);
    // With another limit, the oldest ones let go of it. It counts from the next stroke on.
    room.memory = 1_000_000;
    goOn(room, 1);
    expect(withDrawing(room)).toBeGreaterThan(20);
    expect(withDrawing(room)).toBeLessThan(80);
    // What the strokes say themselves comes on top.
    expect(room.weight - before).toBeLessThan(room.memory + 3000 * KEEP);
    room.memory = 0;
    goOn(room, 1);
    expect(withDrawing(room)).toBe(5);
    const { n } = room;
    const known = [n, n - 1, n - 5, n - 6, n - KEEP].map((at) => room.treeAt(at) !== undefined);
    expect(known).toEqual([true, true, true, false, false]);
    expect(room.treeAt(n - 1)).not.toBe(room.tree);
    // And of nothing else.
    expect(room.since(0)).toHaveLength(KEEP);
    for (const { stroke, did } of room.since(0)) {
      expect(did[0]?.says).toContain(`"Now ${stroke.n - 1}"`);
    }
  });

  it("lets a page come back that was away for 390 of them, with all that somebody has drawn on it", () => {
    // It has room for one more box.
    const room = large(COUNT - 2);
    room.memory = 0;
    goOn(room, 5);
    const page = new Copy("a", clone(room.start()));
    const { runs } = room.start();
    for (const change of [
      { do: "set", box: "Home.Row 1", facts: { words: "Mine" } },
      { do: "add", into: "Home.Row 2", box: { name: "New" } },
      { do: "rename", box: "Home.Row 3", name: "Other" },
    ] as const) {
      expect(page.make([change]).wrong).toEqual([]);
    }
    draw(room, "b", ben, [{ do: "rename", box: "Home", name: "Start" }]);
    draw(room, "b", ben, [{ do: "rename", box: "Start.Row 2", name: "Second" }]);
    draw(room, "b", ben, [{ do: "rename", box: "Start", name: "Home" }]);
    goOn(room, 387);
    expect(room.start()).toMatchObject({ runs, since: 0 });
    expect(page.open(clone(room.start()))).toBeUndefined();
    for (let sent = page.next(); sent; sent = page.next()) {
      const { stroke, wrong } = room.take(clone(sent as Sent), ada);
      expect(wrong).toEqual([]);
      page.hear(clone(stroke ?? expect.fail()));
      page.ack(sent.id, { n: stroke?.n, wrong });
    }
    expect(page.mine).toEqual([]);
    expect(entryAt(room.tree, "Home.Row 1")?.box.words).toBe("Mine");
    expect(entryAt(room.tree, "Home.Second.New")).toBeDefined();
    expect(entryAt(room.tree, "Home.Other")).toBeDefined();
  });

  it.each([
    ["a person", "a", ada],
    ["an agent", "helper", helper],
  ])("lets %s take back one of the first ones", (_, page, who) => {
    // This page has more boxes than a page can get today, and gets all of them back.
    const room = large(COUNT + 5);
    const { tree } = room;
    room.memory = 0;
    const gone = Array.from(
      { length: 100 },
      (__, k): Change => ({ do: "remove", box: `Home.Row ${k}` }),
    );
    const first = draw(room, page, who, gone);
    goOn(room, 390);
    expect(entries(room.tree)).toHaveLength(entries(tree).length - 100);
    const plan = room.undo(page);
    draw(room, page, who, plan?.changes ?? [], first?.id);
    expect(entries(room.tree).map(({ path }) => path)).toEqual(
      entries(tree).map(({ path }) => path),
    );
  });
});

it("says about what it takes, also when somebody looks at all old drawings", () => {
  setFlagsFromString("--expose-gc");
  const collect = runInNewContext("gc") as () => void;
  const taken = (): number => {
    for (let k = 0; k < 4; k++) {
      collect();
    }
    return process.memoryUsage().heapUsed;
  };
  const before = taken();
  const room = large();
  for (let k = 0; k < KEEP; k++) {
    goOn(room, 1);
    entries(room.treeAt(Math.max(0, room.n - 100)) ?? expect.fail());
  }
  const takes = taken() - before;
  expect(room.weight / takes).toBeGreaterThan(0.5);
  expect(room.weight / takes).toBeLessThan(2);
});
