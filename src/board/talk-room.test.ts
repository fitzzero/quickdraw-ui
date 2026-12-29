// The threads of a board without a server: numbers, order, and pins that go along with their boxes.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { Copy } from "#board/copy";
import * as boardExports from "#board/index";
import { Room } from "#board/room";
import { writeText } from "#bones/text";
import { alone, type Sent, type Thread, type Who, type Wire, type Word } from "#board/wire";

const CLAUDE: Who = { id: "agent", name: "Claude", isAgent: true };
const BEN: Who = { id: "ben", name: "Ben" };
const TEXT = `Hoard: screen, 390 x 844
  Dragon: 300 high
    Scale: 40 high
  Coins
Magic: screen, 390 x 844
`;
function open() {
  let time = 1000;
  const board = alone(TEXT, () => time++);
  let threads: readonly Thread[] = [];
  let told = 0;
  board.talk?.threads((now) => {
    threads = now;
    told += 1;
  });
  let count = 0;
  const draw = async (...changes: readonly Change[]): Promise<void> => {
    count += 1;
    const { wrong } = await board.send({
      id: `s${count}`,
      page: board.page,
      at: count - 1,
      changes,
    });
    expect(wrong).toEqual([]);
  };
  const undo = async (what: number): Promise<void> => {
    count += 1;
    // The board itself knows what that takes. Here it's always the box that has gone.
    const box = { name: "Dragon", high: 300, inside: [{ name: "Scale", high: 40 }] };
    const back = [{ do: "add", into: "Hoard", box, place: "first" } as const];
    const sent = { id: `s${count}`, page: board.page, at: count - 1, changes: back };
    await board.send({ ...sent, undoes: `s${what}` });
  };
  const say = (wire: Wire, id: string, thread: string, says: string, ...on: readonly string[]) =>
    wire.talk?.say({ id, thread, says, on });
  return { board, draw, undo, say, now: () => threads, told: () => told };
}

