// Two versions at one board: the server, a page or the board itself can be older than the others. Nothing gets lost then,
// and whoever has the older one hears of it.
import { describe, expect, it } from "vitest";
import type { Change } from "#bones/act";
import { readText, writeText } from "#bones/text";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import { clone, Way } from "#board/shaky";
import { KNOWS, LEAVE_OPEN, LOAD_AGAIN, NewerBoard } from "#board/stored";
import { Strokes } from "#board/strokes";
import { rest } from "#board/table";
import { alone, type Beside, type Sent, type Start } from "#board/wire";

const BEGIN = 'Home: screen, 390 x 844\n  Head: title "Hi"\n  List: 300 wide\n';
const board = (more: Partial<Start> = {}): Start => ({ n: 0, text: BEGIN, beside: {}, ...more });
const roomOf = (start: Start): Room => new Room(start, () => 0);
const ada = { id: "ada", name: "Ada" };
const ben = { id: "ben", name: "Ben" };
const add = (name: string, into = "Home"): readonly Change[] => [
  { do: "add", into, box: { name } },
];
/** The board says a word that only a newer version knows. */
const NEWER = board({ n: 7, text: `${BEGIN}  Badge: 30 wide, shines\n`, words: KNOWS + 1 });

describe("a stored board", () => {
  it("says which words it can have in it, and opens again with the same or with fewer", () => {
    const room = roomOf(board());
    expect(room.start().words).toBe(KNOWS);
    expect(room.wrong).toEqual([]);
    for (const words of [undefined, 0, KNOWS]) {
      const { text, words: now } = roomOf({
        ...board(),
        ...(words !== undefined && { words }),
      }).start();
      expect([text, now]).toEqual([room.start().text, KNOWS]);
    }
  });

  it("doesn't open when a newer version has written it, and code can tell", () => {
    let why: unknown;
    try {
      roomOf(NEWER);
    } catch (error) {
      why = error;
    }
    expect(why).toBeInstanceOf(NewerBoard);
    // Two copies of this package in one app don't share a class. And as JSON, it's what a page wants to hear.
    expect(why).toMatchObject({ isNewer: true, name: "NewerBoard" });
    expect(clone(why)).toMatchObject({ isNewer: true });
    expect((why as Error).message).toContain(`number ${KNOWS + 1}`);
  });

  it("is only there to look at without a server, and whoever keeps it again keeps all of it", async () => {
    const wire = alone(NEWER);
    const heard: unknown[] = [];
    const page = new Strokes(wire, { say: (what) => heard.push(what), settle: () => {} });
    page.open();
    page.make(add("Mine"));
    expect([page.isOld, page.copy.mine, heard]).toEqual([true, [], [LOAD_AGAIN]]);
    // Neither can anybody else, such as an agent.
    const sent = { id: "e1", page: "agent:eve:1", at: 7, changes: add("Hers") };
    expect(await wire.seat({ id: "eve", name: "Eve" }).send(sent)).toEqual({ wrong: [LOAD_AGAIN] });
    const kept: unknown[] = [];
    wire.follow((item) => kept.push(item))();
    expect([...kept, wire.start()]).toEqual([NEWER, NEWER]);
    // One can still talk about what is there.
    wire.talks.say(ada, { id: "t1", thread: "t1", says: "Oh", on: ["Home.Head"] });
    expect(wire.talks.threads).toHaveLength(1);
  });

  it("doesn't open either when nobody can say what its number means", () => {
    for (const words of ["two", {}, Number.NaN, [1, 2]]) {
      expect(() => roomOf(board({ words: words as number })), String(words)).toThrow(NewerBoard);
    }
  });
});

