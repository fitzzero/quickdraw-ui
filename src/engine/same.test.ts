// A row that goes from one list and comes in another one in the same box is still the same row. A message that one has sent
// stands in a list of its own until a server has it, and nobody sees how it changes that.
import { expect, it } from "vitest";
import { column, drawing, each, screen, text, title } from "#draw/index";
import { BARE } from "#engine/fixture";
import { Page, type Seen } from "#engine/moves-fixture";

/** Eight messages of 50 fill what one sees. */
const Talk = drawing({
  Home: screen({
    All: column.rest.scrollsFromTheEnd({
      Message: column.many({ Says: text.high(30), When: text("10:36 AM").high(20) }),
      Coming: column.many({ Own: text.high(30), Sending: text("Sending…").high(20) }),
    }),
  }),
});
/** Each letter is a message. */
const talk = (messages: string, coming = ""): object => ({
  Message: each([...messages], (says) => ({ Says: says })),
  Coming: each([...coming], (says) => ({ Own: says })),
});
const placesOf = (all: readonly Seen[]): Readonly<Record<string, number>> =>
  Object.fromEntries(all.map(({ says, at }) => [says, at]));
const find = (all: readonly Seen[], name: string): readonly Seen[] =>
  all.filter(({ says }) => says === name);
/** All that somebody can see right now, from the back to the front. */
const namesIn = (all: readonly Seen[]): string =>
  all
    .filter(({ much }) => much > 0)
    .map(({ says }) => says)
    .join("");

it("shows a message in every picture when the server has it, and moves nobody", () => {
  const page = new Page(Talk, talk("ABCDEFGHIJ", "x"));
  const before = page.at(0);
  expect(find(before, "x")).toEqual([{ says: "x", at: 350, much: 1 }]);
  page.show(talk("ABCDEFGHIJx"));
  expect(page.moves.isAny).toBe(false);
  expect(page.at(0)).toEqual(before);
  // What is in it is another thing at once.
  expect(page.listOf("Message").rows.at(-1)?.words).toContain("10:36 AM");
});

it("goes on as if nothing had happened when the answer comes while all others still glide", () => {
  const [page, alone] = [new Page(Talk, talk("ABCDEFGHIJ")), new Page(Talk, talk("ABCDEFGHIJ"))];
  for (const one of [page, alone]) {
    one.show(talk("ABCDEFGHIJ", "x"));
    one.at(0);
    one.at(80);
  }
  const before = page.seen();
  page.show(talk("ABCDEFGHIJx"));
  expect(page.seen()).toEqual(before);
  for (let time = 80; time <= 260; time += 20) {
    expect(page.at(time), `after ${time}`).toEqual(alone.at(time));
  }
  expect(page.moves.isAny).toBe(false);
});

it("keeps two messages on their way apart, whichever of them the server has first", () => {
  const page = new Page(Talk, talk("ABCDEFGH", "xy"));
  const before = page.at(0);
  page.show(talk("ABCDEFGHx", "y"));
  expect(page.moves.isAny).toBe(false);
  expect(page.at(0)).toEqual(before);
  // The second one overtakes the first, so the two change places, and nobody else does anything.
  const other = new Page(Talk, talk("ABCDEFGH", "xy"));
  other.show(talk("ABCDEFGHy", "x"));
  expect(placesOf(other.at(0))).toEqual(placesOf(before));
  expect(placesOf(other.at(120))).toMatchObject({ H: 250, x: 325, y: 325 });
  // The one that rises goes over the other, as in a single list.
  expect(namesIn(other.seen()).at(-1)).toBe("y");
  expect(placesOf(other.at(240))).toMatchObject({ H: 250, y: 300, x: 350 });
  expect(other.seen().every(({ much }) => much === 1)).toBe(true);
});

it("lets a message come in as usual, below all that glide away, although its list was empty", () => {
  const page = new Page(Talk, talk("ABCDEFGHIJ"));
  page.show(talk("ABCDEFGHIJ", "x"));
  expect(find(page.at(0), "x")).toEqual([{ says: "x", at: 350, much: 0 }]);
  const half = page.at(120);
  expect(find(half, "x")).toEqual([{ says: "x", at: 350, much: 0.5 }]);
  // Its list comes after the other one, and still nothing in there is covered by it.
  expect(namesIn(half)).toBe("xCDEFGHIJ");
  // The next one comes while it's still pale. It makes room for that and lies over it, but not over any of the others.
  page.show(talk("ABCDEFGHIJ", "xy"));
  page.at(130);
  expect(namesIn(page.at(170))).toBe("yxCDEFGHIJ");
  // And another one comes in the first list, where all others make room for it.
  page.show(talk("ABCDEFGHIJK", "xy"));
  page.at(180);
  expect(namesIn(page.at(200))).toBe("xyKCDEFGHIJ");
  page.at(420);
  expect(namesIn(page.inSight())).toBe("FGHIJKxy");
  expect(page.moves.isAny).toBe(false);
});