it("begins a thread, counts its pins, and has the newest one first", async () => {
  const { board, say, now } = open();
  const ben = board.seat(BEN);
  await say(board, "1", "a", "Make [1] larger\nplease", "Hoard.Dragon", "Hoard.Coins");
  await say(ben, "2", "b", "Something else");
  await say(ben, "3", "a", "And these", "Magic", "Hoard.Dragon", "Magic");
  const [a, b] = now();
  expect([a?.id, b?.id]).toEqual(["a", "b"]);
  expect(a).toEqual({
    ...{ id: "a", title: "Make [1] larger", by: { id: "alone", name: "You" }, count: 2 },
    pins: [
      { n: 1, on: "Hoard.Dragon" },
      { n: 2, on: "Hoard.Coins" },
      { n: 3, on: "Magic" },
    ],
    // The same box has the same number, and none is there twice.
    last: { id: "3", thread: "a", by: BEN, says: "And these", pins: [3, 1], when: 1002 },
  });
  expect(b?.pins).toEqual([]);
});
it("hears each word once, first those that are there", async () => {
  const { board, say } = open();
  const heard: (readonly string[])[] = [];
  const follow = (): (() => void) | undefined =>
    board.talk?.words("a", (words) => heard.push(words.map(({ says }) => says)));
  // Nobody has begun it yet.
  const leave = follow();
  await say(board, "1", "a", "One");
  await say(board, "1", "a", "One");
  await say(board, "2", "b", "Elsewhere");
  follow();
  leave?.();
  await say(board, "3", "a", "Two");
  expect(heard).toEqual([[], ["One"], ["One"], ["Two"]]);
});
it("gives a thread to an agent who is there, and lets only agents ask", async () => {
  const { board, say, now } = open();
  const agent = board.seat(CLAUDE);
  await say(board, "1", "a", "Is anybody here?");
  agent.hand({ does: "waits" });
  await say(board, "2", "b", "And now?");
  board.talks.say(CLAUDE, { id: "3", thread: "c", says: "How large?", asks: true });
  board.talks.say(BEN, { id: "4", thread: "c", says: "Why?", asks: true });
  agent.hand({});
  await say(board, "5", "d", "Gone again?");
  expect(now().map((one) => [one.id, one.with?.name])).toEqual([
    ["d", undefined],
    ["c", "Claude"],
    ["b", "Claude"],
    ["a", undefined],
  ]);
  const words: Word[] = [];
  board.talk?.words("c", (all) => words.push(...all));
  expect(words.map(({ asks }) => asks)).toEqual([true, undefined]);
});
it("keeps a pin at its box, whatever that is called, and says when it has gone", async () => {
  const { board, draw, undo, say, now, told } = open();
  await say(board, "1", "a", "Look", "Hoard.Dragon", "Hoard.Dragon.Scale", "Magic");
  const pins = (): readonly (string | undefined)[] => now()[0]?.pins.map(({ on }) => on) ?? [];
  await draw({ do: "rename", box: "Hoard", name: "Treasure" });
  expect(pins()).toEqual(["Treasure.Dragon", "Treasure.Dragon.Scale", "Magic"]);
  await draw({ do: "move", box: "Treasure.Dragon", into: "Magic" });
  expect(pins()).toEqual(["Magic.Dragon", "Magic.Dragon.Scale", "Magic"]);
  await draw({ do: "move", box: "Magic.Dragon", into: "Treasure" });
  await draw({ do: "rename", box: "Treasure", name: "Hoard" });
  const before = told();
  await draw({ do: "add", into: "Magic", box: { name: "Spell" } });
  // Nothing about them is different, so nobody hears anything.
  expect(told()).toBe(before);
  await draw({ do: "remove", box: "Hoard.Dragon" });
  expect(now()[0]?.pins).toEqual([{ n: 1 }, { n: 2 }, { n: 3, on: "Magic" }]);
  await undo(6);
  expect(pins()).toEqual(["Hoard.Dragon", "Hoard.Dragon.Scale", "Magic"]);
});
it("says what is wrong with a word that isn't one, and nobody hears it", async () => {
  const { board, say, now, told } = open();
  await say(board, "1", "a", "Hello");
  const before = told();
  const word = { id: "2", thread: "a", says: "Hello" };
  const odd: readonly (readonly [unknown, string])[] = [
    [null, "a word must be an object"],
    [{ ...word, id: 7 }, "id must be a text of 1 to 120 letters"],
    [{ ...word, thread: {} }, "thread must be a text of 1 to 120 letters"],
    [{ id: "2", thread: "a" }, "says must be a text of at most 10000 letters"],
    [{ ...word, says: "x".repeat(10_001) }, "says must be a text of at most 10000 letters"],
    [{ ...word, on: "Hoard" }, "on must be a list of at most 50 addresses"],
    [{ ...word, on: Array(51).fill("Hoard") }, "on must be a list of at most 50 addresses"],
    [{ ...word, on: [7] }, "on must be an address"],
  ];
  for (const [one, why] of odd) {
    await expect(board.talk?.say(one as typeof word)).rejects.toThrow(why);
    expect(board.talks.say(CLAUDE, one as typeof word)).toBe(why);
  }
  for (const to of [null, { title: 7 }, { title: "x".repeat(121) }, { isDone: "yes" }]) {
    await expect(board.talk?.change("a", to as object)).rejects.toThrow(/must be/);
  }
  expect([told(), now()[0]?.count, now()[0]?.title]).toEqual([before, 1, "Hello"]);
  expect(board.talks.say(CLAUDE, word)).toBeUndefined();
  expect(now()[0]?.count).toBe(2);
});

it("gets another name, and can be done", async () => {
  const { board, say, now } = open();
  await say(board, "1", "a", "Look");
  await board.talk?.change("a", { title: " The dragon " });
  await board.talk?.change("a", { isDone: true });
  expect(now()[0]).toMatchObject({ title: "The dragon", isDone: true });
  // A new word opens it again.
  await say(board.seat(BEN), "2", "a", "One more thing");
  expect(now()[0]).toMatchObject({ title: "The dragon", count: 2 });
  expect(now()[0]).not.toHaveProperty("isDone");
  await board.talk?.change("a", { isDone: true });
  await board.talk?.change("a", { title: "  ", isDone: false });
  expect(now()[0]).toMatchObject({ title: "The dragon" });
  expect(now()[0]).not.toHaveProperty("isDone");
});

