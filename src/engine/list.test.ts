import { expect, it } from "vitest";
import { column, drawing, each, row, screen, text } from "#draw/index";
import { type Part, take } from "#engine/given";
import { List, MOST } from "#engine/list";
import { type Cell, type Cells, prepare } from "#engine/page";
import { bones } from "#skin/bones";

const Chats = drawing({ Chats: screen({ Chat: row.many({ Name: text }) }) });
const cells = prepare(Chats, "Chats", bones).cells.find(({ rows }) => rows)?.rows as Cells;

interface Chat {
  readonly id: number;
  readonly name: string;
}
const [ada, ben, cleo] = [
  { id: 1, name: "Ada" },
  { id: 2, name: "Ben" },
  { id: 3, name: "Cleo" },
] as const;
const ChatRow = ({ name }: Chat, mark = ""): { Name: string } => ({ Name: name + mark });

/** A list that runs its rows as a page does. Says how many ran each time. */
function listOf(): { list: List; give: (rows?: Parameters<List["give"]>[0]) => number } {
  const list = new List(cells);
  const give = (rows?: Parameters<List["give"]>[0]): number => {
    const old = list.give(rows);
    for (const one of old) {
      take(one, list.valuesOf(one));
    }
    return old.length;
  };
  return { list, give };
}
const says = ({ rows }: List): readonly (string | undefined)[] =>
  rows.map(({ list, words }) => words[list.cells.findIndex(({ box }) => box.name === "Name")]);

it("runs a row only when its item is another one, or what they share", () => {
  const { list, give } = listOf();
  expect(give(each([ada, ben], ChatRow))).toBe(2);
  const { rows } = list;
  // The same items in another list, as a filter makes it.
  expect(give(each([ada, ben], ChatRow))).toBe(0);
  expect(list.rows).toBe(rows);
  const later = { ...ben, name: "Ben, late" };
  expect(give(each([ada, later], ChatRow))).toBe(1);
  expect(says(list)).toEqual(["Ada", "Ben, late"]);
  expect(list.rows).toBe(rows);
  expect(give(each([ada, later], ChatRow, "!"))).toBe(2);
  expect(says(list)).toEqual(["Ada!", "Ben, late!"]);
});

it("keeps the row of an item, wherever that goes", () => {
  const { list, give } = listOf();
  give(each([ada, ben, cleo], ChatRow));
  const [first, second, third] = list.rows;
  expect(give(each([cleo, ada], ChatRow))).toBe(0);
  expect(list.rows).toEqual([third, first]);
  // Ben was gone. He's a new row now.
  expect(give(each([ben, cleo, ada], ChatRow))).toBe(1);
  expect(list.rows[0]).not.toBe(second);
  expect(says(list)).toEqual(["Ben", "Cleo", "Ada"]);
});

it("has no rows while nothing is there, and texts are their own items", () => {
  const { list, give } = listOf();
  give(each(["a", "b"], (name) => ({ Name: name })));
  expect(says(list)).toEqual(["a", "b"]);
  give(each(undefined, ChatRow));
  expect(list.rows).toEqual([]);
  give();
  expect(list.rows).toEqual([]);
});

it("shows two items with the same id all the same", () => {
  const { list, give } = listOf();
  const twin = { ...ben, id: ada.id };
  for (const chats of [
    [ada, twin],
    [ada, twin, cleo],
  ]) {
    give(each(chats, ChatRow));
    expect(says(list)).toEqual(chats.map(({ name }) => name));
    expect(new Set(list.rows).size).toBe(chats.length);
  }
});

it("makes a row anew for a press, so that no function is an old one", () => {
  const { list, give } = listOf();
  const chats = [ada, ben];
  // Every time the page is shown, there's a new function for the rows, which knows today's filter.
  const withFilter = (filter: string): Parameters<List["give"]>[0] =>
    each(chats, ({ name }) => ({ Name: name, onPress: (): string => `${name}, ${filter}` }));
  give(withFilter("old"));
  expect(give(withFilter("new"))).toBe(0);
  const [, second] = list.rows;
  const press = (values: unknown): string => (values as { onPress: () => string }).onPress();
  expect(press(second?.values)).toBe("Ben, old");
  expect(second && press(list.valuesOf(second))).toBe("Ben, new");
});

// --- a long list, of which one sees 700 pixels

const Long = drawing({
  Chats: screen({ List: column.rest.scrolls({ Chat: row.many.high(72)({ Name: text }) }) }),
});
const long = prepare(Long, "Chats", bones).cells.find(({ rows }) => rows) as Cell;
/** 72 for each row, and 10 between two of them. */
const PITCH = 82;
const HIGH = 700;
/** So many at a time in a quiet frame. */
const MORE = 6;
const people = (count: number, from = 0): readonly Chat[] =>
  Array.from({ length: count }, (_, at) => ({ id: from + at, name: `Chat ${from + at}` }));

