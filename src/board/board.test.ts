import { describe, expect, it } from "vitest";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import type { Newer } from "#board/stored";
import { AWAY_TOO_LONG } from "#board/sync";
import { alone, type Sent, type Start, type Stroke, type Who } from "#board/wire";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";
import { equal } from "#bones/tree";

const ADA: Who = { id: "ada", name: "Ada" };
const BEN: Who = { id: "ben", name: "Ben" };
const AGENT: Who = { id: "ada", name: "Helper", isAgent: true };

/** Delivers a page's next queued stroke to `room` and broadcasts the result to `pages`. */
function syncOne(page: Copy, who: Who, room: Room, pages: readonly Copy[]): void {
  const sent = page.next();
  if (!sent) {
    return;
  }
  const { stroke, ...answer } = room.take(sent, who);
  if (stroke) {
    for (const target of pages) {
      target.hear(stroke);
    }
  }
  page.ack(sent.id, { n: stroke?.n, ...answer });
}

describe("two at once (section 5 table)", () => {
  it("1. I rename a box while you make it wider: both count, and yours follows my new name", () => {
    const room = new Room(
      { n: 0, text: "Home: screen, 390 x 844\n  Box: 100 wide\n", beside: {} },
      () => 0,
    );
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ada.make([{ do: "rename", box: "Home.Box", name: "Title" }]);
    ben.make([{ do: "set", box: "Home.Box", facts: { wide: 280 } }]);
    const adaSent = ada.next() as Sent;
    const benSent = ben.next() as Sent;

    const first = room.take(adaSent, ADA);
    const second = room.take(benSent, BEN);
    expect(first.stroke?.n).toBe(1);
    expect(second.stroke?.n).toBe(2);

    for (const page of [ada, ben]) {
      page.hear(first.stroke as Stroke);
      page.hear(second.stroke as Stroke);
    }
    expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Title: 280 wide");
    expect(equal(ada.shown, room.tree)).toBe(true);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });

  it("2. I carry a box away while you draw into it: your box goes along", () => {
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  Card\n  Footer\n",
        beside: {},
      },
      () => 0,
    );
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ada.make([{ do: "move", box: "Home.Card", into: "Home.Footer" }]);
    ben.make([
      { do: "add", into: "Home.Card", box: { name: "Save", kind: "button", words: "Save" } },
    ]);
    const adaSent = ada.next() as Sent;
    const benSent = ben.next() as Sent;

    const first = room.take(adaSent, ADA);
    const second = room.take(benSent, BEN);
    for (const page of [ada, ben]) {
      page.hear(first.stroke as Stroke);
      page.hear(second.stroke as Stroke);
    }
    expect(writeText(room.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  Footer\n    Card\n      "Save": button',
    );
    expect(equal(ada.shown, room.tree)).toBe(true);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });

  it("3. we both rename a box or both give it a size: the later one counts, and both see the same", () => {
    const room = new Room(
      { n: 0, text: "Home: screen, 390 x 844\n  Box: 100 wide\n", beside: {} },
      () => 0,
    );
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ada.make([
      { do: "rename", box: "Home.Box", name: "First" },
      { do: "set", box: "Home.First", facts: { wide: 180 } },
    ]);
    ben.make([
      { do: "rename", box: "Home.Box", name: "Second" },
      { do: "set", box: "Home.Second", facts: { wide: 320 } },
    ]);
    const adaSent = ada.next() as Sent;
    const benSent = ben.next() as Sent;

    const first = room.take(adaSent, ADA);
    const second = room.take(benSent, BEN);
    for (const page of [ada, ben]) {
      page.hear(first.stroke as Stroke);
      page.hear(second.stroke as Stroke);
    }
    expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Second: 320 wide");
    expect(equal(ada.shown, room.tree)).toBe(true);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });

  it('4. we both draw a "Box" in the same place: one is "Box" and the other becomes "Box 2"', () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ada.make([
      { do: "add", into: "Home", box: { name: "Box", wide: 120 } },
      { do: "set", box: "Home.Box", facts: { high: 40 } },
    ]);
    ben.make([
      { do: "add", into: "Home", box: { name: "Box", wide: 200 } },
      { do: "set", box: "Home.Box", facts: { high: 80 } },
    ]);
    const adaSent = ada.next() as Sent;
    const benSent = ben.next() as Sent;

    const first = room.take(adaSent, ADA);
    const clash = room.take(benSent, BEN);
    expect(first.stroke?.n).toBe(1);
    expect(clash.isTaken).toBe(true);
    expect(clash.stroke).toBeUndefined();

    ada.hear(first.stroke as Stroke);
    ben.hear(first.stroke as Stroke);
    ben.refused(benSent.id, true);

    syncOne(ben, BEN, room, [ada, ben]);
    expect(writeText(room.tree).trim()).toBe(
      "Home: screen, 390 x 844\n  Box: 120 x 40\n  Box 2: 200 x 80",
    );
    expect(equal(ada.shown, room.tree)).toBe(true);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });

  it('5. I delete what you are typing in or carrying: refused with "Ben is typing in Title right now", then works after', () => {
    let now = 1000;
    const room = new Room(
      {
        n: 0,
        text: 'Home: screen, 390 x 844\n  Head\n    Title: title "Chats"\n',
        beside: {},
      },
      () => now,
    );
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    room.hold({ box: "Home.Head.Title", does: "types" }, BEN, "p-ben");

    ada.make([{ do: "remove", box: "Home.Head.Title" }]);
    const tryDelete = ada.next() as Sent;
    now = 2500;
    const refused = room.take(tryDelete, ADA);
    expect(refused.stroke).toBeUndefined();
    expect(refused.wrong).toEqual(["Ben is typing in Title right now"]);
    ada.ack(tryDelete.id, refused);
    expect(equal(ada.shown, room.tree)).toBe(true);

    // My own agent shares my user id ("ada") on another page, and is still blocked by my hold.
    room.hold({ does: "looks" }, BEN, "p-ben");
    room.hold({ box: "Home.Head.Title", does: "types" }, ADA, "p-ada");
    const agentTry = room.take(
      {
        id: "agent:1",
        page: "p-agent",
        at: room.n,
        changes: [{ do: "remove", box: "Home.Head.Title" }],
      },
      AGENT,
    );
    expect(agentTry.stroke).toBeUndefined();
    expect(agentTry.wrong).toEqual(["Ada is typing in Title right now"]);
    room.leave("p-ada");

    // Deleting an ancestor of what Ben is carrying is also refused.
    room.hold({ box: "Home.Head.Title", does: "carries" }, BEN, "p-ben");
    ada.make([{ do: "remove", box: "Home.Head" }]);
    const tryParent = ada.next() as Sent;
    now = 3000;
    const refusedParent = room.take(tryParent, ADA);
    expect(refusedParent.wrong).toEqual(["Ben is carrying Title right now"]);
    ada.ack(tryParent.id, refusedParent);

    // Once Ben's page leaves (or lets go, or after 4 seconds), deleting works.
    room.leave("p-ben");
    ada.make([{ do: "remove", box: "Home.Head.Title" }]);
    syncOne(ada, ADA, room, [ada, ben]);
    expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Head");
  });

  it("gives a stroke back when it wants a name that a held box keeps, and the next one goes out", () => {
    const text = "Home: screen, 390 x 844\n  Ask\n  Ask 2\n\nShop: screen, 390 x 844\n";
    const room = new Room({ n: 0, text, beside: {} }, () => 0);
    const ada = new Copy("p-ada", room.start());
    room.hold({ box: "Home.Ask 2", does: "types" }, BEN, "p-ben");
    // Over there, that name is free. But the box stays where it is, beside the other "Ask".
    ada.make([
      { do: "move", box: "Home.Ask 2", into: "Shop" },
      { do: "rename", box: "Shop.Ask 2", name: "Ask" },
    ]);
    ada.make([{ do: "add", into: "Shop", box: { name: "Next" } }]);
    const sent = ada.next() as Sent;
    const { stroke, ...answer } = room.take(sent, ADA);
    expect([stroke, answer.isTaken]).toEqual([undefined, undefined]);
    expect(answer.wrong[0]).toBe("Ben is typing in Ask 2 right now");
    ada.ack(sent.id, answer);
    expect(writeText(ada.shown)).toBe(`${text}  Next\n`);
    // Ben goes away and has drawn nothing. So nothing else ever comes, and nobody may wait for that.
    room.leave("p-ben");
    syncOne(ada, ADA, room, [ada]);
    expect(writeText(room.tree)).toBe(`${text}  Next\n`);
    expect(ada.mine).toEqual([]);
  });

  it("lets go of a box when a page says nothing any more, by the clock of the room", () => {
    let now = 5000;
    const text = 'Home: screen, 390 x 844\n  "Save": button\n';
    const room = new Room({ n: 0, text, beside: {} }, () => now);
    const remove = (id: string): readonly string[] => {
      const changes = [{ do: "remove", box: "Home.Save" }] as const;
      return room.take({ id, page: "p-ada", at: 0, changes }, ADA).wrong;
    };
    const types = { box: "Home.Save", does: "types" } as const;
    room.hold(types, BEN, "p-ben");
    now += 3999;
    expect(remove("1")).toEqual(["Ben is typing in Save right now"]);
    // Whoever holds it says so again and again.
    room.hold(types, BEN, "p-ben");
    now += 3999;
    expect(remove("2")).toEqual(["Ben is typing in Save right now"]);
    now += 1;
    expect(remove("3")).toEqual([]);
  });

  it("says nothing about a box that only goes when it's empty, while somebody types in there", () => {
    const text = "Home: screen, 390 x 844\n  Row: row\n    Title\n  Empty\n";
    const room = new Room({ n: 0, text, beside: {} }, () => 0);
    const take = (id: string, ...changes: readonly Change[]): readonly string[] =>
      room.take({ id, page: "p-ada", at: room.n, changes }, ADA).wrong;
    room.hold({ box: "Home.Row.Title", does: "types" }, BEN, "p-ben");
    expect(take("1", { do: "remove", box: "Home.Row", ifEmpty: true })).toEqual([]);
    // Together with another change, as when a box is carried out of a row.
    const set = { do: "set", box: "Home.Empty", facts: { high: 40 } } as const;
    expect(take("2", set, { do: "remove", box: "Home.Row", ifEmpty: true })).toEqual([]);
    expect(writeText(room.tree)).toBe(text.replace("Empty", "Empty: 40 high"));
    // An empty one would really go.
    room.hold({ box: "Home.Empty", does: "types" }, BEN, "p-ben");
    expect(take("3", { do: "remove", box: "Home.Empty", ifEmpty: true })).toEqual([
      "Ben is typing in Empty right now",
    ]);
  });

  it("takes back that a page got a place, also when it never had one", () => {
    // As in a drawing that an agent has brought.
    const text = "Home: screen, 390 x 844\nShop: screen, 390 x 844\n";
    const at = [2000, 0] as const;
    for (const isHeard of [false, true]) {
      const room = new Room({ n: 0, text, beside: {} }, () => 0);
      const [ada, ben] = [new Copy("p-ada", room.start()), new Copy("p-ben", room.start())];
      const arrive = (): void => {
        for (let sent = ada.next(); sent; sent = ada.next()) {
          deliver(room, ada, ADA, [ada, ben], sent);
        }
      };
      ada.make([], { places: { Shop: at } });
      if (isHeard) {
        arrive();
      }
      expect(ada.undo().did).toBe(true);
      expect(ada.places.has("Shop"), `heard: ${isHeard}`).toBe(false);
      arrive();
      expect([room, ada, ben].map(({ places }) => places.has("Shop"))).toEqual([
        false,
        false,
        false,
      ]);
      ada.undo(true);
      arrive();
      expect([room, ada, ben].map(({ places }) => places.get("Shop"))).toEqual([at, at, at]);
    }
  });

  it("leaves a page where it is when somebody begins to need it while its owner takes it back", () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const [ada, ben] = [new Copy("p-ada", room.start()), new Copy("p-ben", room.start())];
    const at = [2000, 0] as const;
    const shop = { name: "Shop", kind: "screen", inside: [{ name: "Head", high: 60 }] } as const;
    ada.make([{ do: "add", box: shop }], { places: { Shop: at } });
    deliver(room, ada, ADA, [ada, ben]);
    // Both at once, and Ben's stroke is there first.
    ada.undo();
    ben.make([{ do: "add", into: "Home", box: { name: "Head", same: "Shop.Head" } }]);
    deliver(room, ben, BEN, [ada, ben]);
    deliver(room, ada, ADA, [ada, ben]);
    for (const { places } of [room, ada, ben]) {
      expect(places.get("Shop")).toEqual(at);
    }
    expect(equal(ada.shown, room.tree) && equal(ben.shown, room.tree)).toBe(true);
    expect(writeText(room.tree)).toContain("Head: same as Shop.Head");
  });

  it("does all that a hand does in one go or nothing, and each line of an agent by itself", () => {
    const text = "Home: screen, 390 x 844\n  Title: 40 high\n  List: 300 high\n";
    const changes: readonly Change[] = [
      { do: "add", into: "Home", box: { name: "Row", row: true }, place: "first" },
      { do: "move", box: "Home.Title", into: "Home.Row" },
      { do: "set", box: "Home.List", facts: { high: 400 } },
    ];
    const take = (by: Who): readonly [text: string, wrong: readonly string[]] => {
      const room = new Room({ n: 0, text, beside: {} }, () => 0);
      room.hold({ box: "Home.Title", does: "types" }, BEN, "p-ben");
      const { wrong } = room.take({ id: "1", page: "p", at: 0, changes }, by);
      return [writeText(room.tree), wrong];
    };
    const wrong = ["Ben is typing in Title right now"];
    expect(take(ADA)).toEqual([text, wrong]);
    const done = "Home: screen, 390 x 844\n  Row: row\n  Title: 40 high\n  List: 400 high\n";
    expect(take(AGENT)).toEqual([done, wrong]);
  });

  it("6. I delete what you changed a second ago: it goes, and my undo brings it back as you left it", () => {
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  Card: 100 wide\n  Target\n",
        beside: {},
      },
      () => 0,
    );
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ben.make([
      { do: "set", box: "Home.Card", facts: { wide: 260 } },
      { do: "add", into: "Home.Card", box: { name: "Save", kind: "button", words: "Save" } },
      { do: "connect", arrow: { from: "Home.Card.Save", to: "Home.Target", does: "opens" } },
    ]);
    syncOne(ben, BEN, room, [ada, ben]);
    const asBenLeftIt = writeText(room.tree);

    ada.make([{ do: "remove", box: "Home.Card" }]);
    syncOne(ada, ADA, room, [ada, ben]);
    expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Target");

    const undone = ada.undo();
    expect(undone).toEqual({ did: true, stays: [] });
    syncOne(ada, ADA, room, [ada, ben]);
    expect(writeText(room.tree)).toBe(asBenLeftIt);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });
});