// --- which one is still the same

const People = drawing({
  Home: screen({
    All: column.rest.scrolls({
      Chosen: text.many.high(50),
      Blocked: text.many.high(50),
      Person: text.many.high(50),
    }),
  }),
});
const people = (chosen: string, blocked: string, all: string): object => ({
  Chosen: each([...chosen], (name) => name),
  Blocked: each([...blocked], (name) => name),
  Person: each([...all], (name) => name),
});
it("only knows one that has really gone from its list", () => {
  // Ben stays among all of them, and is one of the chosen as well now. That's another row.
  const page = new Page(People, people("A", "", "ABC"));
  page.show(people("AB", "", "ABC"));
  expect(find(page.at(0), "B")).toEqual([
    { says: "B", at: 50, much: 0 },
    { says: "B", at: 100, much: 1 },
  ]);
  page.at(240);
  // When he goes from the chosen ones again, he fades out there, and nothing flies anywhere.
  page.show(people("A", "", "ABC"));
  page.at(1000);
  expect(find(page.at(1120), "B")).toEqual([
    { says: "B", at: 50, much: 0.5 },
    { says: "B", at: 125, much: 1 },
  ]);
});
it("knows none of two that come with the same id at once", () => {
  const page = new Page(People, people("A", "Z", "BC"));
  page.show(people("AB", "ZB", "C"));
  // One goes, and two come.
  const all = find(page.at(0), "B").map(({ at, much }) => [at, much] as const);
  expect(all.sort(([one], [other]) => one - other)).toEqual([
    [50, 0],
    [100, 1],
    [150, 0],
  ]);
});

const Shop = drawing({
  Home: screen({
    All: column.rest.scrolls({
      Fruits: column({ Fruit: text.many.high(50) }),
      Orders: column({ Order: text.many.high(50) }),
    }),
  }),
});
it("doesn't take order 2 for fruit 2, because each of them has a box of its own", () => {
  const shop = (fruits: readonly number[], orders: readonly number[]): object => ({
    Fruit: each(fruits, (id) => `Fruit ${id}`),
    Order: each(orders, (id) => `Order ${id}`),
  });
  const page = new Page(Shop, shop([1, 2], [1]));
  page.show(shop([1], [1, 2]));
  page.at(0);
  const half = page.at(120);
  expect(find(half, "Fruit 2")).toEqual([{ says: "Fruit 2", at: 50, much: 0.5 }]);
  expect(find(half, "Order 2")).toEqual([{ says: "Order 2", at: 100, much: 0.5 }]);
});

const Tasks = drawing({
  Home: screen({
    All: column.rest.scrolls({
      Open: text.many.high(50),
      Heading: title("Done").high(30),
      Done: text.many.high(50),
    }),
  }),
});
const tasks = (open: string, done: string): object => ({
  Open: each([...open], (name) => name),
  Done: each([...done], (name) => name),
});
it("brings a row from one list to the other one, also when it's the only one there is", () => {
  const page = new Page(Tasks, tasks("ABC", "D"));
  expect(placesOf(page.at(0))).toEqual({ A: 0, B: 50, C: 100, D: 180 });
  page.show(tasks("AC", "BD"));
  expect(placesOf(page.at(0))).toEqual({ A: 0, B: 50, C: 100, D: 180 });
  // B goes 80 pixels down, and C makes room for it. Whoever looks sees all of both.
  const half = page.at(120);
  const halfway = new Map([...page.moves.all()].map(([{ words }, level]) => [words[0], level]));
  expect(placesOf(half)).toEqual({ A: 0, B: 90, C: 75, D: 180 });
  expect(half.every(({ much }) => much === 1)).toBe(true);
  expect(placesOf(page.at(240))).toEqual({ A: 0, C: 50, B: 130, D: 180 });
  // C has only made room, although it's the one that rises.
  expect([halfway.get("B"), halfway.get("C")]).toEqual([3, 2]);
  // And D goes to the very top. Whichever way one goes, and into whichever list, it lies over all others.
  expect(namesIn(half)).toBe("ACDB");
  page.show(tasks("DAC", "B"));
  page.at(1000);
  expect(namesIn(page.at(1120))).toBe("BACD");

  const alone = new Page(Tasks, tasks("A", ""));
  alone.show(tasks("", "A"));
  expect(alone.at(0)).toEqual([{ says: "A", at: 0, much: 1 }]);
  expect(alone.at(120)).toEqual([{ says: "A", at: 15, much: 1 }]);
  // And back again before it has arrived. It has some swing left, so it goes on a bit, and then it turns round.
  alone.show(tasks("A", ""));
  expect(alone.seen()).toEqual([{ says: "A", at: 15, much: 1 }]);
  const ways = [130, 200, 280, 370].map((time) => alone.at(time).map(({ at }) => at));
  expect(ways).toEqual([[17], [22], [9], [0]]);
  expect(alone.moves.isAny).toBe(false);
});

