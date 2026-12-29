// What people and agents say at a box: which strokes that makes, and where a remark is after others have drawn. A
// server and an agent go by these strokes, so they have to be exactly these.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { MEANS, widths } from "#board/fixture";
import { Room } from "#board/room";
import type { Beside, Note, Start, Stroke, Who, Wire } from "#board/wire";
import { remove, sayAt, takeAway } from "#web/board/changes";
import { Surface } from "#web/board/surface";

const [ADA, BEN]: readonly [Who, Who] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
];
const AGENT: Who = { id: "agent", name: "Ada's agent", isAgent: true };
const PAGE = `Lesson: screen, 390 x 844
  Day: field "Which day?"
  Save: button "Save"
Lessons: screen, 390 x 844
`;
const ASKED: Note = {
  ...{ id: "asked", says: "A weekday, or a date?", on: "Lesson.Day" },
  asks: true,
};

/** Ada's board, and a server that writes down every stroke. */
class Table {
  readonly said: string[] = [];
  readonly strokes: Stroke[] = [];
  readonly room = new Room({ n: 0, text: PAGE, beside: {} }, () => 0);
  readonly surface: Surface;
  private heard: (item: Start | Stroke) => void = () => {};

  constructor() {
    const wire: Wire = {
      page: "page of ada",
      follow: (heard) => {
        this.heard = heard;
        heard(this.room.start());
        return () => {};
      },
      send: (sent) => Promise.resolve(this.take(sent, ADA)),
      hand: () => {},
      hands: () => () => {},
    };
    const nothing = (): void => {};
    this.surface = new Surface(
      wire,
      { ...MEANS, wideOf: widths },
      { wake: nothing, refresh: nothing, follow: nothing, say: (what) => this.said.push(what) },
    );
    this.surface.strokes.open();
  }
  private take(
    sent: Parameters<Room["take"]>[0],
    by: Who,
  ): { readonly n?: number; readonly wrong: readonly string[] } {
    const { stroke, wrong } = this.room.take(sent, by);
    if (stroke) {
      this.strokes.push(stroke);
      this.heard(stroke);
    }
    return { ...(stroke && { n: stroke.n }), wrong };
  }
  /** Somebody else does something. */
  theirs(changes: readonly Change[], beside?: Beside, by: Who = BEN): void {
    const id = `${by.id}:${this.strokes.length}`;
    const sent = { id, page: `page of ${by.id}`, at: this.room.n, changes };
    expect(this.take({ ...sent, ...(beside && { beside }) }, by).wrong).toEqual([]);
  }
  /** What stands at which box, on her board and on the server. */
  get notes(): readonly (readonly [
    says: string,
    on: string | undefined,
    by: string | undefined,
  ])[] {
    const all = [this.surface.copy.notes, this.room.notes].map((notes) =>
      [...notes.values()].map(({ says, on, by }) => [says, on, by] as const),
    );
    expect(all[0]).toEqual(all[1]);
    return all[1] ?? [];
  }
}
/** The server has answered. */
const answered = async (): Promise<void> => {
  for (let k = 0; k < 4; k++) {
    await Promise.resolve();
  }
};

it("answers a question with one stroke, and that's exactly the question gone and a remark", async () => {
  const table = new Table();
  const { surface } = table;
  table.theirs([], { notes: [ASKED] }, AGENT);
  sayAt(surface, { id: "mine", on: "Lesson.Day", answers: "asked" }, "  The first one ");
  await answered();
  const { changes, beside, undoes } = table.strokes.at(-1) as Stroke;
  expect({ changes, beside, undoes }).toEqual({
    changes: [],
    beside: {
      notes: [
        { id: "asked", says: null },
        { id: "mine", says: "The first one", on: "Lesson.Day" },
      ],
    },
    undoes: undefined,
  });
  expect(table.notes).toEqual([["The first one", "Lesson.Day", "Ada"]]);
  // One undo takes the answer back, and the same question stands there again.
  surface.undo();
  await answered();
  expect([...table.room.notes.values()]).toEqual([{ ...ASKED, by: "Ada's agent" }]);
  expect(table.notes).toHaveLength(1);
  surface.undo(true);
  await answered();
  expect(table.notes).toEqual([["The first one", "Lesson.Day", "Ada"]]);
});

it("takes a question away without an answer, and that says nothing else", async () => {
  const table = new Table();
  table.theirs([], { notes: [ASKED] }, AGENT);
  takeAway(table.surface, "asked");
  await answered();
  expect(table.strokes.at(-1)?.beside).toEqual({ notes: [{ id: "asked", says: null }] });
  expect(table.notes).toEqual([]);
});

