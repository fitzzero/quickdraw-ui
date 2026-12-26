import { describe, expect, it } from "vitest";
import { alone, Copy, Room, type Sent, type Start, type Stroke, type Who } from "#board/index";
import { writeText } from "#bones/text";
import { equal } from "#bones/tree";

const ADA: Who = { id: "ada", name: "Ada" };
const BEN: Who = { id: "ben", name: "Ben" };
const AGENT: Who = { id: "ada", name: "Helper", isAgent: true };

/** Delivers a page's next queued stroke to `room` and broadcasts the result to `pages`. */
function syncOne(page: Copy, who: Who, room: Room, pages: readonly Copy[], time?: number): void {
  const sent = page.next();
  if (!sent) {
    return;
  }
  const { stroke, isTaken, wrong } = room.take(sent, who, time);
  if (stroke) {
    for (const target of pages) {
      target.hear(stroke);
    }
  }
  page.ack(sent.id, {
    ...(stroke && { n: stroke.n }),
    ...(isTaken && { isTaken }),
    wrong,
  });
}

describe("two at once (section 5 table)", () => {
  it("1. I rename a box while you make it wider: both count, and yours follows my new name", () => {
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n  Box: 100 wide\n", beside: {} });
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
    const room = new Room({
      n: 0,
      text: "Home: screen, 390 x 844\n  Card\n  Footer\n",
      beside: {},
    });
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
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n  Box: 100 wide\n", beside: {} });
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
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} });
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
    const room = new Room({
      n: 0,
      text: 'Home: screen, 390 x 844\n  Head\n    Title: title "Chats"\n',
      beside: {},
    });
    const ada = new Copy("p-ada", room.start());
    const ben = new Copy("p-ben", room.start());

    room.hold({ box: "Home.Head.Title", does: "types" }, BEN, 1000);

    ada.make([{ do: "remove", box: "Home.Head.Title" }]);
    const tryDelete = ada.next() as Sent;
    const refused = room.take(tryDelete, ADA, 2500);
    expect(refused.stroke).toBeUndefined();
    expect(refused.wrong).toEqual(["Ben is typing in Title right now"]);
    ada.ack(tryDelete.id, refused);
    expect(equal(ada.shown, room.tree)).toBe(true);

    // Deleting an ancestor of what Ben is carrying is also refused.
    room.hold({ box: "Home.Head.Title", does: "carries" }, BEN, 2600);
    ada.make([{ do: "remove", box: "Home.Head" }]);
    const tryParent = ada.next() as Sent;
    const refusedParent = room.take(tryParent, ADA, 3000);
    expect(refusedParent.wrong).toEqual(["Ben is carrying Title right now"]);
    ada.ack(tryParent.id, refusedParent);

    // Once Ben lets go (or after 4 seconds), deleting works.
    room.hold({ does: "looks" }, BEN, 3200);
    ada.make([{ do: "remove", box: "Home.Head.Title" }]);
    syncOne(ada, ADA, room, [ada, ben], 3300);
    expect(writeText(room.tree).trim()).toBe("Home: screen, 390 x 844\n  Head");
  });

  it("6. I delete what you changed a second ago: it goes, and my undo brings it back as you left it", () => {
    const room = new Room({
      n: 0,
      text: "Home: screen, 390 x 844\n  Card: 100 wide\n  Target\n",
      beside: {},
    });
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
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} });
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
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n", beside: {} });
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
    const room = new Room({ n: 0, text: "Home: screen, 390 x 844\n  Box: 10 wide\n", beside: {} });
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
    const room = new Room({ n: 0, text: "", beside: {} });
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
    const room = new Room({ n: 0, text: "", beside: {} });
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
    const heard: (Start | Stroke)[] = [];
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

    stopFollow();
    stopHands();
  });
});
