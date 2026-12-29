// A stroke's id only counts together with the page that it's from. So whatever another page calls its strokes, everybody's
// own strokes arrive, and only they themselves take them back.
import { describe, expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entries, type Tree } from "#bones/tree";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import { planOpenReconcile } from "#board/sync";
import type { Sent, Start, Stroke, Who } from "#board/wire";

const ADA: Who = { id: "ada", name: "Ada" };
const BEN: Who = { id: "ben", name: "Ben" };
const HOME: Start = { n: 0, text: "Home: screen\n", beside: {} };
const roomOf = (start: Start): Room =>
  new Room(JSON.parse(JSON.stringify(start)) as Start, () => 0);
const pathsOf = (tree: Tree): readonly string[] => entries(tree).map(({ path }) => path);
const add = (name: string): Change => ({ do: "add", into: "Home", box: { name } });

/** Sends what waits, and hears what came of it. */
function send(copy: Copy, room: Room, by: Who): Stroke | undefined {
  const sent = copy.next() as Sent;
  const { stroke, ...answer } = room.take(sent, by);
  hearAll(copy, room);
  copy.ack(sent.id, { ...(stroke && { n: stroke.n }), ...answer });
  return stroke;
}
const hearAll = (copy: Copy, room: Room): void =>
  room.since(copy.n).forEach(({ stroke }) => copy.hear(stroke));

/** Ada has drawn a first box, so everybody has heard an id of her page. `next(k)` is the one that comes `k` after it. */
function begin() {
  const room = roomOf(HOME);
  const ada = new Copy("page-ada", room.start());
  ada.make([add("First")]);
  const { id = "" } = send(ada, room, ADA) ?? {};
  const [own, run, count] = id.split(":");
  const next = (k: number): string => `${own}:${run}:${Number(count) + k}`;
  const bens = (as: string, ...changes: readonly Change[]): Sent => ({
    ...{ id: as, page: "page-ben", at: room.n, changes },
  });
  return { room, ada, next, bens };
}

describe("an id that another page has sent", () => {
  it("is no answer to one's own stroke, when that was refused or done", () => {
    const { room, ada, next, bens } = begin();
    expect(room.take(bens(next(1), { do: "remove", box: "None" }), BEN).wrong).toEqual([
      'no box is called "None"',
    ]);
    ada.make([add("Second")]);
    expect(send(ada, room, ADA)?.n).toBe(2);
    expect(room.take(bens(next(2), add("Bens")), BEN).stroke?.n).toBe(3);
    ada.make([add("Third")]);
    expect(send(ada, room, ADA)?.n).toBe(4);
    expect(pathsOf(room.tree)).toEqual([
      ...["Home", "Home.First", "Home.Second", "Home.Third", "Home.Bens"],
    ]);
    expect(pathsOf(ada.shown)).toEqual(pathsOf(room.tree));
  });

  it("takes nothing away that still waits on this page, whether it hears of it or opens anew", () => {
    for (const isOpened of [false, true]) {
      const { room, ada, next, bens } = begin();
      ada.make([add("Second")]);
      ada.make([add("Third")]);
      room.take(bens(next(1), add("Bens")), BEN);
      room.take(bens(next(2), add("More")), BEN);
      if (isOpened) {
        expect(ada.open(room.start())).toBeUndefined();
      } else {
        hearAll(ada, room);
      }
      expect(new Set(pathsOf(ada.shown))).toEqual(
        new Set(["Home", "Home.First", "Home.Bens", "Home.More", "Home.Second", "Home.Third"]),
      );
      expect([send(ada, room, ADA)?.n, send(ada, room, ADA)?.n]).toEqual([4, 5]);
      expect(pathsOf(room.tree)).toEqual(pathsOf(ada.shown));
      expect(ada.mine).toEqual([]);
    }
  });

  it("is still that one's after the server has started again", () => {
    const { room, ada, next, bens } = begin();
    const sent = bens(next(1), add("Bens"));
    room.take(sent, BEN);
    const again = roomOf(room.start());
    hearAll(ada, room);
    expect(ada.open(again.start())).toBeUndefined();
    ada.make([add("Second")]);
    expect(send(ada, again, ADA)?.n).toBe(3);
    // Ben's page has heard no answer, and asks once more. That one was done before.
    expect(again.take(sent, BEN)).toMatchObject({ stroke: { n: 2 }, wrong: [] });
    expect(again.n).toBe(3);
  });

  it("takes nothing back that isn't from the same page", () => {
    const { room, ada, next, bens } = begin();
    room.take({ ...bens("b", add("Bens")), undoes: next(0) }, BEN);
    hearAll(ada, room);
    expect(ada.canUndo()).toBe(true);
    expect(room.undo("page-ada")?.changes).toMatchObject([{ do: "remove", box: "Home.First" }]);
    ada.undo();
    send(ada, room, ADA);
    expect(pathsOf(room.tree)).toEqual(["Home", "Home.Bens"]);
  });

  it("keeps no words away that come back with one's own undo", () => {
    const { room, ada, bens } = begin();
    const nice = { id: "nice", says: "Nice", on: "Home.First" };
    room.take({ ...bens("b1"), beside: { notes: [nice] } }, BEN);
    hearAll(ada, room);
    ada.make([], { notes: [{ id: "nice", says: null }] });
    const { id = "" } = send(ada, room, ADA) ?? {};
    room.take({ ...bens("b2", add("Bens")), undoes: id }, BEN);
    hearAll(ada, room);
    ada.undo();
    send(ada, room, ADA);
    expect(room.notes.get("nice")).toEqual({ ...nice, by: "Ben" });
    expect(ada.notes.get("nice")).toEqual({ ...nice, by: "Ben" });
  });
});

it("does the strokes of two agents that count alike, and each of them once", () => {
  const room = roomOf(HOME);
  const [one, two] = ["one", "two"].map(
    (page): Sent => ({ id: "step 1", page, at: 0, changes: [add(`From ${page}`)] }),
  ) as [Sent, Sent];
  expect([room.take(one, ADA).stroke?.n, room.take(two, ADA).stroke?.n]).toEqual([1, 2]);
  const again = roomOf(room.start());
  for (const server of [room, again]) {
    expect([server.take(one, ADA).stroke?.n, server.take(two, ADA).stroke?.n]).toEqual([1, 2]);
    expect(server.take({ ...one, page: "three", changes: [add("New")] }, ADA).stroke?.n).toBe(3);
  }
});

it("goes by the id alone where an older version has stored the board", () => {
  const room = roomOf(HOME);
  const sent: Sent = { id: "step 1", page: "one", at: 0, changes: [add("Box")] };
  room.take(sent, ADA);
  const { from, ...older } = room.start();
  expect(from).toEqual({ 1: "one" });
  expect(roomOf(older).take(sent, ADA)).toMatchObject({ stroke: { n: 1, changes: [] }, wrong: [] });
});

it("goes through what waits once, however many of these a board has done already", () => {
  const [mine, popped] = [["a", "b", "c"].map((id) => ({ id, tracked: [] })), [] as string[]];
  const flying = { sent: undefined, isAnswered: false, since: [] };
  const start = { ...HOME, n: 2, done: ["a", "b"] };
  planOpenReconcile(start, 0, "page", new Set(), flying, mine, (id) => {
    popped.push(id);
    expect(popped.length).toBeLessThan(3);
  });
  expect(popped).toEqual(["a", "b"]);
});
