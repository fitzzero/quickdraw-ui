import { describe, expect, it } from "vitest";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import type { Sent, Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import { join } from "#bones/address";
import type { Where } from "#bones/edit";
import { resolve } from "#bones/resolve";
import { writeText } from "#bones/text";
import { type Box, entries, type Entry, equal, type Facts, PLACES, type Tree } from "#bones/tree";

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
const COLLIDING = ["Box", "Text", "Row"];

function randomFacts(d: Dice): Facts {
  return {
    ...(d.chance(0.3) && { wide: d.upTo(400) }),
    ...(d.chance(0.3) && { high: d.upTo(400) }),
    ...(d.chance(0.2) && { rest: true }),
    ...(d.chance(0.2) && { at: d.pick(PLACES) }),
    ...(d.chance(0.15) && { row: true }),
    ...(d.chance(0.1) && { many: true }),
  };
}

function randomSaid(d: Dice): Facts {
  if (!d.chance(0.5)) {
    return {};
  }
  return {
    kind: d.pick(["button", "text", "title", "field"] as const),
    words: d.pick(["Save", "New chat", "Hello, you"]),
  };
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
      const { row: _row, ...leaf } = own;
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
  const all = entries({ boxes: screens, arrows: [] }).map(({ path }) => path);
  const arrowMap = new Map(
    Array.from({ length: Math.floor(d.next() * 5) }, () => ({
      from: d.pick(all),
      to: d.pick(all),
      does: d.pick(["opens", "goes there", ""]),
    })).map((one) => [`${one.from}->${one.to}`, one]),
  );
  return resolve({ boxes: screens, arrows: [...arrowMap.values()] }).tree;
}

function randomPlace(d: Dice, into: string, list: readonly Box[]): { readonly place?: Where } {
  if (d.chance(0.3) || list.length === 0) {
    return {};
  }
  const neighbor = join(into, d.pick(list).name);
  return { place: d.pick<Where>(["first", "last", { after: neighbor }, { before: neighbor }]) };
}

function randomAdd(d: Dice, into: Entry, fewNames: boolean): Change {
  const name = d.chance(fewNames ? 0 : 0.7)
    ? `New ${Math.floor(d.next() * 1e6)}`
    : d.pick(fewNames ? COLLIDING : NAMES);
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

function randomRename(d: Dice, box: string, fewNames: boolean): Change {
  const name = d.chance(fewNames ? 0.2 : 0.6)
    ? `Other ${Math.floor(d.next() * 1e6)}`
    : d.pick(fewNames ? ["Box", "Save", "Row"] : NAMES);
  return { do: "rename", box, name };
}

function randomChange(d: Dice, current: Tree, fewNames: boolean): Change {
  const all = entries(current);
  if (all.length < 4) {
    const name = fewNames ? "Page" : `Page ${Math.floor(d.next() * 1e6)}`;
    return { do: "add", box: { name, kind: "screen", wide: 390, high: 844 } };
  }
  const spot = (): Entry => d.pick(all);
  const holders = all.filter(({ box }) => box.kind === undefined || box.kind === "screen");
  const holder = (): Entry => d.pick(holders.length > 0 ? holders : [all[0] as Entry]);
  const roll = d.next();
  if (roll < 0.3) {
    return randomAdd(d, holder(), fewNames);
  }
  if (roll < 0.5) {
    return {
      do: "set",
      box: spot().path,
      facts: randomFacts(d),
      ...(d.chance(0.3) && { not: [d.pick(["wide", "high", "rest", "at"] as const)] }),
    };
  }
  if (roll < 0.7) {
    const into = holder();
    return {
      do: "move",
      box: spot().path,
      ...(d.chance(0.7) && { into: into.path }),
      ...randomPlace(d, into.path, into.box.inside ?? []),
    };
  }
  if (roll < 0.82) {
    return randomRename(d, spot().path, fewNames);
  }
  if (roll < 0.92) {
    return { do: "remove", box: spot().path };
  }
  const arrow =
    d.chance(0.5) && current.arrows.length > 0
      ? d.pick(current.arrows)
      : { from: spot().path, to: spot().path, does: "opens" };
  return { do: d.chance(0.6) ? "connect" : "disconnect", arrow };
}

const PEOPLE: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
  { id: "cleo", name: "Cleo", isAgent: true },
];

interface Stats {
  sentAll: number;
  late: number;
  again: number;
}

function runOneRound(d: Dice, fewNames: boolean, stats: Stats): void {
  const startTree = randomTree(d, 4);
  const room = new Room({ n: 0, text: writeText(startTree), beside: {} });
  const pages = PEOPLE.map((who) => new Copy(who.id, room.start()));
  const up: { readonly who: Who; readonly sent: Sent }[][] = pages.map(() => []);
  const down: (
    | { readonly stroke: Stroke }
    | { readonly refused: string; readonly isTaken: boolean }
  )[][] = pages.map(() => []);

  const draw = (): void => {
    const k = Math.floor(d.next() * pages.length);
    const page = pages[k] as Copy;
    if (d.chance(0.08)) {
      page.undo(d.chance(0.25));
      return;
    }
    const list = Array.from({ length: d.upTo(3) }, () => randomChange(d, page.shown, fewNames));
    page.make(list);
  };
  const sendUp = (): void => {
    const k = Math.floor(d.next() * pages.length);
    const page = pages[k] as Copy;
    const sent = page.next();
    if (!sent) {
      return;
    }
    stats.sentAll++;
    up[k]?.push({ who: PEOPLE[k] as Who, sent });
  };
  const serverTake = (): void => {
    const k = Math.floor(d.next() * pages.length);
    const item = up[k]?.shift();
    if (!item) {
      return;
    }
    if (room.n > item.sent.at) {
      stats.late++;
    }
    const { stroke, isTaken = false } = room.take(item.sent, item.who);
    if (isTaken) {
      stats.again++;
    }
    if (stroke) {
      for (const line of down) {
        line.push({ stroke });
      }
    } else {
      down[k]?.push({ refused: item.sent.id, isTaken });
    }
  };
  const pageHear = (): void => {
    const k = Math.floor(d.next() * pages.length);
    const item = down[k]?.shift();
    if (!item) {
      return;
    }
    if ("stroke" in item) {
      pages[k]?.hear(item.stroke);
    } else {
      pages[k]?.refused(item.refused, item.isTaken);
    }
  };

  const active = [draw, sendUp, serverTake, pageHear];
  const settle = [sendUp, serverTake, pageHear];
  for (let k = 0; k < 160; k++) {
    d.pick(active)();
  }
  for (
    let k = 0;
    k < 5000 &&
    (pages.some((page) => page.mine.length > 0) ||
      up.some((line) => line.length > 0) ||
      down.some((line) => line.length > 0));
    k++
  ) {
    d.pick(settle)();
  }

  const expected = writeText(room.tree);
  for (const page of pages) {
    expect(page.mine).toEqual([]);
    expect(equal(page.shown, room.tree)).toBe(true);
    expect(writeText(page.shown)).toBe(expected);
  }
}

function runDelayedRounds(seed: number, rounds: number, fewNames: boolean): Stats {
  const d = dice(seed);
  const stats: Stats = { sentAll: 0, late: 0, again: 0 };
  for (let round = 0; round < rounds; round++) {
    runOneRound(d, fewNames, stats);
  }
  return stats;
}

describe("three pages with random delays", () => {
  it("converges on all 400 rounds for seed 1", () => {
    const stats = runDelayedRounds(1, 400, false);
    expect(stats.sentAll).toBeGreaterThan(5000);
    expect(stats.late).toBeGreaterThan(2500);
  }, 20_000);

  it("converges on all 400 rounds for seed 2 when names constantly collide", () => {
    const stats = runDelayedRounds(2, 400, true);
    expect(stats.sentAll).toBeGreaterThan(5000);
    expect(stats.late).toBeGreaterThan(2500);
    expect(stats.again).toBeGreaterThan(200);
  }, 20_000);
});