describe("lost-answer retry deduplication (a stroke never happens twice)", () => {
  it('recognizes a retried stroke by id among the last 400 and never draws "Save" and "Save 2"', () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ada.make([{ do: "add", into: "Home", box: { name: "Save", kind: "button", words: "Save" } }]);
    const sent = ada.next() as Sent;

    // Server commits it at n = 1, but the answer to Ada is dropped on the wire.
    const committed = room.take(sent, ADA);
    expect(committed.stroke?.n).toBe(1);
    ben.hear(committed.stroke as Stroke);

    // Meanwhile Ben draws another box at n = 2.
    ben.make([
      { do: "add", into: "Home", box: { name: "Cancel", kind: "button", words: "Cancel" } },
    ]);
    syncOne(ben, BEN, room, [ben]);
    expect(room.n).toBe(2);

    // Ada reconnects (receiving Start at n = 2, which already contains "Save") and retries her unacknowledged stroke.
    ada.open(room.start());
    const retrySent = ada.retry() as Sent;
    expect(retrySent.id).toBe(sent.id);

    const retried = room.take(retrySent, ADA);
    expect(retried.isTaken).toBeUndefined();
    expect(retried.wrong).toEqual([]);
    expect(retried.stroke?.n).toBe(1);
    expect(room.n).toBe(2);

    ada.ack(retrySent.id, { n: retried.stroke?.n, wrong: retried.wrong });
    expect(ada.retry()).toBeUndefined();
    expect(ada.mine).toEqual([]);
    expect(writeText(room.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  "Save": button\n  "Cancel": button',
    );
    expect(writeText(ada.shown)).toBe(writeText(room.tree));
  });

  it('numbers mine as "Save 2" after reconnect when my send was lost before reaching the server and Ben took "Save"', () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    ada.make([{ do: "add", into: "Home", box: { name: "Save", kind: "button", words: "Save" } }]);
    const lostOnTheWay = ada.next() as Sent;
    expect(lostOnTheWay.id.startsWith("p-ada:")).toBe(true);

    // Ben commits "Save" at n = 1 while Ada's packet never arrived.
    ben.make([{ do: "add", into: "Home", box: { name: "Save", kind: "button", words: "Save" } }]);
    syncOne(ben, BEN, room, [ben]);

    // Ada reconnects at n = 1 and retries p-ada:1. Room has never seen p-ada:1, so it replies isTaken.
    ada.open(room.start());
    const attempt = room.take(ada.retry() as Sent, ADA);
    expect(attempt.isTaken).toBe(true);
    ada.ack(lostOnTheWay.id, { isTaken: true, wrong: attempt.wrong });

    // Ada now resends as "Save 2" under a fresh id.
    syncOne(ada, ADA, room, [ada, ben]);
    expect(writeText(room.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  "Save": button\n  Save 2: button "Save"',
    );
    expect(equal(ada.shown, room.tree)).toBe(true);
    expect(equal(ben.shown, room.tree)).toBe(true);
  });

  it("remembers the last 400 strokes and trims older ones", () => {
    const room = new Room(
      { n: 0, text: "Home: screen, 390 x 844\n  Box: 10 wide\n", beside: {} },
      () => 0,
    );
    for (let k = 1; k <= 405; k++) {
      const res = room.take(
        {
          id: `s:${k}`,
          page: "p-ada",
          at: k - 1,
          changes: [{ do: "set", box: "Home.Box", facts: { wide: 10 + k } }],
        },
        ADA,
      );
      expect(res.stroke?.n).toBe(k);
    }
    expect(room.since(0)).toHaveLength(400);
    expect(room.since(0)[0]?.stroke.n).toBe(6);

    // Stroke 6 is still within the last 400: recognized by id without advancing room.n.
    const withinWindow = room.take(
      {
        id: "s:6",
        page: "p-ada",
        at: 5,
        changes: [{ do: "set", box: "Home.Box", facts: { wide: 16 } }],
      },
      ADA,
    );
    expect(withinWindow.stroke?.n).toBe(6);
    expect(room.n).toBe(405);
  });
});

