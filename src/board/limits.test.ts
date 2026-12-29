// How large a board can get. What it costs to show one is known before anybody does, so nobody's window stops at it.
import { describe, expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { onPage } from "#bones/on-page";
import type { Box, Facts } from "#bones/tree";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import { movedSaid } from "#board/room-follow";
import { AWAY_TOO_LONG } from "#board/sync";
import { alone, type Beside, type Note, type Start } from "#board/wire";

const ada = { id: "ada", name: "Ada" };
/** As many letters as one remark can have. */
const TEN = "x".repeat(10_000);
const roomOf = (text = ""): Room => new Room({ n: 0, text, beside: {} }, () => 0);
let count = 0;
const send = (room: Room, changes: readonly Change[], beside: Beside = {}) =>
  room.take({ id: `s${count++}`, page: "a", at: room.n, changes, beside }, ada);
const take = (room: Room, ...changes: readonly Change[]) => send(room, changes);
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

describe("the 500,000 letters of a board", () => {
  const FULL = "This board has 500,000 letters, and that's as many as a board can hold";
  const some = <T>(times: number, one: (k: number) => T): readonly T[] =>
    Array.from({ length: times }, (_, k) => one(k));
  /** Names of 120 letters each, and one box in the other. */
  const names = some(10, (k) => `${k}${"n".repeat(119)}`);
  const deepest = ["Home", ...names].join(".");
  const deep = names.reduceRight<Box>((kid, name) => ({ name, inside: [kid] }), { name: "Last" });
  const boxes = (facts: Facts): readonly Change[] => [
    add({ name: "More", inside: some(25, (k) => ({ name: `Box ${k}`, ...facts })) }),
  ];
  const remarks = (times: number, note: Partial<Note>): Beside => ({
    notes: some(times, (k) => ({ id: `more ${k}`, says: "", ...note })),
  });

  it.each<[string, readonly Change[], Beside?]>([
    ["the addresses of other boxes", boxes({ near: [{ side: "below", to: deepest }] })],
    ["states", boxes({ onlyIn: names })],
    ["the words of remarks", [], remarks(3, { says: TEN })],
    ["the boxes that remarks are about", [], remarks(25, { on: deepest })],
    ["what a step shows", [], remarks(3, { step: { n: 1, shows: names.map(() => deepest) } })],
    [
      "the pages that lie somewhere",
      [],
      { places: Object.fromEntries(some(300, (k) => [`${k}${"n".repeat(100)}`, [k, 0]])) },
    ],
  ])("are also %s", (_, changes, beside) => {
    const room = roomOf("Home: screen\n");
    take(room, add(deep, "Home"));
    // Alone, that isn't much.
    expect(send(new Room(room.start(), () => 0), changes, beside).wrong).toEqual([]);
    const fills = some(49, (k) => ({ id: `fills ${k}`, says: TEN }));
    expect(send(room, [], { notes: fills }).wrong).toEqual([]);
    expect(send(room, changes, beside)).toEqual({ wrong: [FULL] });
    // Taking something away always works, and then there's room for it.
    const gone = fills.slice(0, 4).map(({ id }) => ({ id, says: null }));
    expect(send(room, [], { notes: gone }).wrong).toEqual([]);
    expect(send(room, changes, beside).wrong).toEqual([]);
  });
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
    expect(room.take(sent, ada)).toBe(answer);
    expect(time()).toBe(was);
    expect(take(room, ...many.slice(0, 5)).wrong).toEqual([]);
    expect(room.start().text).toContain("Box 4");
  });

  it("isn't one with a few changes, also when the whole machine has stood still meanwhile", () => {
    let time = 0;
    const room = new Room(start, () => (time += 5000));
    expect(take(room, ...many.slice(0, 5)).wrong).toEqual([]);
    expect(take(room, ...many.slice(5, 11)).wrong).toEqual([
      expect.stringContaining("too much in one go"),
    ]);
  });

  it("isn't one with hundreds of changes on a large page, because nobody lists its boxes for each of them", () => {
    const card = (k: number): string =>
      `  Card ${k}: row\n    Name: text "Ada"\n    More: button "…"\n`;
    const menu = "  Menu: 100 wide, over Home, below Card 1.More\n  Again: same as Card 1\n";
    const room = roomOf(
      `Home: screen\n${Array.from({ length: 650 }, (_, k) => card(k)).join("")}${menu}`,
    );
    const changes = Array.from({ length: 50 }, (_, k): readonly Change[] => [
      { do: "set", box: `Home.Card ${k}.Name`, facts: { words: `Ada ${k}`, wide: 100 } },
      { do: "set", box: k % 2 === 0 ? "Home.Menu" : "Home.Again", facts: { wide: 100 + k } },
      {
        do: "add",
        into: `Home.Card ${k}`,
        box: { name: "New", near: [{ side: "below", to: `Home.Card ${k}.More` }], over: "Home" },
      },
      { do: "rename", box: `Home.Card ${k}.More`, name: "Less" },
      { do: "move", box: `Home.Card ${k}`, place: { after: "Home.Card 600" } },
      {
        do: "connect",
        arrow: { from: `Home.Card ${k}`, to: `Home.Card ${k + 100}`, does: "opens" },
      },
      { do: "remove", box: `Home.Card ${k + 300}` },
    ]).flat();
    // Every page of a new board is listed once. From then on, only what has changed is another one.
    expect(take(room, add({ name: "First" }, "Home")).wrong).toEqual([]);
    const kind = Object.getPrototypeOf(onPage({ name: "Any" })) as { all: () => void };
    const all = vi.spyOn(kind, "all");
    for (const one of changes.slice(0, 7)) {
      expect(take(room, one).wrong).toEqual([]);
    }
    expect(all).not.toHaveBeenCalled();
    expect(take(room, ...changes.slice(7)).wrong).toEqual([]);
    // Once at the end is fine: somebody looks at all that has changed, to say what the stroke keeps.
    expect(all.mock.calls.length).toBeLessThan(3);
    all.mockRestore();
  });

  it("is no matter where nobody else waits for an answer", async () => {
    const wire = alone(start, slow().now);
    const { n } = await wire.send({ id: "much", page: wire.page, at: 0, changes: many });
    expect(n).toBe(1);
  });
});