describe("what a room can't read although the number is right", () => {
  /** Somebody has changed the text by hand, and written something beside it that nobody knows. */
  const byHand = board({
    text: `${BEGIN}  Badge: 30 wide, shines\nHome.Head -> Home.Nowhere\n`,
    beside: {
      notes: [
        { id: "r1", says: "Why?", on: "Home.Head", color: "red" },
        { id: "w1", says: "Look", step: { n: 1, looks: ["Home"], glides: true } },
      ],
      moods: ["calm"],
    } as unknown as Beside,
    words: KNOWS,
  });

  it("is told, with its line and the reason", () => {
    const { wrong } = roomOf(byHand);
    expect(wrong).toEqual([
      { line: 0, what: 'beside: unknown field "moods"' },
      { line: 0, what: 'note "r1": unknown field "color"' },
      ...readText(byHand.text).wrong,
    ]);
    expect(wrong.map(({ line }) => line)).toEqual([0, 0, 4, 5]);
  });

  it("stays with the board, however often the server starts again, until somebody takes it out", () => {
    const original = { text: byHand.text, beside: byHand.beside };
    let room = roomOf(byHand);
    room.take({ id: "a1", page: "a", at: 0, changes: add("Foot") }, ada);
    for (let k = 0; k < 3; k++) {
      expect(room.start().original).toEqual(original);
      room = roomOf(clone(room.start()));
      // All that is in its text now can be read.
      expect(room.wrong).toEqual([]);
      expect(room.notes.get("w1")?.step).toEqual({ n: 1, looks: ["Home"], glides: true });
    }
    expect(room.start().text).toContain("Foot");
    const { original: _seen, ...seen } = room.start();
    expect(roomOf(seen).start()).not.toHaveProperty("original");
  });

  it("is nothing at all in a sound board, and then the board says nothing of it", () => {
    const { wrong } = roomOf(board({ beside: { notes: [{ id: "r1", says: "Hi" }] } }));
    expect(wrong).toEqual([]);
    expect(roomOf(board()).start()).not.toHaveProperty("original");
  });
});

/** One page at a line. Whatever the test puts into `way.heard` comes from the server. */
function pageAt(): { way: Way; page: Strokes; said: string[]; follows: () => number } {
  const [way, said] = [new Way("Ada"), [] as string[]];
  let follows = 0;
  const follow = way.follow.bind(way);
  way.follow = (heard) => {
    follows += 1;
    return follow(heard);
  };
  const page = new Strokes(way, { say: (what) => said.push(what), settle: () => {} });
  page.open();
  way.isUp = true;
  return { way, page, said, follows: () => follows };
}
/** The server takes all that this page has sent, and answers. */
async function serve(room: Room, way: Way): Promise<void> {
  await rest();
  while (way.there.length > 0) {
    const sent = way.there.shift() as Sent;
    const { stroke, ...answer } = room.take(sent, way.who);
    if (stroke) {
      way.heard(clone(stroke));
    }
    way.tell(sent.id, { n: stroke?.n, ...answer });
    way.back.shift()?.();
    // eslint-disable-next-line no-await-in-loop -- The next one only goes after that.
    await rest();
  }
}

