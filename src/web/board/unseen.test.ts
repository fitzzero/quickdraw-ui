// What somebody else has drawn in a state that one doesn't look at.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Who } from "#board/wire";
import type { Change } from "#bones/act";
import { surfaceWith } from "#web/board/fixture";
import type { Surface } from "#web/board/surface";
import { Unseen } from "#web/board/unseen";

const AGENT: Who = { id: "agent", name: "An agent", isAgent: true };
const LIST = `Page: screen, 390 x 844
  List: rest
    Row: 60 high, only in filled
    Gray: 60 high, only in loading
`;
const hint = (name = "Hint", onlyIn = "empty"): Change => ({
  ...{ do: "add", into: "Page.List", box: { name, kind: "text", onlyIn } },
});

let surface: Surface;
let unseen: Unseen;
/** They have drawn it, and it's on this board as well. */
function drew(...changes: readonly Change[]): void {
  surface.make(changes);
  unseen.drew({ by: AGENT, changes });
}
/** Which words are lit, and how much of each one sees. */
const lit = (): readonly (readonly [string, string | undefined, number])[] =>
  surface.news().map(({ path, to, share }) => [path, to, share]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  surface = surfaceWith(LIST);
  unseen = new Unseen(surface, () => 7);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("lights up the word for three seconds, and then it fades out", () => {
  drew(hint());
  expect(lit()).toEqual([["Page.List", "empty", 1]]);
  expect(surface.news()[0]?.color).toBe(7);
  // It doesn't change until then, so nobody needs another picture.
  vi.advanceTimersByTime(2999);
  expect(unseen.step(2999)).toBe(false);
  vi.advanceTimersByTime(1);
  expect(unseen.step(100)).toBe(true);
  expect(lit()).toEqual([["Page.List", "empty", 0.75]]);
  expect(unseen.step(300)).toBe(false);
  expect(lit()).toEqual([]);
});

it("says nothing about what one sees anyway", () => {
  drew(hint("Row 2", "filled"), { do: "set", box: "Page.List", facts: { scrolls: true } });
  expect(lit()).toEqual([]);
  surface.choose("Page.List", "empty");
  drew(hint());
  expect(lit()).toEqual([]);
});

it("lights up one word once, however much comes there, and goes along with its box", () => {
  drew(hint());
  vi.advanceTimersByTime(2000);
  // It begins anew with whatever is newer.
  drew(
    hint("Second"),
    { do: "rename", box: "Page.List.Second", name: "Tip" },
    hint("Third", "loading"),
  );
  unseen.follow((path) => path.replace("Page.List", "Page.Chats"));
  expect(lit()).toEqual([
    ["Page.Chats", "empty", 1],
    ["Page.Chats", "loading", 1],
  ]);
  vi.advanceTimersByTime(2000);
  expect(unseen.step(16)).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(unseen.step(16)).toBe(true);
});
