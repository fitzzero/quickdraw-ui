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
const says = ({ now }: Busy): string =>
  now.map(({ who, does }) => `${who.name} ${does}`).join(", ");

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
    [{ does: "thinks" }, "Claude is thinking"],
    [{ does: "looks", box: "Hoard.Dragon" }, "Claude is looking at Dragon"],
    [{ does: "looks" }, "Claude is looking at the board"],
    [{ does: "waits" }, ""],
    [{ does: "thinks" }, "Claude is thinking"],
    [{}, ""],
  ];
  for (const [hand, wanted] of all) {
    busy.hear(CLAUDE, hand);
    expect(says(busy)).toBe(wanted);
  }
  // A person has a pointer, and that's enough.
  busy.hear({ id: "ada", name: "Ada" }, { does: "thinks" });
  expect(says(busy)).toBe("");
  expect(heard).toBe(all.length);
});
it("says for a moment what it draws, and then what its hand does", () => {
  const busy = newBusy();
  busy.hear(CLAUDE, { does: "thinks" });
  draws(busy, CLAUDE, "Magic");
  expect(says(busy)).toBe("Claude is drawing Magic");
  vi.advanceTimersByTime(2000);
  draws(busy, CLAUDE, "Raid", "Shop");
  // Its hand can say something meanwhile.
  busy.hear(CLAUDE, { does: "looks", box: "Raid.Troll" });
  expect(says(busy)).toBe("Claude is drawing Raid and Shop");
  vi.advanceTimersByTime(3000);
  expect(says(busy)).toBe("Claude is looking at Troll");
  draws(busy, CLAUDE, "One", "Two", "Three");
  expect(says(busy)).toBe("Claude is drawing 3 pages");
  // When it goes, it draws nothing any more either.
  busy.hear(CLAUDE, {});
  expect(says(busy)).toBe("");
});
it("has the last one first, and forgets who has been quiet for long", () => {
  const busy = newBusy();
  busy.hear(CLAUDE, { does: "thinks" });
  busy.hear(OTHER, { does: "thinks" });
  expect(says(busy)).toBe("Gemini is thinking, Claude is thinking");
  vi.advanceTimersByTime(100_000);
  busy.hear(CLAUDE, { does: "thinks" });
  vi.advanceTimersByTime(100_000);
  expect(says(busy)).toBe("Claude is thinking");
  vi.advanceTimersByTime(100_000);
  expect(says(busy)).toBe("");
});
