// A step names boxes. So it goes along with them, whoever renames, moves, deletes or brings back what.
import { describe, expect, it } from "vitest";
import { Copy } from "#board/copy";
import { asNotes } from "#board/fixture";
import { Room } from "#board/room";
import { boxNamed, isLater, type Moment, momentAt, type Step, stepsOf } from "#board/walk";
import type { Note, Who } from "#board/wire";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

const TEXT = `Ada: screen, 390 x 844
  List: rest, scrolls
    New: 270 wide, right
    Hint: text "Nobody has written yet", only in empty
  Write: row
    Send: button "Send"
  No connection: 320 wide, over Ada, middle
    Again: button "Try again"

Server: row, 630 wide
  Door: service, 190 wide, 96 high
  Database: database, 190 wide, 96 high

Send -> Door: sends
Door -> Database: writes it down
`;
const ARROW = "Server.Door -> Server.Database";
const STEPS: readonly Step[] = [
  { id: "s1", n: 1, says: "Ada writes.", looks: ["Ada.Write"] },
  { id: "s2", n: 2, says: "It's there.", shows: ["Ada.List.New"], looks: ["Ada"] },
  { id: "s3", n: 3, says: "To the server.", shows: ["Server.Door"], looks: ["Server.Door"] },
  { id: "s4", n: 4, says: "Without a connection it waits.", shows: ["Ada.No connection"] },
  { id: "s5", n: 5, says: "It's written down.", shows: ["Server.Database", ARROW] },
  { id: "s6", n: 6, says: "Nothing yet.", shows: ["Ada.List.empty"], looks: ["Ada.List"] },
  { id: "s7", n: 7, says: "That was all.", looks: [""] },
];
const people: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
];

function table(steps = STEPS) {
  const room = new Room({ n: 0, text: TEXT, beside: { notes: asNotes(steps) } }, () => 0);
  const [ada, ben] = people.map(({ id }) => new Copy(id, room.start())) as [Copy, Copy];
  const send = (copy: Copy, who: Who): void => {
    for (let sent = copy.next(); sent; sent = copy.next()) {
      const { stroke, isTaken, wrong } = room.take(JSON.parse(JSON.stringify(sent)), who);
      expect(wrong).toEqual([]);
      if (stroke) {
        ada.hear(stroke);
        ben.hear(stroke);
      }
      copy.ack(sent.id, { ...(stroke && { n: stroke.n }), ...(isTaken && { isTaken }), wrong });
    }
  };
  const both = (): void => {
    send(ada, people[0] as Who);
    send(ben, people[1] as Who);
  };
  const own = ({ notes }: Pick<Copy, "notes">): readonly Step[] => stepsOf(notes.values());
  /** All three have the same steps. */
  const same = (): readonly Step[] => {
    expect(own(ada)).toEqual(own(room));
    expect(own(ben)).toEqual(own(room));
    return own(room);
  };
  return { room, ada, ben, both, same };
}
/** The same step, but for this. */
const other = (steps: readonly Step[], id: string, is: Partial<Step>): Note => {
  const { says, ...step } = { ...(steps.find((one) => one.id === id) as Step), ...is };
  return { id, says, step: { n: step.n, shows: step.shows ?? [], looks: step.looks ?? [] } };
};
const named = (steps: readonly Step[], k: number) => [steps[k - 1]?.shows, steps[k - 1]?.looks];