describe("per-page undo, beside remarks/places, and alone()", () => {
  it("undoes by page (never undoing my agent's boxes) and restores answered questions, places and redo", () => {
    const room = new Room({ n: 0, text: "", beside: {} }, () => 0);
    const person = new Copy("page-person", room.start());
    const agent = new Copy("page-agent", room.start());
    const all = [person, agent];

    // Person writes a board sentence and adds a placed page.
    person.make([], { notes: [{ id: "n1", says: "A small shop", at: [100, 40] }] });
    syncOne(person, ADA, room, all);
    person.make([{ do: "add", box: { name: "Orders", kind: "screen", wide: 390, high: 844 } }], {
      places: { Orders: [200, 120] },
    });
    syncOne(person, ADA, room, all);

    // Agent (same user id "ada", different page "page-agent") adds a box and asks a question on it.
    agent.make([{ do: "add", into: "Orders", box: { name: "Order", high: 80 } }], {
      notes: [{ id: "asks ada", says: "Open or done first?", on: "Orders.Order", asks: true }],
    });
    syncOne(agent, AGENT, room, all);

    // Person answers the agent's question.
    person.make([], {
      notes: [{ id: "asks ada", says: "Open first", on: "Orders.Order" }],
    });
    syncOne(person, ADA, room, all);
    expect(room.notes.get("asks ada")?.says).toBe("Open first");
    expect(room.notes.get("asks ada")?.asks).toBeUndefined();

    // Person undoes the answer: the agent's question returns with author + asks intact!
    expect(person.undo()).toEqual({ did: true, stays: [] });
    syncOne(person, ADA, room, all);
    expect(room.notes.get("asks ada")).toEqual({
      id: "asks ada",
      says: "Open or done first?",
      on: "Orders.Order",
      by: "Helper",
      asks: true,
    });
    // And the agent's box "Orders.Order" was NOT undone.
    expect(writeText(room.tree).trim()).toBe("Orders: screen, 390 x 844\n  Order: 80 high");

    // Redo puts the answer back.
    expect(person.undo(true)).toEqual({ did: true, stays: [] });
    syncOne(person, ADA, room, all);
    expect(room.notes.get("asks ada")?.says).toBe("Open first");

    // If the agent asks a brand-new question under the same id, undoing on person's page passes over the stale answer and undoes the next thing that can move (or tells why Orders stays).
    agent.make([], {
      notes: [{ id: "asks ada", says: "Include tax?", on: "Orders.Order", asks: true }],
    });
    syncOne(agent, AGENT, room, all);

    // Person's next undo passes over the superseded answer and reaches Orders (which stays because the agent added Order inside it), then the next undo removes the board sentence "A small shop"!
    const staysUndo = person.undo();
    expect(staysUndo).toEqual({ did: false, stays: ["Orders"] });
    const noteUndo = person.undo();
    expect(noteUndo).toEqual({ did: true, stays: [] });
    syncOne(person, ADA, room, all);
    expect(room.notes.has("n1")).toBe(false);
    expect(room.notes.get("asks ada")?.says).toBe("Include tax?");
  });

  it("carries places and remarks along on rename, and Room.undo works after a page reload", () => {
    const room = new Room({ n: 0, text: "", beside: {} }, () => 0);
    const page = new Copy("tab-1", room.start());

    page.make([{ do: "add", box: { name: "Orders", kind: "screen", wide: 390, high: 844 } }], {
      places: { Orders: [120, 80] },
      notes: [{ id: "n1", says: "Check empty state", on: "Orders" }],
    });
    syncOne(page, ADA, room, [page]);

    page.make([{ do: "rename", box: "Orders", name: "History" }]);
    syncOne(page, ADA, room, [page]);
    expect(room.places.get("History")).toEqual([120, 80]);
    expect(room.places.has("Orders")).toBe(false);
    expect(room.notes.get("n1")?.on).toBe("History");

    // Simulate reload: fresh Copy knows no local past, so Room.undo supplies the undo stroke.
    const reloaded = new Copy("tab-1", room.start());
    const fromServer = room.undo("tab-1");
    expect(fromServer?.changes).toEqual([{ do: "rename", box: "History", name: "Orders" }]);
    reloaded.make(fromServer?.changes ?? [], fromServer?.beside, {
      ...(fromServer?.undoes !== undefined && { undoes: fromServer.undoes }),
      isExact: true,
      kind: "undo",
    });
    syncOne(reloaded, ADA, room, [reloaded]);
    expect(writeText(room.tree).trim()).toBe("Orders: screen, 390 x 844");
    expect(room.places.get("Orders")).toEqual([120, 80]);
    expect(room.notes.get("n1")?.on).toBe("Orders");
  });

  it("runs a board without a server through alone()", async () => {
    const wire = alone("Home: screen, 390 x 844\n");
    const heard: (Start | Stroke | Newer)[] = [];
    const seenHands: string[] = [];
    const stopFollow = wire.follow((item) => {
      heard.push(item);
    });
    const stopHands = wire.hands((hand) => {
      seenHands.push(`${hand.by.name}:${hand.does ?? "idle"}`);
    });

    expect(heard).toHaveLength(1);
    expect("text" in (heard[0] as Start) && (heard[0] as Start).text.trim()).toBe(
      "Home: screen, 390 x 844",
    );

    const copy = new Copy("local", heard[0] as Start);
    copy.make([{ do: "add", into: "Home", box: { name: "Save", kind: "button", words: "Save" } }]);
    const sent = copy.next() as Sent;
    const reply = await wire.send(sent);
    expect(reply).toEqual({ n: 1, wrong: [] });
    expect(heard).toHaveLength(2);
    copy.hear(heard[1] as Stroke);
    copy.ack(sent.id, reply);

    // Retrying the exact same Sent over alone() returns n: 1 and does not emit a duplicate Stroke.
    const dupReply = await wire.send(sent);
    expect(dupReply).toEqual({ n: 1, wrong: [] });
    expect(heard).toHaveLength(2);

    wire.hand({ box: "Home.Save", does: "types", words: "Send" });
    expect(seenHands).toEqual(["You:types"]);
    // Each of them has a page of its own, and none says that its line could break.
    expect(wire.page).not.toBe(alone().page);
    expect(wire.line).toBeUndefined();

    stopFollow();
    stopHands();
  });
});