it("says nothing without words, and doesn't answer with them either", async () => {
  const table = new Table();
  table.theirs([], { notes: [ASKED] }, AGENT);
  sayAt(table.surface, { id: "mine", on: "Lesson.Day", answers: "asked" }, "  \n ");
  await answered();
  expect(table.strokes).toHaveLength(1);
  expect(table.notes).toHaveLength(1);
});

it("a remark goes along when its box is renamed, or carried to another page", async () => {
  const table = new Table();
  sayAt(table.surface, { id: "mine", on: "Lesson.Day" }, "Mondays only");
  await answered();
  table.theirs([{ do: "rename", box: "Lesson.Day", name: "Weekday" }]);
  expect(table.notes).toEqual([["Mondays only", "Lesson.Weekday", "Ada"]]);
  table.theirs([{ do: "move", box: "Lesson.Weekday", into: "Lessons", place: "last" }]);
  table.theirs([{ do: "rename", box: "Lessons", name: "Home" }]);
  expect(table.notes).toEqual([["Mondays only", "Home.Weekday", "Ada"]]);
});

it("remarks go with their box, and one undo brings all of it back, wherever its page is by then", async () => {
  const table = new Table();
  const { surface } = table;
  sayAt(surface, { id: "one", on: "Lesson.Day" }, "Mondays only");
  sayAt(surface, { id: "two", on: "Lesson" }, "This one first");
  await answered();
  table.theirs([], { notes: [ASKED] }, AGENT);
  surface.pick("Lesson.Day");
  remove(surface);
  await answered();
  expect(table.notes).toEqual([["This one first", "Lesson", "Ada"]]);
  // The next box with that name is another one. Nobody has said anything about it.
  table.theirs([{ do: "add", into: "Lesson", box: { name: "Day" } }]);
  expect(table.notes).toHaveLength(1);
  table.theirs([{ do: "remove", box: "Lesson.Day" }]);
  table.theirs([{ do: "rename", box: "Lesson", name: "One lesson" }]);
  surface.undo();
  await answered();
  expect(surface.has("One lesson.Day")).toBe(true);
  expect(table.notes).toEqual([
    ["This one first", "One lesson", "Ada"],
    ["Mondays only", "One lesson.Day", "Ada"],
    ["A weekday, or a date?", "One lesson.Day", "Ada's agent"],
  ]);
  // The same for a whole page.
  surface.pick("One lesson");
  remove(surface);
  await answered();
  expect(table.notes).toEqual([]);
  surface.undo();
  await answered();
  expect(table.notes).toHaveLength(3);
  expect(table.said).toEqual([]);
});

it("what was said at a part that another page shows goes along to that page", async () => {
  const table = new Table();
  const { surface } = table;
  table.theirs([{ do: "add", into: "Lessons", box: { name: "Again", same: "Lesson.Day" } }]);
  sayAt(surface, { id: "one", on: "Lesson.Day" }, "Mondays only");
  sayAt(surface, { id: "two", on: "Lesson.Save" }, "Too small");
  await answered();
  surface.pick("Lesson");
  remove(surface);
  await answered();
  expect(surface.has("Lesson")).toBe(false);
  expect(table.notes).toEqual([["Mondays only", "Lessons.Again", "Ada"]]);
  surface.undo();
  await answered();
  expect(table.notes).toEqual([
    ["Mondays only", "Lesson.Day", "Ada"],
    ["Too small", "Lesson.Save", "Ada"],
  ]);
});

it("an answer that comes too late is still a remark", async () => {
  const table = new Table();
  table.theirs([], { notes: [ASKED] }, AGENT);
  const late = { id: "late", on: "Lesson.Day", answers: "asked" };
  table.theirs([], {
    notes: [
      { id: "asked", says: null },
      { id: "first", says: "A date", on: "Lesson.Day" },
    ],
  });
  sayAt(table.surface, late, "A weekday");
  await answered();
  expect(table.strokes.at(-1)?.beside).toEqual({
    notes: [{ id: "late", says: "A weekday", on: "Lesson.Day" }],
  });
  expect(table.notes.map(([says]) => says)).toEqual(["A date", "A weekday"]);
});

it("says so when somebody else has deleted the box meanwhile", async () => {
  const table = new Table();
  table.theirs([{ do: "remove", box: "Lesson.Day" }]);
  sayAt(table.surface, { id: "mine", on: "Lesson.Day" }, "Mondays only");
  await answered();
  expect(table.said).toEqual(['"Day" was deleted by someone else.']);
  expect(table.notes).toEqual([]);
});