/** Somebody who scrolls through a long list, and holds on to a row now and then. */
class Reader {
  readonly list = new List(long.rows as Cells, long.pitch);
  chats: readonly Chat[];
  top = 0;
  held: Part | undefined;
  /** How many rows ran since somebody last asked. */
  ran = 0;
  constructor(count: number) {
    this.chats = people(count);
    this.show(this.chats);
  }
  private run(old: readonly Part[]): void {
    this.ran += old.length;
    for (const one of old) {
      take(one, this.list.valuesOf(one));
    }
  }
  show(chats: readonly Chat[], mark?: string): void {
    const isThere = chats.some(({ id }) => id === this.idOf(this.held));
    this.chats = chats;
    this.run(this.list.give(each(chats, ChatRow, mark)));
    this.held = isThere ? this.held : undefined;
    this.scroll(this.top);
  }
  scroll(top: number, more = 0): void {
    this.top = Math.max(0, Math.min(top, this.chats.length * PITCH - 10 - HIGH));
    if (this.list.isLong) {
      const isHeld = (one: Part): boolean => one === this.held;
      this.run(this.list.see(this.top, this.top + HIGH, more, isHeld));
    }
  }
  /** Quiet frames, until nothing is missing anymore. Says how many it took. */
  rest(): number {
    let frames = 0;
    for (; this.list.isWaiting; frames++) {
      this.scroll(this.top, MORE);
      expect(frames).toBeLessThan(100);
    }
    return frames;
  }
  private idOf(one: Part | undefined): number | undefined {
    return one && this.chats[one.number]?.id;
  }
  get numbers(): readonly number[] {
    return this.list.rows.map(({ number }) => number);
  }
  /** Numbers of the rows that one sees, also a bit of them. */
  get sight(): readonly number[] {
    const first = Math.floor(this.top / PITCH);
    const last = Math.min(this.chats.length, Math.ceil((this.top + HIGH) / PITCH));
    return Array.from({ length: last - first }, (_, at) => first + at);
  }
  /** What always has to be true. */
  check(): void {
    const { list, numbers, chats, held } = this;
    const inOrder = [...new Set(numbers)].sort((one, other) => one - other);
    expect(numbers).toEqual(inOrder);
    expect(numbers).toEqual(expect.arrayContaining([...this.sight]));
    expect(says(list)).toEqual(numbers.map((number) => chats[number]?.name));
    if (list.isLong) {
      expect(list.rows.map(({ top }) => top)).toEqual(numbers.map((number) => number * PITCH));
      expect(list.seen.map(({ number }) => number)).toEqual(this.sight);
      expect(numbers.length).toBeLessThanOrEqual(MOST);
    } else {
      expect(numbers).toEqual(chats.map((_, at) => at));
    }
    if (held) {
      expect(list.rows).toContain(held);
    }
  }
}

it("has only the rows near the ones that one sees", () => {
  const reader = new Reader(1000);
  const { list } = reader;
  expect([list.pitch, list.isLong, list.count]).toEqual([PITCH, true, 1000]);
  // First those that one sees, also when that's only a bit of them. The others follow, a few at a time.
  expect(reader.numbers).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  expect(reader.rest()).toBe(Math.ceil((MOST - 9) / MORE));
  reader.check();
  expect(reader.numbers).toEqual(people(MOST).map(({ id }) => id));
  expect(reader.ran).toBe(MOST);
  // Nothing is left to do, and nothing gets done.
  const { rows } = list;
  reader.scroll(0, MORE);
  expect(list.rows).toBe(rows);
});

