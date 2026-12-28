// What is new to somebody, now and at their next visit.
import { expect, it } from "vitest";
import { Reads, waits } from "#board/reads";
import type { Thread, Word } from "#board/wire";

const by = { id: "ada", name: "Ada" };
function thread(id: string, count: number, asks = false): Thread {
  const last: Word = {
    ...{ id: `${id}${count}`, thread: id, by, says: "Hm", pins: [], when: 1 },
    ...(asks && { asks }),
  };
  return { id, title: id, by, pins: [], count, last };
}
it("begins with nothing new but a question that waits", () => {
  const reads = new Reads(null, () => undefined);
  const [old, asked] = [thread("a", 5), thread("b", 3, true)];
  reads.hear([old, asked]);
  expect([reads.newIn(old), reads.newIn(asked)]).toEqual([0, 1]);
  // From now on, everything is new.
  reads.hear([thread("c", 2), thread("a", 7)]);
  expect([reads.newIn(thread("c", 2)), reads.newIn(thread("a", 7))]).toEqual([2, 2]);
});
it("remembers it until the next visit", () => {
  let kept = "";
  const keep = (now: string): void => {
    kept = now;
  };
  const reads = new Reads(null, keep);
  reads.hear([thread("a", 5), thread("b", 1)]);
  reads.read(thread("a", 5));
  expect(kept).toBe("");
  reads.hear([thread("a", 6), thread("b", 1)]);
  reads.read(thread("a", 6));
  const later = new Reads(kept, keep);
  const now = [thread("a", 8), thread("b", 1), thread("d", 3)];
  later.hear(now);
  expect(now.map((one) => later.newIn(one))).toEqual([2, 0, 3]);
});
it.each(["", "{", "7", '{"a":1}', '[["a","b"],[1,2],null]'])("doesn't mind %j", (kept) => {
  const reads = new Reads(kept, () => undefined);
  reads.hear([thread("a", 5)]);
  expect(reads.newIn(thread("a", 5))).toBe(0);
});
it("waits for an answer until somebody says something, or it's done", () => {
  expect(waits(thread("a", 1, true))).toBe(true);
  expect(waits(thread("a", 1))).toBe(false);
  expect(waits({ ...thread("a", 1, true), isDone: true })).toBe(false);
});
