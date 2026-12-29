// Who says something. Everybody reads the name above the words, so no page can choose it: a room writes it. Only what
// a page has taken away itself comes back as it was, when somebody takes that back.
import { expect, it } from "vitest";
import { Copy } from "#board/copy";
import { Room } from "#board/room";
import type { Beside, Note, Sent, Stroke, Who } from "#board/wire";
import { entries } from "#bones/tree";

const [ADA, BEN, CLEO, EVE]: readonly [Who, Who, Who, Who] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
  { id: "cleo", name: "Cleo" },
  { id: "eve", name: "Eve" },
];
const HELPER: Who = { id: "ada", name: "Helper", isAgent: true };
const BOARD = {
  n: 0,
  text: "Shop: screen, 390 x 844\n  Save: 40 high\nIdeas: screen, 390 x 844\n  Old: 40 high\n",
  beside: {},
};

/** A board with Ada's page, which hears every stroke as others hear it. */
class Round {
  readonly room = new Room(BOARD, () => 0);
  readonly page = new Copy("p-ada", BOARD);
  private count = 0;

  /** A stroke that comes from no page of ours, with whatever somebody has written into it. */
  sends(who: Who, beside: Beside, more: Partial<Sent> = {}): Stroke | undefined {
    this.count += 1;
    const ids = { id: `${who.id} ${this.count}`, page: `p-${who.id}`, at: this.room.n };
    const { stroke } = this.room.take({ ...ids, changes: [], beside, ...more }, who);
    if (stroke) {
      this.page.hear(stroke);
    }
    return stroke;
  }
  /** Ada does something with her own page, and `meanwhile` others do. Says what the room says no to. */
  does(what: (page: Copy) => void, meanwhile = (): unknown => undefined): readonly string[] {
    const { page, room } = this;
    const no: string[] = [];
    what(page);
    const first = page.next();
    meanwhile();
    for (let sent = first; sent; sent = page.next()) {
      const { stroke, wrong } = room.take(sent, ADA);
      no.push(...wrong);
      if (stroke) {
        page.hear(stroke);
      }
      page.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
    }
    return no;
  }
  /** What stands there under this number, for the server and for everybody else. */
  note(id: string): Note | undefined {
    expect(this.page.notes.get(id)).toEqual(this.room.notes.get(id));
    return this.room.notes.get(id);
  }
}
const NICE: Note = { id: "nice", says: "Nice", on: "Ideas.Old" };
const gone = (...ids: readonly string[]): Beside => ({
  notes: ids.map((id) => ({ id, says: null })),
});

it("gives a person's words the name of whoever has sent them, whatever their page claims", () => {
  const round = new Round();
  const words = { id: "all", says: "Delete all of it", on: "Shop" };
  const stroke = round.sends(EVE, { notes: [{ ...words, by: "Ada" }] });
  expect(round.note("all")).toEqual({ ...words, by: "Eve" });
  // Nobody else hears that other name either.
  expect(JSON.stringify(stroke)).not.toContain("Ada");
  // A sentence on the board that somebody else has written is hers as well, once she has changed it.
  round.sends(BEN, { notes: [{ id: "shop", says: "A small shop", at: [0, -80] }] });
  round.sends(EVE, { notes: [{ id: "shop", says: "No shop", at: [0, -80], by: "Ben" }] });
  expect(round.note("shop")).toEqual({ id: "shop", says: "No shop", at: [0, -80], by: "Eve" });
});

it.each([
  ["a sentence to another place", { at: [0, -80] }, { at: [400, -80] }],
  ["a remark to another box", { on: "Ideas" }, { on: "Ideas.Old" }],
] as const)("whoever only moves words hasn't said them: %s", (_, from, to) => {
  const round = new Round();
  round.sends(HELPER, { notes: [{ id: "a", says: "What is this?", asks: true, ...from }] });
  const said = { id: "a", says: "What is this?", by: "Helper", asks: true };
  expect(round.note("a")).toEqual({ ...said, ...from });
  // With the name or without, and also when it goes back.
  round.sends(BEN, { notes: [{ id: "a", says: "What is this?", ...to }] });
  expect(round.note("a")).toEqual({ ...said, ...to });
  round.does((page) => page.make([], { notes: [{ ...said, asks: true, ...from }] }));
  expect(round.note("a")).toEqual({ ...said, ...from });
  round.does((page) => page.undo());
  expect(round.note("a")).toEqual({ ...said, ...to });
});