describe("what a board says of boxes that have moved", () => {
  const rows = Array.from({ length: 200 }, (_, k) => `  Row ${k}: 10 high`).join("\n");
  /** The page gets another name, again and again. */
  function renamed(): Room {
    const room = roomOf(`Name 0: screen\n${rows}\n`);
    for (let k = 0; k < 40; k++) {
      take(room, { do: "rename", box: `Name ${k}`, name: `Name ${k + 1}` });
    }
    return room;
  }

  it("is one line for a page, whatever is in it, and whoever comes back still finds everything", () => {
    const room = renamed();
    const { moved = [] } = room.start();
    expect(moved[0]).toEqual({ n: 1, page: "a", moved: { "Name 0": "Name 1" } });
    expect(JSON.stringify(moved).length).toBeLessThan(JSON.stringify(roomOf(rows).start()).length);
    for (const server of [room, new Room(room.start(), () => 0)]) {
      expect(server.follow("Name 0.Row 7", 0)).toEqual({ on: "Name 40.Row 7" });
      const sent = {
        id: "late",
        page: "b",
        at: 0,
        changes: [add({ name: "New" }, "Name 0.Row 7")],
      };
      expect(server.take(sent, ada)).toMatchObject({ stroke: { n: 41 }, wrong: [] });
      expect(server.start().text).toContain("Row 7: 10 high\n    New");
    }
  });

  it("goes back as far as it fits, and says so", () => {
    const { n, moved = [], ...start } = renamed().start();
    const strokes = moved.map((one) => ({ ...one, moved: new Map(Object.entries(one.moved)) }));
    // Each of the last 31 has 14 letters: "Name 30" and "Name 31".
    const said = movedSaid(strokes, 0, 5 * 14 + 13);
    expect(said).toEqual({ since: n - 5, moved: moved.slice(-5) });
    expect(movedSaid(strokes, 0)).toEqual({ since: 0, moved });
    const comesFrom = (at: number): Copy => {
      const text = `Name ${at}: screen\n${rows}\n`;
      const page = new Copy("b", { n: at, text, beside: {} });
      page.make([add({ name: "New" }, `Name ${at}.Row 7`)]);
      return page;
    };
    const near = comesFrom(n - 5);
    expect(near.open({ ...start, n, ...said })).toBeUndefined();
    expect(near.mine[0]?.changes).toMatchObject([{ into: "Name 40.Row 7" }]);
    const far = comesFrom(n - 6);
    expect(far.open({ ...start, n, ...said })).toBe(AWAY_TOO_LONG);
    expect(far.mine).toEqual([]);
  });
});
