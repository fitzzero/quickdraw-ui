// What an agent does, from its hand and its strokes, and for how long that's true.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import type { Hand, Who } from "#board/wire";
import { Busy } from "#web/board/busy";

const [CLAUDE, OTHER]: readonly [Who, Who] = [
  { id: "ada", name: "Claude", isAgent: true },
  { id: "ben", name: "Gemini", isAgent: true },
];
const page = (name: string): Change => ({ do: "add", box: { name, kind: "screen" } });
let heard = 0;
const newBusy = (): Busy =>
  new Busy(() => {
    heard += 1;
  });
const draws = (busy: Busy, by: Who, ...names: readonly string[]): void =>
  busy.drew({ n: 1, id: "1", page: "agent", by, changes: names.map(page) });
const says = (busy: Busy, who = CLAUDE): string => busy.of(who) ?? "";

beforeEach(() => {
  heard = 0;
  vi.stubGlobal("window", globalThis);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("says what a hand does, and nothing while it waits or is gone", () => {
  const busy = newBusy();
  const all: readonly (readonly [Hand, string])[] = [
    [{ does: "thinks" }, "is thinking"],
    [{ does: "looks", box: "Hoard.Dragon" }, "is looking at Dragon"],
    // That's no news about anybody.
    [{ does: "looks" }, ""],
    [{ does: "thinks" }, "is thinking"],
    [{ does: "waits" }, ""],
    [{ does: "thinks" }, "is thinking"],
    [{}, ""],
  ];
  for (const [hand, wanted] of all) {
    busy.hear(CLAUDE, hand);
    expect(says(busy)).toBe(wanted);
  }
  expect(heard).toBe(all.length);
  // A person has a pointer, and that's enough.
  busy.hear({ id: "ada", name: "Ada" }, { does: "thinks" });
  expect(says(busy, { id: "ada", name: "Ada" })).toBe("");
  // The same again is nothing new.
  busy.hear(CLAUDE, { does: "thinks" });
  busy.hear(CLAUDE, { does: "thinks" });
  expect(heard).toBe(all.length + 1);
});
it("says for a moment what it draws, and then what its hand does", () => {
  const busy = newBusy();
  busy.hear(CLAUDE, { does: "thinks" });
  draws(busy, CLAUDE, "Magic");
  expect(says(busy)).toBe("is drawing Magic");
  vi.advanceTimersByTime(2000);
  draws(busy, CLAUDE, "Raid", "Shop");
  // Its hand can say something meanwhile.
  busy.hear(CLAUDE, { does: "looks", box: "Raid.Troll" });
  expect(says(busy)).toBe("is drawing Raid and Shop");
  vi.advanceTimersByTime(3000);
  expect(says(busy)).toBe("is looking at Troll");
  draws(busy, CLAUDE, "One", "Two", "Three");
  expect(says(busy)).toBe("is drawing 3 pages");
  expect(says(busy, OTHER)).toBe("");
  // When it goes, it draws nothing any more either.
  busy.hear(CLAUDE, {});
  expect(says(busy)).toBe("");
});
it("forgets who has been quiet for long", () => {
  const busy = newBusy();
  busy.hear(CLAUDE, { does: "thinks" });
  vi.advanceTimersByTime(100_000);
  busy.hear(CLAUDE, { does: "thinks" });
  vi.advanceTimersByTime(100_000);
  expect(says(busy)).toBe("is thinking");
  vi.advanceTimersByTime(100_000);
  expect(says(busy)).toBe("");
});
it("thinks as soon as somebody has asked it something, until it has answered", () => {
  const busy = newBusy();
  busy.hear(CLAUDE, { does: "looks", box: "Hoard.Dragon" });
  busy.ask(CLAUDE);
  // What it was looking at before that is over.
  expect(says(busy)).toBe("is thinking");
  draws(busy, CLAUDE, "Hoard");
  expect(says(busy)).toBe("is drawing Hoard");
  busy.answer(CLAUDE);
  expect(says(busy)).toBe("");
  busy.ask(CLAUDE);
  busy.hear(CLAUDE, { does: "looks", box: "Hoard.Coins" });
  expect(says(busy)).toBe("is looking at Coins");
  busy.hear(CLAUDE, { does: "waits" });
  expect(says(busy)).toBe("is thinking");
  // Perhaps nobody has heard it.
  vi.advanceTimersByTime(60_000);
  expect(says(busy)).toBe("");
  // Once its hand says so, that also says when it's over.
  busy.ask(CLAUDE);
  busy.hear(CLAUDE, { does: "thinks" });
  busy.hear(CLAUDE, { does: "waits" });
  expect(says(busy)).toBe("");
});