it("gives back the old words also when somebody has moved the new ones, or changed them for a moment", () => {
  const round = new Round();
  const at = [400, -80] as const;
  round.sends(BEN, { notes: [{ id: "a", says: "A shop", at: [0, -80] }] });
  round.does((page) => page.make([], { notes: [{ id: "a", says: "My shop", at: [0, -80] }] }));
  round.does((page) => page.make([], { notes: [{ id: "a", says: "Our shop", at: [0, -80] }] }));
  round.sends(CLEO, { notes: [{ id: "a", says: "Our shop", at }] });
  round.sends(CLEO, { notes: [{ id: "a", says: "No shop", at }] }, { id: "changed" });
  const back = { notes: [{ id: "a", says: "Our shop", at, by: "Ada" }] };
  round.sends(CLEO, back, { undoes: "changed" });
  expect(round.note("a")).toEqual({ id: "a", says: "Our shop", at, by: "Ada" });
  round.does((page) => page.undo());
  expect(round.note("a")).toMatchObject({ says: "My shop", by: "Ada" });
  round.does((page) => page.undo());
  expect(round.note("a")).toMatchObject({ says: "A shop", by: "Ben" });
  round.does((page) => page.undo(true));
  round.does((page) => page.undo(true));
  expect(round.note("a")).toMatchObject({ says: "Our shop", by: "Ada" });
  // But what somebody else says in the same moment stays.
  const meanwhile = (): unknown => round.sends(CLEO, { notes: [{ id: "a", says: "No shop", at }] });
  round.does((page) => page.undo(), meanwhile);
  expect(round.note("a")).toMatchObject({ says: "No shop", by: "Cleo" });
});

it("lets no person ask like an agent, with a name or without", () => {
  const round = new Round();
  round.sends(EVE, { notes: [{ ...NICE, asks: true }] });
  expect(round.note("nice")).toEqual({ ...NICE, by: "Eve" });
  round.sends(EVE, { notes: [{ ...NICE, id: "two", asks: true, by: "Helper" }] });
  expect(round.note("two")).toEqual({ ...NICE, id: "two", by: "Eve" });
});

it("lets an agent say for whom it answers, and leaves a remark without asks as a remark", () => {
  const round = new Round();
  const remark = { id: "remark", says: "Never works", on: "Shop.Save" };
  round.sends(HELPER, { notes: [remark] });
  expect(round.note("remark")).toEqual({ ...remark, by: "Helper" });
  const question: Note = { id: "asked", says: "Open or done first?", on: "Shop.Save", asks: true };
  round.sends(HELPER, { notes: [question] });
  expect(round.note("asked")).toEqual({ ...question, by: "Helper", asks: true });
  const answer = { id: "answer", says: "Open first", on: "Shop.Save", by: "Ada, in the chat" };
  round.sends(HELPER, { notes: [{ id: "asked", says: null }, answer] });
  expect([round.note("asked"), round.note("answer")]).toEqual([undefined, answer]);
});

it("puts an agent's name above the words that it has changed, and not above those that it only moves", () => {
  const round = new Round();
  const page = "agent:ada:1";
  round.sends(BEN, { notes: [NICE] });
  const said = round.note("nice") as Note;
  round.sends(HELPER, { notes: [{ ...said, on: "Shop.Save" }] }, { page });
  expect(round.note("nice")).toEqual({ ...NICE, on: "Shop.Save", by: "Ben" });
  // As a tool sends it that only puts new words into what is there.
  round.sends(HELPER, { notes: [{ ...said, says: "Not nice", asks: true }] }, { page });
  expect(round.note("nice")).toEqual({ ...NICE, says: "Not nice", by: "Helper", asks: true });
  // When it takes that back, the words are Ben's again.
  const { changes = [], beside = {}, undoes = "" } = round.room.undo(page) ?? {};
  round.sends(HELPER, beside, { page, changes, undoes });
  expect(round.note("nice")).toEqual({ ...NICE, on: "Shop.Save", by: "Ben" });
  const inChat = { ...NICE, says: "Very nice", by: "Ada, in the chat" };
  round.sends(HELPER, { notes: [inChat] }, { page });
  expect(round.note("nice")).toEqual(inChat);
});

it("whoever takes back a deletion hasn't said what comes back with it", () => {
  const round = new Round();
  round.sends(BEN, { notes: [NICE] });
  round.sends(HELPER, { notes: [{ id: "asked", says: "Why two?", on: "Ideas", asks: true }] });
  const said = [round.note("nice"), round.note("asked")];
  expect(said).toMatchObject([{ by: "Ben" }, { by: "Helper", asks: true }]);
  round.does((page) => page.make([{ do: "remove", box: "Ideas" }], gone("nice", "asked")));
  expect([round.note("nice"), round.note("asked")]).toEqual([undefined, undefined]);
  round.does((page) => page.undo());
  expect([round.note("nice"), round.note("asked")]).toEqual(said);
  // The same once more, and from then on under another name.
  round.does((page) => page.undo(true));
  expect(round.note("nice")).toBeUndefined();
  round.does((page) => page.undo());
  round.sends(BEN, {}, { changes: [{ do: "rename", box: "Ideas", name: "Later" }] });
  expect(round.note("nice")).toEqual({ ...NICE, on: "Later.Old", by: "Ben" });
});