it("exports firstWords and pin following, and never takes a new same-named box for a deleted pin", async () => {
  const { board, draw, undo, say, now } = open();
  expect(typeof (boardExports as Record<string, unknown>)["firstWords"]).toBe("function");
  expect(typeof (boardExports as Record<string, unknown>)["followStep"]).toBe("function");
  expect(typeof (boardExports as Record<string, unknown>)["nowSince"]).toBe("function");

  await say(board, "1", "a", "Look", "Hoard.Dragon", "Hoard.Dragon.Scale", "Magic");
  await draw({ do: "remove", box: "Hoard.Dragon" });
  expect(now()[0]?.pins).toEqual([{ n: 1 }, { n: 2 }, { n: 3, on: "Magic" }]);

  // A brand-new box with the same name must NOT revive the old pin!
  await draw({
    do: "add",
    into: "Hoard",
    box: { name: "Dragon", high: 120, inside: [{ name: "Scale", high: 20 }] },
  });
  expect(now()[0]?.pins).toEqual([{ n: 1 }, { n: 2 }, { n: 3, on: "Magic" }]);

  // Removing the imposter and undoing the original delete stroke DOES revive both pins.
  await draw({ do: "remove", box: "Hoard.Dragon" });
  await undo(1);
  expect(now()[0]?.pins).toEqual([
    { n: 1, on: "Hoard.Dragon" },
    { n: 2, on: "Hoard.Dragon.Scale" },
    { n: 3, on: "Magic" },
  ]);

  // Direct Room.follow tracks a pin across rename, delete, imposter, and undo (even when numbered).
  const room = new Room({ n: 0, text: TEXT, beside: {} }, () => 0);
  const who: Who = { id: "ada", name: "Ada" };
  room.take({ id: "rm", page: "p1", at: 0, changes: [{ do: "remove", box: "Hoard.Dragon" }] }, who);
  room.take(
    {
      id: "imposter",
      page: "p2",
      at: 1,
      changes: [{ do: "add", into: "Hoard", box: { name: "Dragon", high: 50 } }],
    },
    who,
  );
  const dead = room.follow("Hoard.Dragon.Scale", 0);
  expect(dead).toMatchObject({ by: "rm" });
  room.take(
    {
      id: "back",
      page: "p1",
      at: 2,
      changes: [
        {
          do: "add",
          into: "Hoard",
          box: { name: "Dragon 2", high: 300, inside: [{ name: "Scale", high: 40 }] },
        },
      ],
      undoes: "rm",
    },
    who,
  );
  const revived = room.follow(dead, 2);
  expect(revived).toEqual({ on: "Hoard.Dragon 2.Scale" });
});

it("brings a pin back and finds its box for an earlier undo when a stroke moved it into the box it deleted", () => {
  const start = `Hoard: screen, 390 x 844
  Head
    Dragon: 100 wide

Magic: screen, 390 x 844
  Head
`;
  const room = new Room({ n: 0, text: start, beside: {} }, () => 0);
  const adaWho: Who = { id: "ada", name: "Ada" };
  const ada = new Copy("p-ada", room.start());
  const ben = new Copy("p-ben", room.start());
  const apply = (copy: Copy, who: Who): void => {
    const sent = copy.next() as Sent;
    const { stroke, wrong } = room.take(sent, who);
    expect(wrong).toEqual([]);
    for (const one of [ada, ben]) {
      if (stroke) {
        one.hear(stroke);
      }
    }
    copy.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
  };

  // Another person moves Dragon into Magic.Head and deletes Magic.Head, then takes that back: pin comes home.
  ben.make([
    { do: "move", box: "Hoard.Head.Dragon", into: "Magic.Head" },
    { do: "remove", box: "Magic.Head" },
  ]);
  apply(ben, BEN);
  expect("on" in room.follow("Hoard.Head.Dragon", 0)).toBe(false);
  ben.undo();
  apply(ben, BEN);
  expect(room.follow("Hoard.Head.Dragon", 0)).toEqual({ on: "Hoard.Head.Dragon" });

  // Ada changes Dragon, moves it into Magic.Head and deletes Magic.Head, takes that back, and takes her first stroke back.
  ada.make([{ do: "set", box: "Hoard.Head.Dragon", facts: { wide: 200 } }]);
  apply(ada, adaWho);
  ada.make([
    { do: "move", box: "Hoard.Head.Dragon", into: "Magic.Head" },
    { do: "remove", box: "Magic.Head" },
  ]);
  apply(ada, adaWho);
  ada.undo();
  apply(ada, adaWho);
  expect(room.follow("Hoard.Head.Dragon", 0)).toEqual({ on: "Hoard.Head.Dragon" });
  expect(room.undo("p-ada")?.changes).toEqual([
    { do: "set", box: "Hoard.Head.Dragon", facts: { wide: 100 } },
  ]);

  ada.undo();
  apply(ada, adaWho);
  expect(writeText(room.tree)).toBe(start);
});
