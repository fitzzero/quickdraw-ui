// How long one sees the arrows that somebody else has just drawn.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import type { Who } from "#board/wire";
import { Fresh } from "#web/board/fresh";

const ADA: Who = { id: "ada", name: "Ada" };
const AGENT: Who = { ...ADA, isAgent: true };
const BEN: Who = { id: "ben", name: "Ben" };
const connect = (from: string, to: string): Change => ({
  ...{ do: "connect", arrow: { from, to, does: "opens" } },
});
const move: Change = { do: "set", box: "Home", facts: { high: 900 } };

let wakes = 0;
let fresh: Fresh;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  wakes = 0;
  fresh = new Fresh(() => wakes++);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shows them for eight seconds, and then they fade out", () => {
  fresh.drew({ by: AGENT, changes: [connect("Home", "Chat"), connect("Chat", "Done")] });
  expect(wakes).toBe(1);
  expect(
    ["Home -> Chat", "Chat -> Done", "Done -> Home"].map((name) => fresh.shareOf(name)),
  ).toEqual([1, 1, 0]);
  // They don't change until then, so nobody needs another picture.
  expect(fresh.step(16)).toBe(false);
  vi.advanceTimersByTime(7999);
  expect(wakes).toBe(1);
  vi.advanceTimersByTime(1);
  expect(wakes).toBe(2);
  expect(fresh.step(100)).toBe(true);
  expect(fresh.shareOf("Home -> Chat")).toBeCloseTo(2 / 3);
  expect(fresh.step(200)).toBe(false);
  expect(fresh.shareOf("Home -> Chat")).toBe(0);
});

it("lets them go with the next stroke of the same person, and not with that of anybody else", () => {
  fresh.drew({ by: AGENT, changes: [connect("Home", "Chat")] });
  // A person and their agent are two.
  fresh.drew({ by: ADA, changes: [move] });
  fresh.drew({ by: BEN, changes: [connect("Chat", "Done")] });
  expect(fresh.step(1000)).toBe(false);
  expect(fresh.shareOf("Home -> Chat")).toBe(1);
  fresh.drew({ by: AGENT, changes: [move] });
  // Whoever wants no motion gets every step at once.
  expect(fresh.step(Number.POSITIVE_INFINITY)).toBe(false);
  expect(fresh.shareOf("Home -> Chat")).toBe(0);
  expect(fresh.shareOf("Chat -> Done")).toBe(1);
});

it("stays with an arrow whose page gets another name, and forgets the time with the board", () => {
  fresh.drew({ by: BEN, changes: [connect("Home.Save", "Chat")] });
  fresh.follow((path) => path.replace(/^Home/, "Start"));
  expect(fresh.shareOf("Start.Save -> Chat")).toBe(1);
  expect(fresh.shareOf("Home.Save -> Chat")).toBe(0);
  fresh.close();
  expect(vi.getTimerCount()).toBe(0);
});
