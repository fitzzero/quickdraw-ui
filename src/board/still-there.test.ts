// What somebody has drawn is still there, or can come back.
import { describe, expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entries } from "#bones/tree";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import { clone } from "#board/shaky";
import type { Sent } from "#board/wire";

const ada = { id: "ada", name: "Ada" };
const ben = { id: "ben", name: "Ben" };
const words = (box: string, says: string): readonly Change[] => [
  { do: "set", box, facts: { words: says } },
];
const add = (name: string, into = "Home"): readonly Change[] => [
  { do: "add", into, box: { name } },
];

describe("what somebody takes back", () => {
  const steps = (count: number): readonly string[] =>
    Array.from({ length: count }, (_, k) => `Flow.Step ${k}`);
  /** A page with so many boxes, and an arrow from each to the next one. */
  function flow(count: number, clock: () => number = () => 0): Room {
    const boxes = steps(count).map((path) => `  ${path.slice(5)}`);
    const arrows = steps(count).map((path, k, all) => `${path} -> ${all[(k + 1) % count]}`);
    const text = ["Flow: screen", ...boxes, "", ...arrows, ""].join("\n");
    return new Room({ n: 0, text, beside: {} }, clock);
  }
  const remove = (paths: readonly string[]): readonly Change[] =>
    paths.map((box) => ({ do: "remove", box }));
  /** Whatever this page has done goes to the room and comes back. */
  function send(page: Copy, room: Room): readonly string[] {
    const sent = page.next() as Sent;
    const { stroke, wrong } = room.take(sent, ada);
    if (stroke) {
      page.hear(clone(stroke));
    }
    page.ack(sent.id, { n: stroke?.n, wrong });
    return wrong;
  }

  it("comes back whole, also when that's far more changes than a stroke can have", () => {
    const room = flow(300);
    const page = new Copy("a", room.start());
    const before = room.tree;
    for (const act of [() => page.make(remove(steps(300))), () => page.undo()]) {
      act();
      expect(send(page, room)).toEqual([]);
    }
    expect(entries(room.tree)).toHaveLength(301);
    expect(new Set(room.tree.arrows)).toEqual(new Set(before.arrows));
    // And once more there and back.
    page.undo(true);
    expect(send(page, room)).toEqual([]);
    expect(entries(room.tree)).toHaveLength(1);
  });

  it("comes back after the server has begun anew as well, when that takes no longer than any stroke", () => {
    const [first, clock] = [flow(300), { time: 0, step: 0 }];
    const page = new Copy("a", first.start());
    page.make(remove(steps(300)));
    expect(send(page, first)).toEqual([]);
    const room = new Room(clone(first.start()), () => (clock.time += clock.step));
    page.open(clone(room.start()));
    clock.step = 10;
    page.undo();
    expect(send(page, room)).toEqual([expect.stringContaining("too much in one go")]);
    clock.step = 0;
    page.undo();
    expect(send(page, room)).toEqual([]);
    expect(entries(room.tree)).toHaveLength(301);
  });

  it("says why when it can't come back", () => {
    // Each box has an arrow to every other one, and all of those go with it.
    const names = Array.from({ length: 72 }, (_, k) => `B${k}`);
    const arrows = names.flatMap((one) =>
      names.flatMap((two) => (one === two ? [] : `Flow.${one} -> Flow.${two}`)),
    );
    const text = ["Flow: screen", ...names.map((name) => `  ${name}`), "", ...arrows, ""].join(
      "\n",
    );
    const page = new Copy("a", { n: 0, text, beside: {} });
    page.make(remove(["Flow"]));
    const why = "Taking that back needs more than 5,000 changes, and that's too much in one go.";
    expect(page.undo()).toEqual({ did: false, stays: [], why });
    expect(page.shown.boxes).toEqual([]);
  });

  it("is never late, and anything else that says `undoes` is a stroke like any other", () => {
    let [time, left] = [0, Infinity];
    const room = flow(20, () => (left-- > 0 ? time : (time += 5000)));
    const take = (changes: readonly Change[], id: string, isLate = true) => {
      left = isLate ? 2 : Infinity;
      return room.take({ id, page: "a", at: room.n, changes, undoes: "a1" }, ada);
    };
    room.take({ id: "a1", page: "a", at: 0, changes: remove(steps(3)) }, ada);
    const { changes } = room.undo("a") as { readonly changes: readonly Change[] };
    const late = { wrong: [expect.stringContaining("too much in one go")] };
    const other = steps(20)
      .slice(5, 9)
      .flatMap((box) => words(box, "x"));
    expect(take([...changes, ...add("More", "Flow")], "a2")).toEqual(late);
    expect(take(other, "a3")).toEqual(late);
    const many = Array.from({ length: 501 }, () => other)
      .flat()
      .slice(0, 501);
    expect(take(many, "a4", false).wrong).toEqual([
      "changes must be a list of at most 500 changes",
    ]);
    expect(take(changes, "a5")).toMatchObject({ stroke: { id: "a5" }, wrong: [] });
    // It's back already.
    expect(take([...changes], "a6")).not.toHaveProperty("stroke");
  });

  it("can be more than a page can have today, but never more than it had", () => {
    const rows = Array.from({ length: 2005 }, (_, k) => `  Row ${k}`);
    const room = new Room({ n: 0, text: ["Home", ...rows, ""].join("\n"), beside: {} }, () => 0);
    const take = (page: string, changes: readonly Change[], undoes?: string) =>
      room.take(
        { id: `${page}${room.n}`, page, at: room.n, changes, ...(undoes && { undoes }) },
        page === "a" ? ada : ben,
      );
    take("a", remove(["Home.Row 1", "Home.Row 2"]));
    // Also when the page has another name by now.
    take("b", [{ do: "rename", box: "Home", name: "Start" }]);
    expect(take("a", room.undo("a")?.changes ?? [], "a0")).toHaveProperty("stroke");
    expect(entries(room.tree)).toHaveLength(2006);
    // Somebody else has filled the place meanwhile.
    take("a", remove(Array.from({ length: 10 }, (_, k) => `Start.Row ${k + 10}`)));
    take("b", Array.from({ length: 4 }, (_, k) => add(`New ${k}`, "Start")).flat());
    const said = take("a", room.undo("a")?.changes ?? [], "a3");
    expect(said).toEqual({ wrong: [expect.stringContaining("Start has 2,000 boxes")] });
  });
});

it("tells whoever writes a remark at once when the board is full, and not only once the server hears of it", () => {
  const board = { n: 0, text: "Home: screen\n", beside: { places: { Home: [0, 0] as const } } };
  const page = new Copy("a", board);
  const remark = (id: number, letters: number) =>
    page.make([], { notes: [{ id: `n${id}`, says: "x".repeat(letters), at: [0, 0] }] });
  for (let k = 0; k < 49; k++) {
    expect(remark(k, 10_000).wrong).toEqual([]);
  }
  const full = [{ line: 1, what: expect.stringContaining("500,000 letters") }];
  expect(remark(49, 10_000).wrong).toEqual(full);
  expect([page.notes.size, page.mine.length]).toEqual([49, 49]);
  expect(remark(50, 9_000).wrong).toEqual([]);
});