describe("a page", () => {
  it("passes over what is neither a board nor a stroke", async () => {
    const room = roomOf(board());
    const { way, page, said, follows } = pageAt();
    const strange = [
      ...[null, undefined, 5, "ping", [], {}],
      ...[{ ping: true }, { text: "Ben is here" }, { words: 9 }, { changes: [], n: 1 }],
    ];
    const hear = (): void => strange.forEach((item) => way.heard(item as never));
    hear();
    expect(page.hasCome).toBe(false);
    way.heard(room.start());
    hear();
    page.make(add("Foot"));
    hear();
    await serve(room, way);
    expect(writeText(page.copy.shown)).toBe(writeText(room.tree));
    expect(room.start().text).toContain("Foot");
    expect([page.isOld, page.isWaiting, follows(), said]).toEqual([false, false, 1, []]);
  });

  it("asks for the whole board when somebody has done what it can't do", async () => {
    const room = roomOf(board());
    const { way, page, said, follows } = pageAt();
    way.heard(room.start());
    const glue = { do: "glue", box: "Home.Head", to: "Home.List" } as unknown as Change;
    way.heard({ n: 1, id: "b1", page: "b", by: ben, changes: [...add("Foot"), glue] });
    // Nothing of it is in the drawing, not even the half that it knows.
    expect(writeText(page.copy.shown)).toBe(BEGIN);
    expect([follows(), page.isWaiting]).toEqual([2, true]);
    page.make(add("Mine"));
    room.take({ id: "b1", page: "b", at: 0, changes: add("Foot") }, ben);
    way.heard(room.start());
    await serve(room, way);
    expect(page.copy.shown).toEqual(room.tree);
    expect(room.start().text).toMatch(/ {2}Mine\n {2}Foot\n$/);
    expect(said).toEqual([]);
  });

  it("shows what it can of a newer board, draws nothing on it, and hears no more of it", async () => {
    const { way, page, said } = pageAt();
    let left = 0;
    way.onLeave = () => (left += 1);
    expect(page.isOld).toBe(false);
    way.heard(NEWER);
    expect([page.isOld, page.hasCome, page.isWaiting]).toEqual([true, true, false]);
    expect(writeText(page.copy.shown)).toContain("Badge");
    expect(left).toBeGreaterThan(0);
    const before = page.copy.shown;
    expect(page.make(add("Mine"))).toBe(false);
    expect(page.make([], { places: { Home: [5, 5] } })).toBe(false);
    page.undo(false);
    page.undo(true);
    expect(page.copy.shown).toBe(before);
    expect(said).toEqual(Array.from({ length: 4 }, () => LOAD_AGAIN));
    await rest();
    expect(way.sent).toEqual([]);
  });

  it("brings nothing back that it can't know whole", () => {
    // A page that deletes a box keeps it for an undo. When the board comes from a newer server after that, the box may have
    // had more to it than this page has ever seen.
    const page = new Copy("a", board());
    page.make([{ do: "remove", box: "Home.List" }]);
    const sent = page.next() as Sent;
    page.ack(sent.id, { n: 1, wrong: [] });
    expect(page.canUndo()).toBe(true);
    const done = [sent.id];
    page.open({ ...NEWER, n: 1, text: BEGIN.replace(/ {2}List.*\n/, ""), done, since: 0 });
    expect([page.canUndo(), page.canUndo(true)]).toEqual([false, false]);
    expect(page.undo()).toEqual({ did: false, stays: [] });
    expect(writeText(page.shown)).not.toContain("List");
  });

  it("still sends what was drawn before the newer server came, and only then leaves", async () => {
    const room = roomOf(board());
    const { way, page, said } = pageAt();
    let isLeft = false;
    way.onLeave = () => {
      isLeft = true;
    };
    way.heard(room.start());
    page.make(add("One"));
    page.make(add("Two"));
    way.cut(true);
    way.broken.shift()?.();
    await rest();
    // The next version of the server knows more words, and all of the old ones.
    way.isUp = true;
    way.heard({ ...room.start(), words: KNOWS + 1 });
    expect([page.isOld, isLeft]).toEqual([true, false]);
    expect(page.make(add("Three"))).toBe(false);
    // Meanwhile, somebody with the next version says something about a box that this page doesn't know.
    const shines = { do: "set", box: "Home.Head", facts: { shines: true } } as unknown as Change;
    const { stroke } = room.take({ id: "b1", page: "b", at: 0, changes: add("Hers") }, ben);
    way.heard({ ...clone(stroke as NonNullable<typeof stroke>), changes: [shines] });
    expect(page.isWaiting).toBe(true);
    way.heard({ ...room.start(), words: KNOWS + 1 });
    await serve(room, way);
    expect(room.start().text).toMatch(/One\n {2}Two\n {2}Hers\n$/);
    expect([page.copy.mine.length, isLeft]).toEqual([0, true]);
    expect(said).toEqual([LEAVE_OPEN]);
  });

  it("keeps what was drawn when the server is too old for the board, until a newer one comes", async () => {
    const room = roomOf(board());
    const { way, page, said } = pageAt();
    let isLeft = false;
    way.onLeave = () => {
      isLeft = true;
    };
    way.heard(room.start());
    page.make(add("One"));
    page.make(add("Two"));
    await rest();
    // It has gone out, but this server can't store anything any more.
    way.there.length = 0;
    way.heard({ isNewer: true });
    way.heard({ isNewer: true });
    expect([page.isOld, page.isWaiting, isLeft]).toEqual([true, true, false]);
    expect(page.make(add("Three"))).toBe(false);
    await rest();
    expect(way.sent).toHaveLength(1);
    // The right one comes, over the same line.
    way.heard(room.start());
    expect([page.isOld, page.isWaiting]).toEqual([false, false]);
    await serve(room, way);
    expect(page.make(add("Three"))).toBe(true);
    await serve(room, way);
    expect(room.start().text).toMatch(/One\n {2}Two\n {2}Three\n$/);
    expect(said).toEqual([LEAVE_OPEN]);
    expect(isLeft).toBe(false);
  });

  it("leaves a newer board right away when `follow` says it before it's back", () => {
    const { way } = pageAt();
    let isLeft = false;
    way.follow = (heard) => {
      heard(NEWER);
      return () => {
        isLeft = true;
      };
    };
    const page = new Strokes(way, { say: () => {}, settle: () => {} });
    page.open();
    expect([page.isOld, isLeft]).toEqual([true, true]);
  });
});