it("knows the rows around those that one sees, as far as they exist", () => {
  const reader = new Reader(1000);
  const { list } = reader;
  const numbers = (more: number): readonly number[] =>
    list.around(more).map(({ number }) => number);
  expect(list.around(0)).toBe(list.seen);
  // Those below come later.
  expect(numbers(2)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  reader.rest();
  expect(numbers(2)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

it("knows a new item from one that only comes into sight", () => {
  const newIn = (of: List): readonly (string | undefined)[] => {
    const all = says(of);
    return of.rows.flatMap((one, at) => (of.isNew(one) ? [all[at]] : []));
  };
  const { list, give } = listOf();
  give(each([ada, ben], ChatRow));
  give(each([cleo, ben, ada], ChatRow));
  expect(newIn(list)).toEqual(["Cleo"]);
  // The page changes again, and that has nothing to do with this list.
  give(each(list.all as readonly Chat[], ChatRow));
  expect(newIn(list)).toEqual(["Cleo"]);
  give(each([ada, cleo], ChatRow));
  expect(newIn(list)).toEqual([]);
  // The other way round, one sees rows that weren't there before.
  const reader = new Reader(1000);
  reader.show([...reader.chats].reverse());
  expect(says(reader.list)[0]).toBe("Chat 999");
  expect(newIn(reader.list)).toEqual([]);
  reader.show([{ id: -1, name: "New" }, ...reader.chats]);
  expect(newIn(reader.list)).toEqual(["New"]);
});

it("puts its rows elsewhere in another skin, and keeps them", () => {
  const { list } = new Reader(1000);
  const { rows } = list;
  const others = { ...cells };
  list.wear(others, PITCH + 10);
  expect([list.rows, list.cells, list.pitch]).toEqual([rows, others, PITCH + 10]);
  expect(list.rows.map(({ top }) => top)).toEqual(rows.map(({ number }) => number * (PITCH + 10)));
});

it("makes what one sees at once, and lets go of as many that are far away", () => {
  const reader = new Reader(1000);
  reader.rest();
  for (const [top, news] of [
    // A bit, a page, into the middle, and to the end. Each time the first ones are the farthest away.
    ...[[30, 0] as const, [HIGH, 0] as const, [41_000, 9] as const, [1000 * PITCH, 9] as const],
    // Back in the middle, the rows are still there. At the top, they had to go.
    ...[[41_000, 0] as const, [0, 9] as const],
  ]) {
    reader.ran = 0;
    reader.scroll(top);
    reader.check();
    expect(reader.ran).toBe(news);
    expect(reader.numbers.length).toBe(MOST);
  }
  reader.scroll(41_000);
  reader.rest();
  // As many above as below, but for a few. Or each bit of scrolling would cost something.
  const [first = 0, last = 0] = [reader.numbers[0], reader.numbers.at(-1)];
  expect(last - first).toBe(MOST - 1);
  expect(Math.abs(500 - first - (last - 508))).toBeLessThanOrEqual(17);
  reader.ran = 0;
  reader.scroll(41_000 + 8 * PITCH);
  expect([reader.ran, reader.list.isWaiting]).toEqual([0, false]);
});

it("costs nothing when a chat changes that has no row", () => {
  const reader = new Reader(1000);
  reader.rest();
  const { rows } = reader.list;
  const change = (at: number): readonly Chat[] =>
    reader.chats.map((chat, k) => (k === at ? { ...chat, name: "Late" } : chat));
  reader.ran = 0;
  reader.show(change(900));
  expect([reader.ran, reader.list.rows === rows]).toEqual([0, true]);
  reader.show(change(5));
  expect([reader.ran, reader.list.rows === rows]).toEqual([1, true]);
  reader.check();
  // Whoever goes there sees it.
  reader.scroll(900 * PITCH);
  expect(says(reader.list)).toContain("Late");
  reader.check();
});

it("moves its rows along when something comes or goes above them", () => {
  const reader = new Reader(1000);
  reader.scroll(41_000);
  reader.rest();
  const [first] = reader.list.seen;
  reader.ran = 0;
  reader.show([{ id: -1, name: "New" }, ...reader.chats]);
  expect([first?.number, first?.top, reader.ran]).toEqual([501, 501 * PITCH, 0]);
  reader.show(reader.chats.slice(3));
  expect([first?.number, reader.ran]).toEqual([498, 0]);
  reader.check();
});

it("keeps a row that somebody holds on to, however far away it is", () => {
  const reader = new Reader(1000);
  reader.held = reader.list.seen[3];
  for (const top of [41_000, 1000 * PITCH, 20_000]) {
    reader.scroll(top);
    reader.rest();
    reader.check();
    // It's one of the 200, and all others stand around what one sees.
    expect(reader.numbers.slice(0, 1)).toEqual([3]);
    expect(reader.numbers.length).toBe(MOST);
  }
  reader.held = undefined;
  reader.scroll(41_000);
  reader.rest();
  expect(reader.numbers).not.toContain(3);
});

it("has all of its rows until there are more than 200, and again once there are fewer", () => {
  const reader = new Reader(MOST);
  expect([reader.list.isLong, reader.numbers.length, reader.ran]).toEqual([false, MOST, MOST]);
  reader.show(people(MOST + 1));
  expect([reader.list.isLong, reader.numbers.length]).toEqual([true, MOST]);
  reader.scroll(MOST * PITCH);
  reader.check();
  reader.show(people(150));
  expect(reader.list.isLong).toBe(false);
  reader.check();
  reader.show([]);
  expect(reader.list.rows).toEqual([]);
  // Many come at once. Nobody has any row before somebody says what one sees.
  reader.list.give(each(people(5000, 7000), ChatRow));
  expect([reader.list.count, reader.numbers]).toEqual([5000, []]);
  reader.show(people(5000, 7000));
  reader.check();
});

it("is never short when nobody knows how high its rows are", () => {
  const list = new List(cells);
  expect(list.give(each(people(1000), ChatRow)).length).toBe(1000);
  expect(list.isLong).toBe(false);
});

it("says which rows went elsewhere, and not which ones only made room", () => {
  const { list, give } = listOf();
  const names = (): readonly string[] =>
    [...list.went].map(({ values }) => (values as { Name: string }).Name);
  const letters = (order: string): Parameters<List["give"]>[0] =>
    each([...order], (Name: string) => ({ Name }));
  for (const [order, went] of [
    ...[["abcdefgh", ""] as const, ["eabcdfgh", "e"] as const, ["abcdfghe", "e"] as const],
    // Something new, and something that is gone, moves nobody.
    ...[["xabdfghe", ""] as const, ["geaxbdfh", "gex"] as const, ["", ""] as const],
  ]) {
    give(letters(order));
    expect([...names()].sort().join("")).toBe([...went].sort().join(""));
  }
});

it("goes through a day of scrolling, coming, going and moving", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const next = numbersFrom(seed);
    const below = (most: number): number => Math.floor(next() * most);
    const reader = new Reader(180 + below(900));
    let id = 10_000;
    const some = (): number => below(reader.chats.length);
    const without = (at: number): readonly Chat[] => reader.chats.filter((_, k) => k !== at);
    const put = (chats: readonly Chat[], at: number, chat: Chat): readonly Chat[] => [
      ...chats.slice(0, at),
      chat,
      ...chats.slice(at),
    ];
    const does: readonly (() => void)[] = [
      () => reader.scroll(reader.top + below(400) - 200),
      () => reader.scroll(reader.top + (below(2) * 2 - 1) * HIGH),
      () => reader.scroll(next() * reader.chats.length * PITCH),
      () => reader.scroll(0),
      () => reader.scroll(reader.top, MORE),
      () => void reader.rest(),
      () => (reader.held = reader.list.rows[below(reader.list.rows.length)]),
      () => (reader.held = undefined),
      () => reader.show(put(reader.chats, below(3) * some(), { id: id++, name: `New ${id}` })),
      () => reader.show(without(some())),
      () => reader.show(reader.chats.slice(below(4))),
      () => {
        const at = some();
        const chat = reader.chats[at] as Chat;
        // To the top, as a chat with a new message does, or anywhere.
        reader.show(put(without(at), below(2) * some(), { ...chat, name: `${chat.name}!` }));
      },
      () => reader.show([...reader.chats, ...people(below(60), (id += 100))]),
    ];
    for (let turn = 0; turn < 60; turn++) {
      does[below(does.length)]?.();
      reader.check();
    }
    reader.rest();
    reader.check();
    expect(reader.numbers.length).toBe(Math.min(MOST, reader.chats.length));
  }
});
/** The same numbers for the same seed. */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

it("has a row for an item that nobody expected, and none where there is no item", () => {
  const list = new List(long.rows as Cells, long.pitch);
  const chats = people(1000).map((chat, at) => (at === 3 ? undefined : chat));
  list.give(each(chats as readonly Chat[], ChatRow));
  // The player tells about it, and all others are there.
  expect(list.see(0, HIGH, 0, () => false).length).toBe(9);
  expect(list.seen.map(({ number }) => number)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  expect(() => list.seen.map((one) => list.valuesOf(one))).toThrow(TypeError);
  // A page from elsewhere may say anything about which rows it has.
  expect(list.come(-1, 1000, Number.NaN, 5, 0.5).length).toBe(0);
});

it("shows two items with the same id in a long list, too, and never throws", () => {
  const reader = new Reader(1000);
  reader.rest();
  // Everybody has a twin a few rows further down.
  const twins = people(1000).map((chat, at) => ({ ...chat, id: at - (at % 7 === 6 ? 5 : 0) }));
  for (const chats of [twins, twins.slice(1), [...twins].reverse(), twins]) {
    reader.show(chats);
    reader.check();
    reader.scroll(30_000);
    reader.check();
    reader.rest();
    reader.check();
  }
});

it("knows which items the last change has taken out of it, and only that one", () => {
  const { list, give } = listOf();
  const all = [ada, ben, cleo];
  give(each(all, ChatRow));
  expect(all.map(({ id }) => list.hasLost(id))).toEqual([false, false, false]);
  const others = [ada, cleo];
  give(each(others, ChatRow));
  expect(all.map(({ id }) => list.hasLost(id))).toEqual([false, true, false]);
  // Nobody has ever been in there with this id.
  expect(list.hasLost(4)).toBe(false);
  // The page has changed once more, and nothing in here. So whoever comes to another list now is new there.
  give(each(others, ChatRow));
  expect(list.hasLost(2)).toBe(false);
  give();
  expect(all.map(({ id }) => list.hasLost(id))).toEqual([true, false, true]);
});