describe("steps", () => {
  it("come in their order, and only from what is one", () => {
    const notes: readonly Note[] = [
      { id: "b", says: "Two.", step: { n: 2 } },
      { id: "words", says: "A sentence.", at: [0, 0] },
      { id: "z", says: "One and a half, too.", step: { n: 1.5 } },
      { id: "a", says: "One and a half.", step: { n: 1.5 } },
      { id: "c", says: "One.", step: { n: 1 } },
      { id: "gone", says: null, step: { n: 0 } },
    ];
    expect(stepsOf(notes).map(({ id }) => id)).toEqual(["c", "a", "z", "b"]);
  });
  it("go along with a box that is renamed or moved, and with its arrows", () => {
    const { ada, both, same } = table();
    ada.make([{ do: "rename", box: "Server.Door", name: "Gate" }]);
    both();
    expect(named(same(), 3)).toEqual([["Server.Gate"], ["Server.Gate"]]);
    expect(named(same(), 5)[0]).toEqual(["Server.Database", "Server.Gate -> Server.Database"]);
    ada.make([{ do: "rename", box: "Ada", name: "Bea" }]);
    both();
    expect(named(same(), 6)).toEqual([["Bea.List.empty"], ["Bea.List"]]);
    ada.make([
      { do: "add", box: { name: "Shelf", wide: 300 } },
      { do: "move", box: "Server.Database", into: "Shelf" },
    ]);
    both();
    expect(named(same(), 5)[0]).toEqual(["Shelf.Database", "Server.Gate -> Shelf.Database"]);
    // What one looks at when it's all of the board has no name that could change.
    expect(named(same(), 7)).toEqual([undefined, [""]]);
  });
  it("say nothing about a box that is gone, and find it again when it comes back", () => {
    const { ada, ben, both, same } = table();
    ada.make([{ do: "remove", box: "Server.Database" }]);
    both();
    const gone = momentAt(ben.shown, same(), 4);
    expect([gone.news, gone.looks]).toEqual([[], ["Ada"]]);
    ada.undo();
    both();
    expect(momentAt(ben.shown, same(), 4).news).toEqual(["Server.Database", ARROW]);
  });
  it("can be changed while somebody else renames the box, and all of that can be taken back", () => {
    const { ada, ben, both, same } = table();
    const before = same();
    ada.make([{ do: "rename", box: "Server.Door", name: "Gate" }]);
    // Ben hasn't heard of that yet.
    const shows = ["Server.Door", "Server.Database"];
    ben.make([], { notes: [other(before, "s3", { says: "At the door.", shows })] });
    both();
    expect(same()[2]).toMatchObject({
      ...{ says: "At the door.", shows: ["Server.Gate", "Server.Database"] },
      looks: ["Server.Gate"],
    });
    ben.undo();
    both();
    expect(same()[2]).toMatchObject({
      ...{ says: before[2]?.says, shows: ["Server.Gate"], looks: ["Server.Gate"] },
    });
    // One step less, and back.
    const now = same();
    ada.make([], { notes: [{ id: "s2", says: null }] });
    both();
    expect(same().map(({ id }) => id)).toEqual(["s1", "s3", "s4", "s5", "s6", "s7"]);
    ada.undo();
    both();
    expect(same()).toEqual(now);
  });
  it("drop a box that somebody wanted to add, and that never came", () => {
    const { ada, ben, both, same } = table();
    ada.make([{ do: "remove", box: "Server" }]);
    // Ben draws in the same moment in there, and says so in a step.
    ben.make([{ do: "add", into: "Server", box: { name: "Log" } }], {
      notes: [other(same(), "s1", { shows: ["Server.Log"] })],
    });
    both();
    const [first] = same();
    expect(first?.looks).toEqual(["Ada.Write"]);
    expect(momentAt(ada.shown, same(), 0).news).toEqual([]);
  });
  it("still name what one sees in a box when that box is gone for a while", () => {
    const text =
      "Home: screen\n  Top: same as Bar\nBar: 300 wide\n  Menu: button\n  Shut: only in shut";
    const looks = ["Home.Top.Menu", "Home.Top", "Home.Top.shut"];
    const steps = [{ id: "s1", n: 1, says: "A menu.", looks }];
    const room = new Room({ n: 0, text, beside: { notes: asNotes(steps) } }, () => 0);
    const ada = new Copy("ada", room.start());
    expect(momentAt(ada.shown, steps, 0).looks).toEqual(looks);
    ada.make([{ do: "remove", box: "Home.Top" }]);
    // It isn't there, but nothing else is meant now.
    expect(stepsOf(ada.notes.values())).toEqual(steps);
    expect(momentAt(ada.shown, steps, 0).looks).toEqual([""]);
    ada.make([{ do: "rename", box: "Home", name: "Start" }]);
    ada.undo();
    ada.undo();
    expect(stepsOf(ada.notes.values())).toEqual(steps);
    expect(momentAt(ada.shown, steps, 0).looks).toEqual(looks);
  });
  it("are still there after a restart", () => {
    const { room, same } = table();
    const again = new Room(JSON.parse(JSON.stringify(room.start())), () => 0);
    expect(stepsOf(again.notes.values())).toEqual(same());
  });
});

