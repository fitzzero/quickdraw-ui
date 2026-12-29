import { describe, expect, it } from "vitest";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import type { Beside, Sent, Start, Stroke, Who } from "#board/wire";
import type { Change } from "#bones/act";
import { isIn, join } from "#bones/address";
import type { Where } from "#bones/edit";
import { resolve } from "#bones/resolve";
import { writeText } from "#bones/text";
import { type Box, entries, type Entry, equal, type Facts, PLACES, type Tree } from "#bones/tree";

const LONG = process.env["BOARD_LONG"] === "1";
const CONVERGE_ROUNDS = LONG ? 400 : 25;
const RESTART_ROUNDS = LONG ? 200 : 20;
const OWNER_ROUNDS = LONG ? 400 : 80;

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

/** Code gives some rows a place. That's one throw for both, so every round is still the one that it was. */
const rowOrNot = (thrown: number): Facts => ({
  ...(thrown < 0.15 && { row: true }),
  ...(thrown < 0.05 && { placed: true }),
});
function randomFacts(d: Dice): Facts {
  return {
    ...(d.chance(0.3) && { wide: d.upTo(400) }),
    ...(d.chance(0.3) && { high: d.upTo(400) }),
    ...(d.chance(0.2) && { rest: true }),
    ...(d.chance(0.2) && { at: d.pick(PLACES) }),
    ...rowOrNot(d.next()),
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
    { length: d.upTo(5) },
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
    return { do: "remove", box: spot().path, ...(d.chance(0.5) && { ifEmpty: true as const }) };
  }
  const arrow =
    d.chance(0.5) && current.arrows.length > 0
      ? d.pick(current.arrows)
      : { from: spot().path, to: spot().path, does: "opens" };
  return { do: d.chance(0.6) ? "connect" : "disconnect", arrow };
}

function moveAndRemove(d: Dice, current: Tree): readonly Change[] | undefined {
  const inner = entries(current).filter(({ parent }) => parent !== undefined);
  const holders = inner.filter(({ box }) => box.kind === undefined);
  if (inner.length < 2 || holders.length === 0) {
    return undefined;
  }
  const [child, holder] = [d.pick(inner), d.pick(holders)];
  return child.path !== holder.path && !isIn(holder.path, child.path)
    ? [
        { do: "move", box: child.path, into: holder.path },
        { do: "remove", box: holder.path },
      ]
    : undefined;
}

const PEOPLE: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
  { id: "cleo", name: "Cleo", isAgent: true },
];

function randomBeside(d: Dice, page: Copy, k: number): Beside | undefined {
  if (!d.chance(0.25)) {
    return undefined;
  }
  if (d.chance(0.5) && page.shown.boxes.length > 0) {
    const top = d.pick(page.shown.boxes).name;
    return { places: { [top]: [d.upTo(900), d.upTo(900)] } };
  }
  const id = `n${k}_${d.upTo(3)}`;
  if (d.chance(0.5)) {
    return { notes: [{ id, says: d.chance(0.25) ? null : `Words ${id}`, at: [d.upTo(600), 20] }] };
  }
  const all = entries(page.shown);
  if (all.length === 0) {
    return undefined;
  }
  return { notes: [{ id, says: d.chance(0.25) ? null : `Note ${id}`, on: d.pick(all).path }] };
}

interface Stats {
  sentAll: number;
  late: number;
  again: number;
  restarts: number;
  deduped: number;
  heldRefusals: number;
}

type DownMessage =
  | { readonly stroke: Stroke }
  | { readonly ack: string; readonly n: number }
  | { readonly refused: string; readonly isTaken: boolean };