describe("a stroke about a box that is gone", () => {
  const whole = `${BEGIN}  Box\n    Text: text "In"\nHome.Head -> Home.List\n`;
  /** What the server says when somebody has deleted `Home.Box` meanwhile. */
  function answerTo(changes: readonly Change[], more: Partial<Sent> = {}) {
    const room = roomOf(board({ text: whole }));
    room.take({ id: "b1", page: "b", at: 0, changes: [{ do: "remove", box: "Home.Box" }] }, ben);
    return room.take({ id: "a1", page: "a", at: 0, changes, ...more }, ada);
  }
  const box = "Home.Box";
  const gone: readonly (readonly [string, Change])[] = [
    ["set", { do: "set", box, facts: { wide: 5 } }],
    ["move", { do: "move", box, into: "Home.List" }],
    ["move into it", { do: "move", box: "Home.Head", into: box }],
    ["rename", { do: "rename", box, name: "Card" }],
    ["remove", { do: "remove", box }],
    ["add into it", { do: "add", into: box, box: { name: "New" } }],
    ["set what was in it", { do: "set", box: `${box}.Text`, facts: { words: "Hi" } }],
    ["connect", { do: "connect", arrow: { from: "Home.Head", to: box, does: "" } }],
    ["point to it", { do: "set", box: "Home.Head", facts: { over: box } }],
  ];
  it.each(gone)("says so in a field: %s", (_, change) => {
    expect(answerTo([change])).toMatchObject({ isGone: true });
    expect(answerTo([change])).not.toHaveProperty("stroke");
  });

  it("says nothing of it when something else is wrong as well, or all of it could be done", () => {
    const [[, lost]] = gone as [readonly [string, Change]];
    expect(answerTo([lost, { do: "set", box: "Home.Head", facts: { words: "" } }])).toMatchObject({
      isGone: true,
      stroke: { n: 2 },
    });
    const taken = add("List");
    expect(answerTo([lost, ...taken])).not.toHaveProperty("isGone");
    expect(answerTo([lost, ...taken])).toMatchObject({ isTaken: true });
    expect(answerTo([lost, ...add("No.pe")])).not.toHaveProperty("isGone");
    expect(answerTo(add("New"))).toEqual({ stroke: expect.anything(), wrong: [] });
  });

  it("is quiet for whoever drew it, however the server words it", async () => {
    for (const answer of [
      // The next version may say it in other words.
      { isGone: true, wrong: ["Die Box gibt es nicht mehr."] } as const,
      // One from before has only the sentence.
      { wrong: ['no box is called "Home.Box"'] },
    ]) {
      const { way, page, said } = pageAt();
      way.heard(board({ text: whole }));
      page.make([{ do: "set", box, facts: { wide: 5 } }]);
      way.tell((way.sent[0] as Sent).id, answer);
      way.back.shift()?.();
      // eslint-disable-next-line no-await-in-loop -- One server after the other.
      await rest();
      expect(said).toEqual([]);
      page.make(add("New", box));
      way.tell((way.sent[1] as Sent).id, answer);
      way.back.shift()?.();
      // eslint-disable-next-line no-await-in-loop -- One server after the other.
      await rest();
      expect(said).toEqual([
        '"Box" was deleted by someone else, so what you drew in it was left out.',
      ]);
      expect(page.copy.mine).toEqual([]);
    }
  });
});