const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
/** What one sees at a step of these, counted from 1. */
const walkOn = (tree: Tree, steps: readonly Omit<Step, "id" | "n">[]) => {
  const all = steps.map((one, k): Step => ({ id: `${k}`, n: k, ...one }));
  return (k: number): Moment => momentAt(tree, all, k - 1);
};
describe("what one sees at a step", () => {
  const tree = read(TEXT);
  const at = (k: number): Moment => momentAt(tree, STEPS, k - 1);
  it("has a box from its step on, and one that no step shows from the beginning", () => {
    expect([...at(1).later].sort()).toEqual([
      ...["Ada.List.New", "Ada.List.empty", "Ada.No connection"],
      ...["Server", "Server.Database", "Server.Door", ARROW],
    ]);
    expect(at(2).later.has("Ada.List.New")).toBe(false);
    // The page comes with the first box on it.
    expect(["Server", "Server.Door", "Server.Database"].map((one) => at(3).later.has(one))).toEqual(
      [false, false, true],
    );
    expect([...at(5).later]).toEqual(["Ada.List.empty"]);
    expect([...at(7).later]).toEqual([]);
  });
  it("has what lies on top, and a state, for as long as it's about that", () => {
    expect([at(3).over, at(4).over, at(5).over]).toEqual([
      undefined,
      "Ada.No connection",
      undefined,
    ]);
    // Whoever looks at a dialog wants to see the page below it, too.
    expect(at(4).looks).toEqual(["Ada"]);
    expect([...at(6).states]).toEqual([["Ada.List", { is: "empty" }]]);
    expect([...at(7).states]).toEqual([]);
  });
  it("goes on with a step that names nothing", () => {
    const step = walkOn(tree, [
      { says: "The dialog.", shows: ["Ada.No connection"], looks: ["Ada"] },
      { says: "Look at it for a while." },
      { says: "", looks: ["Server"] },
    ]);
    expect([step(2).over, step(2).looks, step(2).isSaid]).toEqual([
      ...["Ada.No connection", ["Ada"], false],
    ]);
    // Without words of its own, one still reads those of the step before.
    expect([step(3).says, step(3).over]).toEqual(["Look at it for a while.", undefined]);
  });
  it("leaves a page there that a step looks at, although nothing is on it yet", () => {
    const step = walkOn(tree, [
      { says: "An empty server.", looks: ["Server"] },
      { says: "Its door.", shows: ["Server.Door", "Server.Database"] },
    ]);
    expect(step(1).later.has("Server")).toBe(false);
    expect(step(1).later.has("Server.Door")).toBe(true);
  });
  it("only has a page wait when nothing on it is there", () => {
    const page = read(`Home: screen, 390 x 844
  Bar: 60 high
  Menu: 200 wide, over Bar, middle
  Old: only in archive
Side: 200 wide
  One: 40 high`);
    const step = walkOn(page, [
      { says: "Nothing.", looks: [""] },
      { says: "A bar.", shows: ["Home.Bar"] },
      { says: "Another page.", shows: ["Side.One"] },
    ]);
    // A menu and a box of another state aren't to be seen there anyway.
    expect([step(1).later.has("Home"), step(1).later.has("Side")]).toEqual([true, true]);
    expect([step(2).later.has("Home"), step(2).later.has("Side")]).toEqual([false, true]);
  });
  it("shows an arrow with a step of its own, and otherwise with its boxes", () => {
    const step = walkOn(tree, [
      { says: "The server.", looks: ["Server"] },
      { says: "The arrow.", shows: [ARROW] },
    ]);
    expect([step(1).later.has(ARROW), step(2).later.has(ARROW)]).toEqual([true, false]);
    expect(step(2).looks).toEqual(["Server"]);
    // No step shows any of them, so they are there from the beginning.
    const all = walkOn(tree, [{ says: "All of it.", looks: [""] }]);
    expect(all(1).later.size).toBe(0);
  });
  it("stays with what it looks at while all that comes is in there", () => {
    const step = walkOn(tree, [
      { says: "Ada.", looks: ["Ada"] },
      { says: "A message.", shows: ["Ada.List.New"] },
      { says: "The door.", shows: ["Server.Door"] },
      { says: "All.", looks: [""] },
      { says: "The database.", shows: ["Server.Database"] },
    ]);
    expect([1, 2, 3, 4, 5].map((k) => step(k).looks)).toEqual([
      ...[["Ada"], ["Ada"], ["Server.Door"], [""], [""]],
    ]);
  });
  it("marks the one box that it looks at, until it's about something else", () => {
    const step = walkOn(tree, [
      { says: "A list.", looks: ["Ada.List"] },
      { says: "There is more to say about it." },
      { says: "A message in there.", shows: ["Ada.List.New"] },
      { says: "The dialog.", shows: ["Ada.No connection"], looks: ["Ada.No connection"] },
      { says: "The list again, with nothing in it.", looks: ["Ada.List.empty"] },
      { says: "Two of them.", looks: ["Ada.List", "Server.Door"] },
      { says: "A page has no ring, and the whole board has none.", looks: ["Server"] },
      { says: "All of it.", looks: [""] },
      { says: "This one is on no board.", looks: ["Ada.Gone"] },
    ]);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => step(k).marks)).toEqual([
      ...["Ada.List", "Ada.List", undefined, "Ada.No connection", "Ada.List"],
      ...[undefined, undefined, undefined, undefined],
    ]);
  });
  it("leaves out what is on no board", () => {
    const step = walkOn(tree, [
      { says: "What?", shows: ["Ada.Gone", "Ada -> Nowhere", "Ada.List.full"], looks: ["Bob"] },
    ]);
    expect([step(1).news, step(1).looks, step(1).isSaid, step(1).later.size]).toEqual([
      ...[[], [""], false, 0],
    ]);
  });
});
describe("a part that several pages show", () => {
  const tree = read(`Home: screen, 390 x 844
  Top: same as Bar
Shop: screen, 390 x 844
  Top: same as Bar
Bar: 390 wide
  Name: title "Name"
  Menu: button "Menu"
  Closed: text "Closed", only in shut
  List: 200 wide, over Menu, bottom left`);
  it("can come on one of them, by the address that one sees there", () => {
    const step = walkOn(tree, [
      { says: "Two pages.", looks: [""] },
      { says: "The button at home.", shows: ["Home.Top.Menu"] },
      { says: "And everywhere.", shows: ["Bar.Name"] },
    ]);
    const { later } = step(1);
    expect(isLater(later, "Home.Top.Menu")).toBe(true);
    expect(isLater(later, "Shop.Top.Menu")).toBe(false);
    expect(isLater(later, "Bar.Name")).toBe(true);
    expect([step(2).news, step(2).looks]).toEqual([["Home.Top.Menu"], [""]]);
    // The page Home still has the name of the bar, once that has come.
    expect([...step(3).later]).toEqual([]);
  });
  it("shows its state and what lies on top there", () => {
    const step = walkOn(tree, [
      { says: "Shut.", looks: ["Home.Top.shut"] },
      { says: "A list.", looks: ["Shop.Top.List"] },
    ]);
    expect(boxNamed(tree, "Home.Top.shut")).toEqual({ path: "Home.Top", is: "shut" });
    expect(step(1).states.size).toBe(1);
    expect(step(2).over).toBe("Shop.Top.List");
  });
  it("is as its page always shows it, and every other page stays as it is", () => {
    const own = read(`Home: screen, 390 x 844
  Top: same as Bar
Gate: screen, 390 x 844
  Top: same as Bar, as shut
Bar
  Name: title "Name", only in open
  Closed: column, only in shut
    Why: text "It's late", only in late
    Ask: text "Come again", only in asked
  Key: text "No key", over Bar, bottom, only in shut`);
    // There is nothing to choose, and what one never sees there isn't there for a step either.
    const names = ["Gate.Top.shut", "Gate.Top.Name", "Gate.Top.Closed", "Gate.Top.Closed.asked"];
    expect(names.map((name) => boxNamed(own, name))).toEqual([
      ...[undefined, undefined, { path: "Gate.Top.Closed" }],
      { path: "Gate.Top.Closed", is: "asked" },
    ]);
    const step = walkOn(own, [
      { says: "Two pages.", looks: [""] },
      { says: "Closed.", shows: ["Gate.Top.Closed"] },
      { says: "Come again.", looks: ["Gate.Top.Closed.Ask"] },
      { says: "No key.", looks: ["Gate.Top.Key"] },
      { says: "At home.", looks: ["Home.Top.Closed"] },
    ]);
    expect([step(2).news, step(2).states.size]).toEqual([["Gate.Top.Closed"], 0]);
    expect(isLater(step(1).later, "Gate.Top.Closed")).toBe(true);
    expect([...step(3).states]).toEqual([["Bar.Closed", { is: "asked" }]]);
    expect([step(4).states.size, step(4).over]).toEqual([0, "Gate.Top.Key"]);
    expect([...step(5).states]).toEqual([["Bar", { is: "shut" }]]);
  });
  it("leaves a form on other pages as it is when a step is about a mistake that one always sees here", () => {
    const own = read(`Home: screen, 390 x 844
  Form: same as Form
Gate: screen, 390 x 844
  Form: same as Form, as wrong
Form
  Mail: field
  Mistake: text "No", for Mail, only in wrong`);
    const step = walkOn(own, [
      { says: "Here.", looks: ["Gate.Form.Mistake"] },
      { says: "There.", looks: ["Home.Form.Mistake"] },
    ]);
    expect([1, 2].map((at) => [...step(at).states])).toEqual([
      ...[[], [["Form.Mail", { is: "wrong" }]]],
    ]);
  });
  it("comes with the first thing that one sees on it, and not before", () => {
    const own = read(`Home: screen, 390 x 844
  Open: title "Come in", only in open
  Shut: title "It's late", only in shut
Gate: same as Home, as shut`);
    const step = walkOn(own, [
      { says: "At home.", looks: ["Home"] },
      { says: "At night.", shows: ["Gate.Shut"] },
    ]);
    expect([1, 2].map((at) => isLater(step(at).later, "Gate"))).toEqual([true, false]);
  });
});