it("takes as long as the list says where a row comes, and with 0 it's there at once", () => {
  const skin = (moves: Readonly<Record<string, number>>): { skin: typeof BARE } => ({
    skin: {
      ...BARE,
      boxes: Object.fromEntries(
        Object.entries(moves).map(([name, takes]) => [`Home.All.${name}`, { moves: takes }]),
      ),
    },
  });
  const still = new Page(Tasks, tasks("AB", "C"), skin({ Done: 0 }));
  still.show(tasks("A", "BC"));
  expect(placesOf(still.at(0))).toEqual({ A: 0, B: 80, C: 130 });
  const slow = new Page(Tasks, tasks("AB", "C"), skin({ Open: 0, Done: 480 }));
  slow.show(tasks("A", "BC"));
  slow.at(0);
  expect(placesOf(slow.at(240))).toMatchObject({ A: 0, B: 65 });
});

// --- another list altogether

const Loading = drawing({
  Home: screen({
    All: column.rest.scrolls({
      Pinned: text.many.high(50),
      Gray: text.many.high(50),
      Row: text.many.high(50),
    }),
  }),
});
it("shows the first real rows at once in the place of gray ones, whatever stands beside them", () => {
  const loading = (
    pinned: string,
    gray: readonly number[],
    rows: readonly (number | string)[],
  ) => ({
    Pinned: each([...pinned], (name) => name),
    Gray: each(gray, (id) => `Gray ${id}`),
    Row: each(rows, (id) => `Row ${id}`),
  });
  for (const pinned of ["", "P"]) {
    const page = new Page(Loading, loading(pinned, [1, 2], []));
    page.show(loading(pinned, [], ["A", "B", "C"]));
    expect(page.moves.isAny, `with "${pinned}"`).toBe(false);
    expect(page.at(0).every(({ much }) => much === 1)).toBe(true);
    // Real ones can have the same numbers as the gray ones. They stand where those stood, so one sees nothing of that.
    const same = new Page(Loading, loading("", [1, 2], []));
    same.show(loading("", [], [1, 2, 3]));
    expect(same.moves.isAny).toBe(false);
    expect(same.at(0).map(({ says }) => says)).toEqual(["Row 1", "Row 2", "Row 3"]);
  }
});

// --- a long list

const Long = drawing({
  Home: screen({
    All: column.rest.scrollsFromTheEnd({ Row: text.many.high(50), Coming: text.many.high(50) }),
  }),
});
const NAMES = Array.from({ length: 1000 }, (_, k) => `Row ${k}`);
const long = (names: readonly string[], coming: readonly string[]): object => ({
  Row: each(names, (name) => name),
  Coming: each(coming, (name) => name),
});
it("comes into a long list as well, and out of sight it's simply gone", () => {
  const page = new Page(Long, long(NAMES, ["New"]));
  const before = page.at(0);
  page.show(long([...NAMES, "New"], []));
  expect(page.moves.isAny).toBe(false);
  expect(page.at(0)).toEqual(before);
  // Somebody has scrolled up, so that one sees only its upper half. With the answer, five others come in before it.
  const up = new Page(Long, long(NAMES, ["New"]));
  up.scrolled = -25;
  up.show(long(NAMES, ["New"]));
  expect(find(up.at(0), "New")).toEqual([{ says: "New", at: 375, much: 1 }]);
  const others = Array.from({ length: 5 }, (_, k) => `Other ${k}`);
  up.show(long([...NAMES, ...others, "New"], []), -25 - 5 * 50);
  expect(placesOf(up.at(0))).toMatchObject({ "Row 999": 325, "Row 992": -25 });
  expect(find(up.at(0), "New")).toEqual([]);
  up.at(240);
  expect(up.moves.isAny).toBe(false);
  // Nothing holds on to it, and whoever scrolls down finds it at the end.
  up.scrolled = 0;
  up.show(long([...NAMES, ...others, "New"], []));
  expect(find(up.at(300), "New")).toEqual([{ says: "New", at: 350, much: 1 }]);
});