function deliver(room: Room, from: Copy, who: Who, all: readonly Copy[], sent = from.next()): void {
  if (!sent) {
    return;
  }
  const result = room.take(sent, who);
  if (result.stroke) {
    for (const one of all) {
      one.hear(result.stroke);
    }
    from.ack(sent.id, { n: result.stroke.n, wrong: result.wrong });
    return;
  }
  from.refused(sent.id, result.isTaken === true);
}

describe("server-truth undo, unmerged hand movements, reconnects, and stale strokes", () => {
  it('undoes my numbered box ("Box 2") or rename ("Save 2") and never removes the other hand\'s "Box" or "Save"', () => {
    for (const wide of [undefined, 40]) {
      const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
      const ada = new Copy("a", room.start());
      const ben = new Copy("b", room.start());
      ada.make([{ do: "add", into: "Home", box: { name: "Box" } }]);
      ben.make([
        { do: "add", into: "Home", box: { name: "Box", ...(wide !== undefined && { wide }) } },
      ]);
      const benFirst = ben.next() as Sent;
      deliver(room, ada, ADA, [ada, ben]);
      deliver(room, ben, BEN, [ada, ben], benFirst);
      deliver(room, ben, BEN, [ada, ben]);
      expect(ben.undo()).toMatchObject({ did: true, stays: [] });
      deliver(room, ben, BEN, [ada, ben]);
      expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Box");
      expect(equal(ada.shown, room.tree)).toBe(true);
      expect(equal(ben.shown, room.tree)).toBe(true);
    }

    // Scene 3: my stroke still waits locally when Ada's "Box" arrives, then I undo.
    const waitingRoom = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const adaW = new Copy("a", waitingRoom.start());
    const benW = new Copy("b", waitingRoom.start());
    adaW.make([{ do: "add", into: "Home", box: { name: "Box" } }]);
    benW.make([{ do: "add", into: "Home", box: { name: "Box" } }]);
    deliver(waitingRoom, adaW, ADA, [adaW, benW]);
    expect(writeText(benW.shown).trim()).toBe("Home: screen, 390 x 844\n  Box\n  Box 2");
    expect(benW.undo()).toMatchObject({ did: true, stays: [] });
    expect(writeText(benW.shown).trim()).toBe("Home: screen, 390 x 844\n  Box");
    deliver(waitingRoom, benW, BEN, [adaW, benW]);
    deliver(waitingRoom, benW, BEN, [adaW, benW]);
    expect(writeText(waitingRoom.tree).trim()).toBe("Home: screen, 390 x 844\n  Box");

    // Scene 4: both rename to "Save", mine becomes "Save 2", then I undo.
    const renameRoom = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  One\n  Two\n",
        beside: {},
      },
      () => 0,
    );
    const adaR = new Copy("a", renameRoom.start());
    const benR = new Copy("b", renameRoom.start());
    adaR.make([{ do: "rename", box: "Home.One", name: "Save" }]);
    benR.make([{ do: "rename", box: "Home.Two", name: "Save" }]);
    const benRenameFirst = benR.next() as Sent;
    deliver(renameRoom, adaR, ADA, [adaR, benR]);
    deliver(renameRoom, benR, BEN, [adaR, benR], benRenameFirst);
    deliver(renameRoom, benR, BEN, [adaR, benR]);
    expect(writeText(benR.shown).trim()).toBe("Home: screen, 390 x 844\n  Save\n  Save 2");
    // The box has its old name again, and whoever has selected it wants to know.
    const moved = new Map([["Home.Save 2", "Home.Two"]]);
    expect(benR.undo()).toEqual({ did: true, stays: [], moved });
    deliver(renameRoom, benR, BEN, [adaR, benR]);
    expect(writeText(renameRoom.tree).trim()).toBe("Home: screen, 390 x 844\n  Save\n  Two");
  });

  it("knows whether there is something to take back, and to do again", () => {
    const copy = new Copy("a");
    const can = (): readonly boolean[] => [copy.canUndo(), copy.canUndo(true)];
    expect(can()).toEqual([false, false]);
    copy.make([{ do: "add", box: { name: "Home", kind: "screen" } }]);
    expect(can()).toEqual([true, false]);
    copy.undo();
    expect(can()).toEqual([false, true]);
    copy.undo(true);
    expect(can()).toEqual([true, false]);
    // Whoever does something else can't do the old thing again.
    copy.undo();
    copy.make([{ do: "add", box: { name: "Shop", kind: "screen" } }]);
    expect(can()).toEqual([true, false]);
  });

  it("keeps each hand movement as its own stroke while one is on its way, and keeps a renamed box another hand filled", () => {
    // Scene 5: three strokes while the first is in flight -> one undo removes only "Three".
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const ada = new Copy("a", room.start());
    const ben = new Copy("b", room.start());
    ben.make([{ do: "add", into: "Home", box: { name: "One" } }]);
    const first = ben.next() as Sent;
    ben.make([{ do: "add", into: "Home", box: { name: "Two" } }]);
    ben.make([{ do: "add", into: "Home", box: { name: "Three" } }]);
    deliver(room, ben, BEN, [ada, ben], first);
    deliver(room, ben, BEN, [ada, ben]);
    expect(writeText(ben.shown).trim()).toBe("Home: screen, 390 x 844\n  One\n  Two\n  Three");
    expect(ben.undo()).toMatchObject({ did: true, stays: [] });
    expect(writeText(ben.shown).trim()).toBe("Home: screen, 390 x 844\n  One\n  Two");

    // Scene 6: Ben adds Box and renames it to Shop, Ada draws Cart inside Shop, Ben undoes twice.
    const shared = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    const adaS = new Copy("a", shared.start());
    const benS = new Copy("b", shared.start());
    benS.make([{ do: "add", into: "Home", box: { name: "Box" } }]);
    deliver(shared, benS, BEN, [adaS, benS]);
    benS.make([{ do: "rename", box: "Home.Box", name: "Shop" }]);
    deliver(shared, benS, BEN, [adaS, benS]);
    adaS.make([{ do: "add", into: "Home.Shop", box: { name: "Cart" } }]);
    deliver(shared, adaS, ADA, [adaS, benS]);

    expect(benS.undo()).toMatchObject({ did: true, stays: [] });
    deliver(shared, benS, BEN, [adaS, benS]);
    expect(benS.undo()).toEqual({ did: false, stays: ["Home.Box"] });
    expect(writeText(shared.tree).trim()).toBe("Home: screen, 390 x 844\n  Box\n    Cart");
  });

  it("follows missed renames via Start.moved on reconnect (waiting, in-flight, and undo) and drops waiting work past 400 strokes", () => {
    // Scene a + pre-disconnect undo: Ben swaps One -> Shop and Two -> One while I am offline.
    const room = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  One\n  Two\n",
        beside: {},
      },
      () => 0,
    );
    const me = new Copy("me", room.start());
    me.make([{ do: "set", box: "Home.One", facts: { high: 60 } }]);
    deliver(room, me, ADA, [me]);

    // Connection drops: I widen One and draw Mine into it while Ben renames One -> Shop and Two -> One.
    me.make([{ do: "set", box: "Home.One", facts: { wide: 100 } }]);
    me.make([{ do: "add", into: "Home.One", box: { name: "Mine" } }]);
    room.take(
      { id: "b1", page: "ben", at: 1, changes: [{ do: "rename", box: "Home.One", name: "Shop" }] },
      BEN,
    );
    room.take(
      { id: "b2", page: "ben", at: 2, changes: [{ do: "rename", box: "Home.Two", name: "One" }] },
      BEN,
    );

    expect(me.open(room.start())).toBeUndefined();
    expect(writeText(me.shown).trim()).toBe(
      "Home: screen, 390 x 844\n  Shop: 100 x 60\n    Mine\n  One",
    );
    deliver(room, me, ADA, [me]);
    deliver(room, me, ADA, [me]);
    expect(writeText(room.tree).trim()).toBe(
      "Home: screen, 390 x 844\n  Shop: 100 x 60\n    Mine\n  One",
    );

    // Undoing all three of my strokes (including high: 60 from before the disconnect) targets Home.Shop, never Ben's Home.One.
    for (let k = 0; k < 3; k++) {
      expect(me.undo()).toMatchObject({ did: true, stays: [] });
      deliver(room, me, ADA, [me]);
    }
    expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Shop\n  One");

    // Scene b: first offline stroke was already on its way when the connection dropped.
    const inFlightRoom = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  One\n  Two\n",
        beside: {},
      },
      () => 0,
    );
    const tab = new Copy("tab", inFlightRoom.start());
    tab.make([{ do: "set", box: "Home.One", facts: { wide: 100 } }]);
    tab.next();
    tab.make([{ do: "add", into: "Home.One", box: { name: "Mine" } }]);
    inFlightRoom.take(
      { id: "x1", page: "ben", at: 0, changes: [{ do: "rename", box: "Home.One", name: "Shop" }] },
      BEN,
    );
    inFlightRoom.take(
      { id: "x2", page: "ben", at: 1, changes: [{ do: "rename", box: "Home.Two", name: "One" }] },
      BEN,
    );
    expect(tab.open(inFlightRoom.start())).toBeUndefined();
    deliver(inFlightRoom, tab, ADA, [tab], tab.retry());
    deliver(inFlightRoom, tab, ADA, [tab]);
    expect(writeText(inFlightRoom.tree).trim()).toBe(
      "Home: screen, 390 x 844\n  Shop: 100 wide\n    Mine\n  One",
    );

    // The server doesn't know any more what has happened since then. So they're left out rather than landing by guess.
    tab.make([{ do: "set", box: "Home.Shop", facts: { high: 200 } }]);
    for (let k = 0; k < 405; k++) {
      inFlightRoom.take(
        {
          id: `long:${k}`,
          page: "ben",
          at: inFlightRoom.n,
          changes: [{ do: "set", box: "Home.One", facts: { wide: 10 + k } }],
        },
        BEN,
      );
    }
    const warning = tab.open(inFlightRoom.start());
    expect(warning).toBe(AWAY_TOO_LONG);
    expect(tab.mine).toEqual([]);
  });

  it("returns undefined from treeAt and refuses strokes older than the 400-stroke window", () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n  A\n", beside: {} }, () => 0);
    room.take(
      { id: "r0", page: "ben", at: 0, changes: [{ do: "set", box: "Home.A", facts: { wide: 1 } }] },
      BEN,
    );
    for (let k = 0; k < 300; k++) {
      room.take(
        {
          id: `f:${k}`,
          page: "ben",
          at: room.n,
          changes: [{ do: "set", box: "Home.A", facts: { wide: 2 + k } }],
        },
        BEN,
      );
    }
    room.take(
      {
        id: "swap",
        page: "ben",
        at: room.n,
        changes: [
          { do: "rename", box: "Home.A", name: "B" },
          { do: "add", into: "Home", box: { name: "A", high: 5 } },
        ],
      },
      BEN,
    );
    for (let k = 0; k < 200; k++) {
      room.take(
        {
          id: `g:${k}`,
          page: "ben",
          at: room.n,
          changes: [{ do: "set", box: "Home.B", facts: { wide: 1000 + k } }],
        },
        BEN,
      );
    }

    expect(room.treeAt(1)).toBeUndefined();
    expect(room.treeAt(room.n - 400)).toBeDefined();
    const stale = room.take(
      {
        id: "agent:stale",
        page: "p-agent",
        at: 1,
        changes: [{ do: "set", box: "Home.A", facts: { high: 77 } }],
      },
      AGENT,
    );
    expect(stale.stroke).toBeUndefined();
    expect(stale.wrong).toEqual([
      "Too much has changed since stroke 1; read the board again first.",
    ]);
    expect(writeText(room.tree).trim()).toBe(
      "Home: screen, 390 x 844\n  B: 1199 wide\n  A: 5 high",
    );
  });
});

