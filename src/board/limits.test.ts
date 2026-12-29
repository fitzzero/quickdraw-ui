// How large a board can get. What it costs to show one is known before anybody does, so nobody's window stops at it.
import { describe, expect, it } from "vitest";
import type { Change } from "#bones/act";
import type { Box } from "#bones/tree";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import { alone, type Start } from "#board/wire";

const ada = { id: "ada", name: "Ada" };
const roomOf = (text = ""): Room => new Room({ n: 0, text, beside: {} }, () => 0);
let count = 0;
const take = (room: Room, ...changes: readonly Change[]) =>
  room.take({ id: `s${count++}`, page: "a", at: room.n, changes }, ada);
const add = (box: Box, into?: string): Change => ({ do: "add", box, ...(into && { into }) });
const showing = (part: string, times: number): readonly Box[] =>
  Array.from({ length: times }, (_, k) => ({ name: `Show ${k}`, same: part }));

/** Parts that each show the one before them eight times. So these are 9 boxes, 73, 585 and 4,681. */
const EIGHTS = ["Four", "Three", "Two", "One"]
  .map((name, k, all) => add({ name, inside: showing(all[k + 1] ?? "Leaf", 8) }))
  .reverse();
const LEAF = add({ name: "Leaf", kind: "text", words: "x" });
const TOO_MANY = "with all that its parts repeat";

describe("a page counts with its parts written out", () => {
  it("and one that would show more than 10,000 boxes is refused as a whole", () => {
    const room = roomOf();
    expect(take(room, LEAF, ...EIGHTS).wrong).toEqual([]);
    const home = add({ name: "Home", kind: "screen", inside: showing("Four", 8) });
    const { wrong, ...answer } = take(room, home);
    expect(answer).toEqual({});
    expect(wrong).toEqual([`Home would show more than 10,000 boxes, ${TOO_MANY}`]);
    expect(room.start().text).not.toContain("Home");
    // A page says so itself, before it asks anybody.
    const copy = new Copy("b", room.start());
    expect(copy.make([home]).wrong).toEqual([{ line: 1, what: wrong[0] }]);
    expect(copy.next()).toBeUndefined();
    // Twice is still fine, and so is a part of its own.
    expect(take(room, add({ name: "Home", inside: showing("Four", 2) })).wrong).toEqual([]);
    // It also counts when somebody makes the smallest part larger, and none of its pages.
    const more = add({ name: "More", inside: [{ name: "And more" }] }, "One");
    expect(take(room, more).wrong).toEqual(wrong);
    expect(take(room, add({ name: "Much", inside: [{ name: "More" }] }, "Home")).wrong).toEqual([]);
  });

  it("and so do all pages together", () => {
    const room = roomOf();
    take(room, LEAF, ...EIGHTS);
    const page = (k: number): Change =>
      add({ name: `Page ${k}`, kind: "screen", inside: showing("Four", 2) });
    // Ten of them show 9,363 boxes each. Together with the parts, that's 98,979.
    expect(take(room, ...Array.from({ length: 10 }, (_, k) => page(k))).wrong).toEqual([]);
    expect(take(room, page(10)).wrong).toEqual([
      `This board would show more than 100,000 boxes, ${TOO_MANY}`,
    ]);
    expect(take(room, add({ name: "Small", kind: "screen" })).wrong).toEqual([]);
  });

  it("and it's no deeper than any drawing, however many parts show another one", () => {
    const room = roomOf("Part 0: 40 wide\n");
    const chain = (from: number, to: number): readonly Change[] =>
      Array.from({ length: to - from }, (_, k) =>
        add({ name: `Part ${from + k}`, same: `Part ${from + k - 1}` }),
      );
    expect(take(room, ...chain(1, 100)).wrong).toEqual([]);
    expect(take(room, ...chain(100, 101)).wrong).toEqual([
      `Part 100 would be more than 100 levels deep, ${TOO_MANY}`,
    ]);
  });
});

it("lets a page stay that is too large already, and get smaller, but never larger", () => {
  // As somebody could have stored it before there was such a limit.
  const parts = ['Leaf: text "x"', "Three: 40 wide"].join("\n");
  const start: Start = roomOf(parts).start();
  const shows = (part: string, times: number): string =>
    Array.from({ length: times }, (_, k) => `  Show ${k}: same as ${part}\n`).join("");
  const text = `${start.text}One\n${shows("Leaf", 120)}Two\n${shows("One", 100)}Old: screen\n${shows("Two", 1)}Home: screen\n`;
  const room = roomOf(text);
  expect(room.wrong).toEqual([]);
  expect(take(room, add({ name: "New" }, "Home")).wrong).toEqual([]);
  expect(take(room, { do: "rename", box: "Old", name: "Older" }).wrong).toEqual([]);
  expect(take(room, add({ name: "New" }, "Older")).wrong[0]).toContain(TOO_MANY);
  expect(take(room, add({ name: "New" }, "One")).wrong[0]).toContain(TOO_MANY);
  expect(take(room, { do: "remove", box: "Two.Show 7" }).wrong).toEqual([]);
  expect(take(room, { do: "remove", box: "Older.Show 0" }).wrong).toEqual([]);
});

describe("a stroke that takes too long", () => {
  /** With each look at this clock, ten milliseconds have gone by. */
  function slow(): { readonly now: () => number; readonly time: () => number } {
    let time = 0;
    return { now: () => (time += 10), time: () => time };
  }
  const start: Start = { n: 0, text: "Home: screen\n", beside: {} };
  const many = Array.from({ length: 50 }, (_, k) => add({ name: `Box ${k}` }, "Home"));

  it("is refused as a whole, and nobody waits for the rest of it", () => {
    const { now, time } = slow();
    const room = new Room(start, now);
    room.patience = 100;
    const before = room.tree;
    const sent = { id: "much", page: "a", at: 0, changes: many };
    // An agent's lines each are a thing of their own. But these belong together, too.
    const answer = room.take(sent, { ...ada, isAgent: true });
    expect(answer).toEqual({
      wrong: ["That's too much in one go, so nothing of it is done. Do it in parts."],
    });
    expect([room.tree, room.n]).toEqual([before, 0]);
    // It has stopped there, and doesn't begin again when the same stroke comes once more.
    expect(time()).toBeLessThan(200);
    const was = time();
    expect(room.take(sent, ada, 0)).toBe(answer);
    expect(time()).toBe(was);
    expect(take(room, ...many.slice(0, 5)).wrong).toEqual([]);
    expect(room.start().text).toContain("Box 4");
  });

  it("is no matter where nobody else waits for an answer", async () => {
    const wire = alone(start, slow().now);
    const { n } = await wire.send({ id: "much", page: wire.page, at: 0, changes: many });
    expect(n).toBe(1);
  });
});