function runOneRound(d: Dice, fewNames: boolean, withRestarts: boolean, stats: Stats): void {
  const startTree = randomTree(d, 4);
  let room = new Room({ n: 0, text: writeText(startTree), beside: {} }, () => 0);
  const pages = PEOPLE.map((who) => new Copy(who.id, room.start()));
  const up: { readonly who: Who; readonly sent: Sent }[][] = pages.map(() => []);
  const down: DownMessage[][] = pages.map(() => []);

  const holdOrLeave = (): void => {
    const k = Math.floor(d.next() * pages.length);
    const page = pages[k] as Copy;
    const who = PEOPLE[k] as Who;
    const all = entries(page.shown);
    if (all.length === 0 || d.chance(0.35)) {
      room.leave(page.page);
    } else {
      room.hold(
        { box: d.pick(all).path, does: d.pick(["types", "carries"] as const) },
        who,
        page.page,
      );
    }
  };
  const draw = (): void => {
    const k = Math.floor(d.next() * pages.length);
    const page = pages[k] as Copy;
    if (d.chance(0.12)) {
      page.undo(d.chance(0.25));
      return;
    }
    const pair = d.chance(0.12) ? moveAndRemove(d, page.shown) : undefined;
    const list =
      pair ??
      (d.chance(0.15)
        ? []
        : Array.from({ length: d.upTo(3) }, () => randomChange(d, page.shown, fewNames)));
    const beside = randomBeside(d, page, k);
    if (list.length === 0 && !beside) {
      return;
    }
    page.make(list, beside);
    if (d.chance(0.2)) {
      page.undo(false);
    }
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
    const beforeN = room.n;
    const { stroke, isTaken = false, wrong } = room.take(item.sent, item.who);
    if (isTaken) {
      stats.again++;
    }
    if (!stroke && wrong.some((w) => w.includes("right now"))) {
      stats.heldRefusals++;
    }
    if (stroke) {
      if (stroke.n > beforeN) {
        for (const line of down) {
          line.push({ stroke });
        }
      } else {
        stats.deduped++;
        down[k]?.push({ ack: item.sent.id, n: stroke.n });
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
    } else if ("ack" in item) {
      pages[k]?.ack(item.ack, { n: item.n, wrong: [] });
    } else {
      pages[k]?.refused(item.refused, item.isTaken);
    }
  };
  const restartServer = (): void => {
    const saved = JSON.parse(JSON.stringify(room.start())) as Start;
    room = new Room(saved, () => 0);
    stats.restarts++;
    if (d.chance(0.25)) {
      return;
    }
    for (const [k, page] of pages.entries()) {
      down[k] = [];
      if (d.chance(0.5)) {
        up[k] = [];
      }
      const notice = page.open(JSON.parse(JSON.stringify(room.start())) as Start);
      expect(notice ?? "").not.toMatch(/went back|Too much has changed/);
      const retry = page.retry();
      if (retry) {
        up[k]?.push({ who: PEOPLE[k] as Who, sent: retry });
      }
    }
  };

  const active = [draw, draw, holdOrLeave, sendUp, serverTake, pageHear];
  const settle = [sendUp, serverTake, pageHear];
  for (let k = 0; k < 160; k++) {
    if (withRestarts && (k === 50 || k === 110 || d.chance(0.02))) {
      restartServer();
    } else {
      d.pick(active)();
    }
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
  const expectedPlaces = [...room.places.entries()].sort(([a], [b]) => a.localeCompare(b));
  const expectedNotes = [...room.notes.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const page of pages) {
    expect(page.mine).toEqual([]);
    expect(equal(page.shown, room.tree)).toBe(true);
    expect(writeText(page.shown)).toBe(expected);
    expect([...page.places.entries()].sort(([a], [b]) => a.localeCompare(b))).toEqual(
      expectedPlaces,
    );
    expect([...page.notes.entries()].sort(([a], [b]) => a.localeCompare(b))).toEqual(expectedNotes);
  }
}

function runDelayedRounds(
  seed: number,
  rounds: number,
  fewNames: boolean,
  withRestarts = false,
): Stats {
  const d = dice(seed);
  const stats: Stats = {
    sentAll: 0,
    late: 0,
    again: 0,
    restarts: 0,
    deduped: 0,
    heldRefusals: 0,
  };
  for (let round = 0; round < rounds; round++) {
    runOneRound(d, fewNames, withRestarts, stats);
  }
  return stats;
}

describe("three pages with random delays", () => {
  it("converges across delayed 3-page rounds for seed 1", () => {
    const stats = runDelayedRounds(1, CONVERGE_ROUNDS, false);
    expect(stats.sentAll).toBeGreaterThan(LONG ? 4000 : 200);
    expect(stats.late).toBeGreaterThan(LONG ? 2000 : 80);
    expect(stats.heldRefusals).toBeGreaterThan(0);
  }, 60_000);

  it("converges across delayed 3-page rounds for seed 2 when names constantly collide", () => {
    const stats = runDelayedRounds(2, CONVERGE_ROUNDS, true);
    expect(stats.sentAll).toBeGreaterThan(LONG ? 4000 : 200);
    expect(stats.late).toBeGreaterThan(LONG ? 2000 : 80);
    expect(stats.again).toBeGreaterThan(LONG ? 80 : 3);
    expect(stats.heldRefusals).toBeGreaterThan(0);
  }, 60_000);

  it("converges when the room stops at random moments and a new Room carries on from JSON Start", () => {
    for (const [seed, fewNames] of [
      [3, false],
      [4, true],
      // Here, somebody wants a name that a held box keeps.
      [23, false],
    ] as const) {
      const stats = runDelayedRounds(seed, RESTART_ROUNDS, fewNames, true);
      expect(stats.restarts).toBeGreaterThan(RESTART_ROUNDS * 2);
      expect(stats.deduped).toBeGreaterThan(0);
    }
  }, 60_000);
});

interface MarkedBox {
  readonly name: string;
  readonly parent: number;
  readonly wide: number | undefined;
  readonly path: string;
}

function collectMarked(tree: Tree): Map<number, MarkedBox> {
  const all = new Map<number, MarkedBox>();
  const walk = (list: readonly Box[], parent: number, prefix: string): void => {
    for (const box of list) {
      const mark = box.thick ?? -1;
      const path = prefix + box.name;
      all.set(mark, { name: box.name, parent, wide: box.wide, path });
      walk(box.inside ?? [], mark, `${path}.`);
    }
  };
  walk(tree.boxes, 0, "");
  return all;
}

function recordTouch(
  lastOwner: Map<string, string>,
  violations: Map<string, number>,
  page: string,
  isUndo: boolean,
  mark: number,
  what: string,
): void {
  const key = `${mark}/${what}`;
  const owner = lastOwner.get(key);
  if (isUndo && owner !== undefined && owner !== page) {
    violations.set(what, (violations.get(what) ?? 0) + 1);
  }
  lastOwner.set(key, page);
}

function watchOwnerStroke(
  lastOwner: Map<string, string>,
  violations: Map<string, number>,
  stroke: Stroke,
  before: Tree,
  after: Tree,
): void {
  const was = collectMarked(before);
  const is = collectMarked(after);
  const page = stroke.page;
  const isUndo = stroke.undoes !== undefined;
  for (const [mark, one] of was) {
    const current = is.get(mark);
    if (!current) {
      recordTouch(lastOwner, violations, page, isUndo, mark, "there");
      continue;
    }
    if (current.name !== one.name) {
      recordTouch(lastOwner, violations, page, isUndo, mark, "name");
    }
    if (current.parent !== one.parent) {
      recordTouch(lastOwner, violations, page, isUndo, mark, "parent");
    }
    if (current.wide !== one.wide) {
      recordTouch(lastOwner, violations, page, isUndo, mark, "wide");
    }
  }
  for (const mark of is.keys()) {
    if (!was.has(mark)) {
      recordTouch(lastOwner, violations, page, isUndo, mark, "there");
      for (const what of ["name", "parent", "wide"]) {
        if (!lastOwner.has(`${mark}/${what}`)) {
          lastOwner.set(`${mark}/${what}`, page);
        }
      }
    }
  }
}

function randomMarkedChange(d: Dice, page: Copy, nextMark: () => number): Change {
  const all = [...collectMarked(page.shown).values()];
  const inner = all.filter((one) => one.path !== "Home");
  const roll = inner.length === 0 ? 0 : d.next();
  const spot = roll < 0.45 || inner.length === 0 ? d.pick(all) : d.pick(inner);
  if (roll < 0.45) {
    return {
      do: "add",
      into: spot.path,
      box: {
        name: d.pick(["Box", "Box", "Text", "Row"]),
        thick: nextMark(),
        ...(d.chance(0.3) && { wide: 10 + Math.floor(d.next() * 90) }),
      },
    };
  }
  if (roll < 0.6) {
    return { do: "set", box: spot.path, facts: { wide: 100 + Math.floor(d.next() * 800) } };
  }
  if (roll < 0.75) {
    return { do: "rename", box: spot.path, name: d.pick(["Box", "Save", "Row"]) };
  }
  if (roll < 0.9) {
    return { do: "move", box: spot.path, into: d.pick(all).path };
  }
  return { do: "remove", box: spot.path, ...(d.chance(0.5) && { ifEmpty: true as const }) };
}

interface TrackedPin {
  readonly mark: number;
  readonly path: string;
  readonly at: number;
}

function recordPin(d: Dice, room: Room, pins: TrackedPin[]): void {
  if (pins.length >= 24) {
    return;
  }
  const marked = [...collectMarked(room.tree).entries()].filter(([mark]) => mark > 1);
  if (marked.length > 0) {
    const [mark, box] = d.pick(marked);
    pins.push({ mark, path: box.path, at: room.n });
  }
}

function checkPins(room: Room, pins: readonly TrackedPin[]): void {
  const finalMarked = collectMarked(room.tree);
  for (const pin of pins) {
    const spot = room.follow(pin.path, pin.at);
    expect("on" in spot ? spot.on : undefined).toBe(finalMarked.get(pin.mark)?.path);
  }
}

function randomMarkedStroke(d: Dice, page: Copy, nextMark: () => number): readonly Change[] {
  const pair = d.chance(0.15) ? moveAndRemove(d, page.shown) : undefined;
  return pair ?? [randomMarkedChange(d, page, nextMark)];
}

function runOwnerRounds(
  seed: number,
  rounds: number,
): { readonly undos: number; readonly violations: Record<string, number> } {
  const d = dice(seed);
  let marks = 1000;
  const nextMark = (): number => ++marks;
  let undos = 0;
  const violations = new Map<string, number>();

  for (let round = 0; round < rounds; round++) {
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844, 1 thick\n  Head: 2 thick\n  List: 3 thick\n",
        beside: {},
      },
      () => 0,
    );
    const pages = PEOPLE.map((who) => new Copy(who.id, room.start()));
    const up: Sent[][] = [[], [], []];
    const down: (
      | { readonly stroke: Stroke }
      | { readonly refused: string; readonly taken: boolean }
    )[][] = [[], [], []];
    const lastOwner = new Map<string, string>();
    const pins: TrackedPin[] = [];

    const send = (k: number): void => {
      const sent = pages[k]?.next();
      if (sent) {
        up[k]?.push(sent);
      }
    };
    const take = (k: number): void => {
      const sent = up[k]?.shift();
      const who = PEOPLE[k];
      if (!sent || !who) {
        return;
      }
      const before = room.tree;
      const { stroke, isTaken } = room.take(sent, who);
      if (stroke) {
        watchOwnerStroke(lastOwner, violations, stroke, before, room.tree);
        recordPin(d, room, pins);
        for (const line of down) {
          line.push({ stroke });
        }
      } else {
        down[k]?.push({ refused: sent.id, taken: isTaken === true });
      }
    };
    const hear = (k: number): void => {
      const item = down[k]?.shift();
      if (!item) {
        return;
      }
      if ("stroke" in item) {
        pages[k]?.hear(item.stroke);
      } else {
        pages[k]?.refused(item.refused, item.taken);
      }
    };
    const settle = (): void => {
      for (
        let i = 0;
        i < 4000 &&
        (pages.some((p) => p.mine.length > 0) ||
          up.some((line) => line.length > 0) ||
          down.some((line) => line.length > 0));
        i++
      ) {
        d.pick([send, take, hear])(Math.floor(d.next() * 3));
      }
    };

    for (let i = 0; i < 60; i++) {
      const k = Math.floor(d.next() * 3);
      const page = pages[k];
      const who = PEOPLE[k];
      if (page && who && d.chance(0.15)) {
        const inner = [...collectMarked(page.shown).values()].filter((one) => one.path !== "Home");
        if (inner.length === 0 || d.chance(0.35)) {
          room.leave(page.page);
        } else {
          room.hold({ box: d.pick(inner).path, does: "types" }, who, page.page);
        }
      } else if (page && d.chance(0.3)) {
        page.make(randomMarkedStroke(d, page, nextMark));
      } else {
        d.pick([send, take, hear])(k);
      }
    }
    settle();
    for (let i = 0; i < 9; i++) {
      const page = pages[i % 3];
      if (page?.undo().did) {
        undos++;
      }
      settle();
    }
    checkPins(room, pins);
  }

  return { undos, violations: Object.fromEntries(violations) };
}

describe("undo ownership across three pages", () => {
  it("never undoes a box presence, name, parent, or width that another page changed last", () => {
    for (const seed of [1, 2]) {
      const { undos, violations } = runOwnerRounds(seed, OWNER_ROUNDS);
      expect(violations).toEqual({});
      expect(undos).toBeGreaterThan(LONG ? 2000 : 400);
    }
  }, 60_000);
});