const cloneStart = (room: Room): Start => JSON.parse(JSON.stringify(room.start())) as Start;

describe("server restarts, rollback detection, and Start size", () => {
  it("carries on across a JSON restart in the middle of a stroke without duplicates or lost waiting work", () => {
    const room1 = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  One\n  Two\n",
        beside: {},
      },
      () => 0,
    );
    const ada = new Copy("ada", cloneStart(room1));
    const ben = new Copy("ben", cloneStart(room1));

    // Ada sends s1 (committed on room1, but the answer is lost when room1 restarts) and queues s2 behind it.
    ada.make([
      { do: "add", into: "Home.One", box: { name: "Save", kind: "button", words: "Save" } },
    ]);
    const s1 = ada.next() as Sent;
    ada.make([{ do: "set", box: "Home.One.Save", facts: { wide: 140 } }]);

    const first = room1.take(s1, ADA);
    expect(first.stroke?.n).toBe(1);
    ben.hear(first.stroke as Stroke);

    // Ben swaps One -> Shop and Two -> One before room1 restarts.
    ben.make([{ do: "rename", box: "Home.One", name: "Shop" }]);
    deliver(room1, ben, BEN, [ben]);
    ben.make([{ do: "rename", box: "Home.Two", name: "One" }]);
    deliver(room1, ben, BEN, [ben]);
    expect(room1.n).toBe(3);

    // Deploy: new Room boots solely from JSON-serialized room1.start().
    const room2 = new Room(cloneStart(room1), () => 0);
    expect(room2.treeAt(3)).toBeDefined();
    expect(room2.treeAt(2)).toBeUndefined();
    expect(room2.undo("ben")).toBeUndefined();

    expect(ada.open(cloneStart(room2))).toBeUndefined();
    expect(ben.open(cloneStart(room2))).toBeUndefined();
    // Even before retry() resolves, Ada sees Save once (widened to 140) inside Shop, never "Save 2".
    expect(writeText(ada.shown).trim()).toBe(
      'Home: screen, 390 x 844\n  Shop\n    "Save": button, 140 wide\n  One',
    );

    // Ada retries s1: room2 recognizes s1.id from before the restart without doing it twice.
    const retry = ada.retry() as Sent;
    const dup = room2.take(retry, ADA);
    expect(dup.stroke?.n).toBe(1);
    expect(dup.wrong).toEqual([]);
    expect(room2.n).toBe(3);
    ada.ack(retry.id, { n: dup.stroke?.n, wrong: dup.wrong });

    // Ada's waiting s2 now goes out and lands on Home.Shop.Save.
    deliver(room2, ada, ADA, [ada, ben]);
    expect(room2.n).toBe(4);
    expect(writeText(room2.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  Shop\n    "Save": button, 140 wide\n  One',
    );
    expect(equal(ada.shown, room2.tree)).toBe(true);
    expect(equal(ben.shown, room2.tree)).toBe(true);

    // Also verify an in-flight stroke that had NOT reached room1 before the restart still follows pre-restart moves on room2.
    const lateOnOldBase = room2.take(
      {
        id: "ben:late",
        page: "other",
        at: 1,
        changes: [{ do: "set", box: "Home.One", facts: { high: 300 } }],
      },
      BEN,
    );
    expect(lateOnOldBase.stroke?.n).toBe(5);
    expect(writeText(room2.tree).trim()).toBe(
      'Home: screen, 390 x 844\n  Shop: 300 high\n    "Save": button, 140 wide\n  One',
    );
  });

  it("notices a board that went back after a crash even when stroke numbers match or advance past", () => {
    const room1 = new Room(
      {
        n: 0,
        text: "Home: screen, 390 x 844\n  One\n  Two\n",
        beside: {},
      },
      () => 0,
    );
    const ada = new Copy("ada", cloneStart(room1));
    const cleo = new Copy("cleo", cloneStart(room1));
    const farWitness = new Copy("far", cloneStart(room1));

    // Strokes 1 and 2 are saved to disk.
    ada.make([{ do: "set", box: "Home.One", facts: { wide: 120 } }]);
    deliver(room1, ada, ADA, [ada, cleo, farWitness]);
    ada.make([{ do: "set", box: "Home.Two", facts: { wide: 140 } }]);
    deliver(room1, ada, ADA, [ada, cleo, farWitness]);
    const savedOnDisk = cloneStart(room1);
    expect(savedOnDisk.n).toBe(2);

    // Strokes 3 and 4 happen in memory before room1 crashes; Ada and farWitness hear them and queue waiting work.
    ada.make([{ do: "rename", box: "Home.One", name: "Lost" }]);
    deliver(room1, ada, ADA, [ada, farWitness]);
    ada.make([{ do: "add", into: "Home.Lost", box: { name: "Ghost" } }]);
    deliver(room1, ada, ADA, [ada, farWitness]);
    expect(ada.n).toBe(4);
    ada.make([{ do: "set", box: "Home.Lost.Ghost", facts: { high: 50 } }]);
    farWitness.make([{ do: "set", box: "Home.Lost", facts: { high: 90 } }]);

    // Cleo only received an HTTP ack for stroke 5 (confirmedN = 5) before hearing 3..5.
    cleo.make([{ do: "set", box: "Home.Two", facts: { high: 200 } }]);
    const cleoSent = cleo.next() as Sent;
    const cleoTook = room1.take(cleoSent, AGENT);
    expect(cleoTook.stroke?.n).toBe(5);
    cleo.ack(cleoSent.id, { n: 5, wrong: [] });

    // CRASH: room2 boots from savedOnDisk (n = 2), and Ben draws two different strokes so room2.n === 4 === ada.n!
    const room2 = new Room(savedOnDisk, () => 0);
    const ben = new Copy("ben", cloneStart(room2));
    ben.make([{ do: "rename", box: "Home.One", name: "Kept" }]);
    deliver(room2, ben, BEN, [ben]);
    ben.make([{ do: "set", box: "Home.Kept", facts: { wide: 260 } }]);
    deliver(room2, ben, BEN, [ben]);
    expect(room2.n).toBe(4);

    // Ada reconnects at the exact same stroke number (n = 4): rollback is noticed and waiting work is left out.
    const adaNotice = ada.open(cloneStart(room2));
    expect(adaNotice).toContain("went back");
    expect(adaNotice).toContain("waiting changes were left out");
    expect(ada.mine).toEqual([]);
    expect(equal(ada.shown, room2.tree)).toBe(true);

    // Cleo (at oldN = 2, but holding ack confirmedN = 5) also notices the rollback even after room2 reaches n = 5.
    ben.make([{ do: "set", box: "Home.Two", facts: { high: 88 } }]);
    deliver(room2, ben, BEN, [ben]);
    expect(room2.n).toBe(5);
    const cleoNotice = cleo.open(cloneStart(room2));
    expect(cleoNotice).toContain("went back");
    expect(cleo.mine).toEqual([]);

    // Even 60 strokes later (past the recent id window), farWitness notices via runs that stroke 4 rolled back.
    for (let k = 0; k < 60; k++) {
      room2.take(
        {
          id: `after:${k}`,
          page: "ben",
          at: room2.n,
          changes: [{ do: "set", box: "Home.Two", facts: { wide: 150 + k } }],
        },
        BEN,
      );
    }
    const farNotice = farWitness.open(cloneStart(room2));
    expect(farNotice).toContain("went back");
    expect(farWitness.mine).toEqual([]);
  });

  it("gives the same answer to a stroke that arrives twice, also when it was refused", () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n  Text\n", beside: {} }, () => 0);
    const add: Sent = {
      ...{ id: "ada:1", page: "ada", at: 0 },
      changes: [{ do: "add", into: "Home", box: { name: "Text" } }],
    };
    const first = room.take(add, ADA);
    expect(first.isTaken).toBe(true);
    // Whoever hears that gives the box another name. Meanwhile the old one is free again.
    const again: Sent = {
      ...add,
      id: "ada:2",
      changes: [{ ...add.changes[0], box: { name: "Text 2" } } as Change],
    };
    room.take(
      {
        id: "ben:1",
        page: "ben",
        at: 0,
        changes: [{ do: "rename", box: "Home.Text", name: "Head" }],
      },
      BEN,
    );
    expect(room.take(add, ADA)).toEqual(first);
    room.take(again, ADA);
    expect(writeText(room.tree)).toBe("Home: screen, 390 x 844\n  Head\n  Text 2\n");
  });

  it("knows from which run of the server a stroke is, also when its number comes twice", () => {
    const draw = (room: Room, name: string): void => {
      const changes = [{ do: "add", into: "Home", box: { name } }] as const;
      room.take({ id: name, page: "p", at: room.n, changes }, ADA);
    };
    const first = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    draw(first, "One");
    const kept = first.start();
    draw(first, "Two");
    draw(first, "Three");
    const [one, two] = [first.runAt(1), first.runAt(2)];
    expect(two).toBe(one);
    expect(one).toMatch(/\w/);
    // It crashed after the first stroke was kept. The second one is another drawing now, and so is its run.
    const again = new Room(JSON.parse(JSON.stringify(kept)), () => 0);
    expect(again.runAt(2)).toBeUndefined();
    draw(again, "Other");
    expect(again.runAt(1)).toBe(one);
    expect(again.runAt(2)).toMatch(/\w/);
    expect(again.runAt(2)).not.toBe(two);
    // After a restart that lost nothing, every stroke is still from the run it was from.
    const last = new Room(JSON.parse(JSON.stringify(again.start())), () => 0);
    expect([last.runAt(1), last.runAt(2)]).toEqual([one, again.runAt(2)]);
  });

  it("keeps Start metadata beside text, places, and remarks under 2 KB after 400 ordinary strokes", () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} }, () => 0);
    for (let k = 1; k <= 400; k++) {
      if (k <= 20) {
        room.take(
          {
            id: `p1:s1:${k}`,
            page: "p1",
            at: room.n,
            changes: [{ do: "add", into: "Home", box: { name: `Item ${k}`, wide: 100 } }],
          },
          ADA,
        );
      } else if (k % 25 === 0) {
        const idx = (k / 25) % 20 || 20;
        room.take(
          {
            id: `p2:s2:${k}`,
            page: "p2",
            at: room.n,
            changes: [{ do: "rename", box: `Home.Item ${idx}`, name: `Renamed ${k}` }],
          },
          BEN,
        );
      } else {
        room.take(
          {
            id: `p1:s1:${k}`,
            page: "p1",
            at: room.n,
            changes: [{ do: "set", box: "Home", facts: { high: 800 + (k % 40) } }],
          },
          ADA,
        );
      }
    }
    expect(room.n).toBe(400);
    const { text: _text, beside: _beside, ...meta } = room.start();
    const bytes = Buffer.byteLength(JSON.stringify(meta), "utf8");
    expect(meta.moved).toHaveLength(16);
    expect(bytes).toBeLessThan(2048);
  });
});