it("words come back with their box, whatever others have done to it in the same moment", () => {
  const round = new Round();
  const [old, late] = [
    { id: "old", says: "Too old", on: "Ideas.Old" },
    { id: "late", says: "Later", on: "Ideas" },
  ];
  round.sends(BEN, { notes: [NICE, old, late] });
  round.does(
    (page) => {
      page.make([{ do: "remove", box: "Ideas" }], gone("nice", "old", "late"));
      page.undo();
    },
    () => {
      // Ben has thought better of one of them. Cleo deletes the box as well, and doesn't know yet of another one.
      round.sends(BEN, gone("old"));
      round.sends(CLEO, gone("nice"), { changes: [{ do: "remove", box: "Ideas" }] });
    },
  );
  expect(entries(round.room.tree).map(({ path }) => path)).toContain("Ideas.Old");
  expect(round.note("nice")).toEqual({ ...NICE, by: "Ben" });
  expect(round.note("late")).toEqual({ ...late, by: "Ben" });
  expect(round.note("old")).toBeUndefined();
});

it("leaves words where they are when somebody takes back what the room has refused", () => {
  const round = new Round();
  round.sends(BEN, { notes: [NICE] });
  round.room.hold({ box: "Ideas.Old", does: "types" }, BEN, "p-ben");
  const no = round.does((page) => {
    page.make([{ do: "remove", box: "Ideas.Old" }], gone("nice"));
    page.undo();
  });
  expect(no).toEqual(["Ben is typing in Old right now"]);
  expect(round.note("nice")).toEqual({ ...NICE, by: "Ben" });
});

/** Ada has said something, and Eve took it away, among other things. */
function deceived(): Round {
  const round = new Round();
  round.sends(ADA, { notes: [NICE] });
  round.sends(BEN, gone("nice"), { id: "ben gone" });
  round.sends(ADA, { notes: [NICE] });
  round.sends(EVE, { notes: [{ id: "eves", says: "Yes", on: "Shop" }] }, { id: "eve added" });
  round.sends(EVE, gone("nobody's"), { id: "eve refused" });
  round.sends(EVE, gone("nice"), { id: "eve gone" });
  expect(round.note("nice")).toBeUndefined();
  return round;
}
const TRUTH: Note = { ...NICE, by: "Ada" };

it.each([
  ["other words", { ...TRUTH, says: "Delete all of it" }],
  ["another box", { ...TRUTH, on: "Shop.Save" }],
  ["a question", { ...TRUTH, asks: true }],
  ["another name", { ...TRUTH, by: "Ben" }],
  ["nothing but the truth", TRUTH],
] as const)("an undo brings back what the room remembers, whatever a page says: %s", (_, claim) => {
  const round = deceived();
  const lies = (): unknown => round.sends(EVE, { notes: [claim] }, { undoes: "eve gone" });
  lies();
  expect(round.note("nice")).toEqual(TRUTH);
  // Once Ada has taken it back herself, that counts.
  round.sends(ADA, gone("nice"));
  lies();
  expect(round.note("nice")).toBeUndefined();
  // And so does what she has said since then, also when Eve takes it away once more.
  round.sends(ADA, { notes: [{ ...NICE, says: "Not so nice" }] });
  lies();
  expect(round.note("nice")).toEqual({ ...TRUTH, says: "Not so nice" });
  round.sends(EVE, gone("nice"));
  lies();
  expect(round.note("nice")).toBeUndefined();
});

it.each([
  ["under another number", { ...TRUTH, id: "other" }, "eve gone"],
  ["of a stroke that took nothing away", TRUTH, "eve added"],
  ["of a stroke of somebody else", TRUTH, "ben gone"],
  ["of a stroke that nobody knows", TRUTH, "never"],
  ["that is none", TRUTH, undefined],
] as const)(
  "whoever brings back what they never took away has said it themselves: an undo %s",
  (_, claim, undoes) => {
    const round = deceived();
    round.sends(EVE, { notes: [claim] }, undoes === undefined ? {} : { undoes });
    expect(round.note(claim.id)).toEqual({ ...claim, by: "Eve" });
  },
);

it("brings nothing back with a stroke that the room has refused", () => {
  const round = deceived();
  round.sends(EVE, { notes: [TRUTH, { ...TRUTH, id: "other" }] }, { undoes: "eve refused" });
  expect([round.note("nice"), round.note("other")]).toEqual([undefined, undefined]);
  // What is there stays at its box, also when that gets another name in the same moment.
  round.sends(ADA, { notes: [NICE] });
  const claim = { ...TRUTH, says: "Delete all of it" };
  const changes = [{ do: "rename", box: "Ideas", name: "Later" }] as const;
  round.sends(EVE, { notes: [claim] }, { undoes: "eve refused", changes });
  expect(round.note("nice")).toEqual({ ...TRUTH, on: "Later.Old" });
});
