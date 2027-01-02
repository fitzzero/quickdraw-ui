import { expect, it } from "vitest";
import {
  bold,
  box,
  button,
  choice,
  code,
  column,
  type Drawing,
  drawing,
  each,
  field,
  link,
  picture,
  row,
  screen,
  text,
  title,
  words as mixed,
} from "#draw/index";
import {
  addedTo,
  hasReadIn,
  type Held,
  type ListAt,
  newsIn,
  noteRootsIn,
  notesIn,
  readsIn,
  readTime,
  sentenceOf,
  spokenNotesIn,
  type Words,
  wordsIn,
} from "#engine/aloud";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { List } from "#engine/list";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";

const nothing = (): void => undefined;
const said = (all: Iterable<Words>): string => sentenceOf([...all].map(([, words]) => words));
/** A page that runs, but only as far as anybody hears it. `show` changes it and gives back all that is new in its chats. */
function run(drawn: unknown): {
  readonly whole: Part;
  readonly listAt: ListAt;
  readonly show: (values: object) => readonly string[];
  readonly notes: () => readonly string[];
} {
  const whole = newPart(prepare(drawn as Drawing, "Home", bones));
  const lists = new Map<Part, Map<number, List>>();
  const held: Held = new WeakMap();
  const listAt: ListAt = (part, at) => lists.get(part)?.get(at);
  const fill = (part: Part, values: unknown): void => {
    take(part, values);
    const own = lists.get(part) ?? new Map<number, List>();
    lists.set(part, own);
    for (const cell of part.list.cells) {
      if (cell.rows) {
        const list = own.get(cell.at) ?? new List(cell.rows, cell.pitch);
        own.set(cell.at, list);
        for (const one of list.give(part.isThere[cell.at] ? rowsOf(part, cell) : undefined)) {
          fill(one, list.valuesOf(one));
        }
      }
    }
  };
  return {
    whole,
    listAt,
    show: (values) => {
      fill(whole, values);
      return newsIn(whole, listAt, held).map(({ list, number }) => {
        const one = list.rowAt(number);
        return said(one ? wordsIn(one, listAt) : []);
      });
    },
    notes: () => [...notesIn(whole, listAt)].map(said),
  };
}

it("puts words together so that one hears where each of them ends", () => {
  expect(sentenceOf([])).toBe("");
  expect(sentenceOf(["Ada", "Let's go!", "12:31"])).toBe("Ada, Let's go! 12:31");
  expect(sentenceOf([" Reconnecting… ", "Try again"])).toBe("Reconnecting… Try again");
});

it("knows what somebody has added to their words", () => {
  expect(addedTo("", "Low tide")).toBe("Low tide");
  expect(addedTo("", "👍")).toBe("👍");
  expect(addedTo("", "?")).toBe("?");
  expect(addedTo("Low tide", "Low tide is at 13:20.")).toBe(" is at 13:20.");
  expect(addedTo("Low tide", "Low tide")).toBe("");
  // It's another time, or another word. Nobody has written more.
  expect(addedTo("now", "1 minute ago")).toBe("");
  expect(addedTo("Low tide", "High tide")).toBe("");
  // Something was still to come.
  expect(addedTo("Thinking…", "Low tide is at 13:20.")).toBe("Low tide is at 13:20.");
  expect(addedTo("Low tide…", "Low tide is at 13:20.")).toBe(" is at 13:20.");
  expect(addedTo("Low tide...", "Low tide is at…")).toBe(" is at…");
  // A mark that only ends now has been a sign before. From there on, one hears all of it.
  expect(addedTo("Run `bun", "Run bun dev", true)).toBe("bun dev");
  expect(addedTo("Run `bun", "Run bun dev")).toBe("");
  expect(addedTo("Low tide", "Low tide is at 13:20.", true)).toBe(" is at 13:20.");
  expect(addedTo("See [it](/a", "See it", true)).toBe("it");
  // A sign that it's not there yet is nothing to hear.
  for (const [before, now] of [
    ["", "…"],
    ["Low tide", "Low tide…"],
    ["Low tide…", "Low tide"],
  ] as const) {
    expect(addedTo(before, now), now).toBe("");
  }
});

it("knows a note from all else that lies on top", () => {
  const Page = drawing({
    Home: screen({
      Main: column.rest({ Heading: title("Home"), Code: text("ABC").rest }),
      Toast: row.over("Home").at("bottom")({
        Icon: text("✓"),
        Says: text,
        Undo: button("Undo").onlyIn("undo"),
        Close: button("✕"),
      }),
      Offline: text("Reconnecting…").over("Home").at("top").onlyIn("offline"),
      Copied: text("Copied").over("Main").below("Code").onlyIn("copied"),
      Badge: text.over("Main").at("top right"),
      News: button.row.over("Home").at("top").onlyIn("news")({ Face: picture, From: text }),
      New: button("New chat").over("Main").at("bottom right"),
      Menu: column.over("Home").at("top right")({
        Profile: link("Profile"),
        Out: button("Sign out"),
      }),
      Find: column.over("Home").at("top left")({
        Hint: text("Find somebody"),
        Name: field("Name"),
      }),
      Sure: column.over("Home").at("middle")({ Ask: title("Sure?"), Yes: button("Yes") }),
      Pick: column.over("Home").at("bottom left")({
        How: text("Which one?"),
        ...{ One: button("One"), Two: button("Two"), Three: button("Three") },
      }),
      Chat: column.over("Home").at("bottom right")({
        Topic: title("Chat"),
        Lines: column.high(100).scrollsFromTheEnd({ Line: text.many }),
      }),
    }),
  });
  const { show, notes } = run(Page);
  const none = {
    ...{ Toast: null, Badge: null, Menu: null, Find: null, Sure: null, Pick: null, Chat: null },
  };
  const press = { onPress: nothing };
  Object.assign(none, {
    New: press,
    News: {
      ...{ onPress: nothing, says: "Open" },
      Face: { src: undefined, letter: "E", says: "Ella" },
      From: "New message from Ella",
    },
  });
  show({ is: null, ...none });
  expect(notes()).toEqual([]);
  show({
    is: ["offline", "copied", "news"],
    ...none,
    Toast: { is: "undo", Says: "Message deleted", Undo: press, Close: press },
    Badge: "3",
  });
  // A sign is only to look at, and so is a number alone. And of what one can press, one hears what has words.
  // The last one is a button as a whole.
  expect(notes()).toEqual([
    ...["Copied", "Message deleted, Undo", "Reconnecting…"],
    "Ella, New message from Ella",
  ]);
  show({
    is: null,
    ...{ Toast: null, Badge: null },
    Menu: { Profile: "/", Out: press },
    Find: { Name: { value: "", onType: nothing } },
    Sure: { Yes: press },
    Pick: { One: press, Two: press, Three: press },
    Chat: { Line: each(["Hello"], (says) => says) },
  });
  expect(notes()).toEqual([]);
});

it("takes each row for a note where a whole list lies on top, unless one can press them", () => {
  const Page = drawing({
    Home: screen({
      Main: box.rest,
      Toast: row.many.over("Home").at("bottom")({ Says: text, Close: button("✕") }),
      Place: text.many.over("Home").at("top"),
    }),
  });
  const { show, notes } = run(Page);
  const toasts = (...all: readonly string[]): object =>
    each(all, (says) => ({ Says: says, Close: nothing }));
  show({ Toast: toasts("Saved", "Sent"), Place: each([], () => "") });
  expect(notes()).toEqual(["Saved", "Sent"]);
  show({
    Toast: toasts(),
    Place: each(["Harbour", "Library"], (says) => ({ says, onPress: nothing })),
  });
  expect(notes()).toEqual([]);
});

it("takes no words for a note that code puts into a chart", () => {
  const Page = drawing({
    Home: screen({
      Chart: picture.rest,
      Words: row.over("Chart").at("top left")({ Time: text.many.placed }),
    }),
  });
  const { show, notes } = run(Page);
  show({ Chart: { src: undefined, says: "Tides" }, Time: each(["Noon"], (says) => says) });
  expect(notes()).toEqual([]);
});

const Chat = drawing({
  Home: screen({
    Lines: column.rest.scrollsFromTheEnd({
      Line: column.many({
        Head: row.onlyIn("theirs")({ Face: picture, Name: text }),
        Says: text,
        Like: button("Like"),
      }),
      Coming: column.many({ Says: text }),
    }),
    Others: column.high(100).scrolls({ Other: text.many }),
  }),
});
const lines = (...all: readonly (readonly [id: number, says: string, who?: string])[]): object =>
  each(
    all.map(([id, says, who]) => ({ id, says, who })),
    ({ says, who }) => ({
      is: who === undefined ? null : "theirs",
      Face: { src: undefined, letter: "A", says: who ?? "" },
      Name: who ?? "",
      Says: says,
      Like: nothing,
    }),
  );
const chat = (line: object, coming: object = lines(), other: readonly string[] = []): object => ({
  Line: line,
  Coming: coming,
  Other: each(other, (says) => says),
});

it("hears what comes in at the end of a chat, and nothing that has been there before it", () => {
  const { show } = run(Chat);
  // The page is loaded, and then come its messages.
  expect(show(chat(lines()))).toEqual([]);
  expect(show(chat(lines([5, "Hi", "Ada"], [6, "Hello"])))).toEqual([]);
  // Whoever has written it says so in words, and the picture beside them says the same. Nobody hears of each button.
  expect(show(chat(lines([5, "Hi", "Ada"], [6, "Hello"], [7, "Coming?", "Ben"])))).toEqual([
    "Ben, Coming?",
  ]);
  // The same once more says nothing new.
  expect(show(chat(lines([5, "Hi", "Ada"], [6, "Hello"], [7, "Coming?", "Ben"])))).toEqual([]);
  // Older ones come in above. One that has been on its way for long is new all the same.
  expect(
    show(
      chat(
        lines(
          ...([
            [3, "Old", "Ada"],
            [4, "Older", "Ada"],
            [5, "Hi", "Ada"],
            [6, "Hello"],
            [8, "Yes!", "Cleo"],
            [7, "Coming?", "Ben"],
            [9, "👍", "Ada"],
          ] as const),
        ),
      ),
    ),
  ).toEqual(["Cleo, Yes!", "Ada, 👍"]);
  // Another chat.
  expect(show(chat(lines([21, "Lunch?", "Dan"], [22, "Sure", "Ella"])))).toEqual([]);
  // And one that is empty, until somebody writes the first message.
  expect(show(chat(lines()))).toEqual([]);
  expect(show(chat(lines([30, "First!", "Dan"])))).toEqual(["Dan, First!"]);
});

it("knows a message that has only changed its list, and leaves out a list that opens at its top", () => {
  const { show } = run(Chat);
  show(chat(lines([1, "Hi", "Ada"]), lines([2, "On my way"])));
  expect(show(chat(lines([1, "Hi", "Ada"], [2, "On my way"], [3, "Good", "Ben"])))).toEqual([
    "Ben, Good",
  ]);
  show(chat(lines([1, "Hi", "Ada"]), lines(), ["One", "Two"]));
  expect(show(chat(lines([1, "Hi", "Ada"]), lines(), ["One", "Two", "Three"]))).toEqual([]);
});

it("hears a message in the list of its day", () => {
  const Days = drawing({
    Home: screen({
      Days: column.rest.scrollsFromTheEnd({
        Day: column.many({ When: text, Line: column.many({ Says: text }) }),
      }),
    }),
  });
  const { show } = run(Days);
  const days = (
    ...all: readonly (readonly [day: string, ...says: readonly string[]])[]
  ): object => ({
    Day: each(
      all.map(([id, ...says]) => ({ id, says })),
      ({ id, says }) => ({ When: id, Line: each(says, (one) => ({ Says: one })) }),
    ),
  });
  show(days(["Monday", "One"], ["Tuesday", "Two", "Three"]));
  expect(show(days(["Monday", "One"], ["Tuesday", "Two", "Three", "Four"]))).toEqual(["Four"]);
  expect(
    show(days(["Monday", "One"], ["Tuesday", "Two", "Three", "Four"], ["Wednesday", "Five"])),
  ).toEqual(["Wednesday, Five"]);
});

it("hears each message once, also when something else on the page has changed", () => {
  const Days = drawing({
    Home: screen({
      Topic: title,
      Days: column.rest.scrollsFromTheEnd({
        Day: column.many({ Line: column.many({ Says: text }) }),
      }),
    }),
  });
  const { show } = run(Days);
  interface Day {
    readonly id: string;
    readonly says: readonly string[];
  }
  // No row runs again as long as its item is the same.
  const page = (topic: string, all: readonly Day[]): object => ({
    Topic: topic,
    Day: each(all, ({ says }) => ({ Line: each(says, (one) => ({ Says: one })) })),
  });
  const first = [{ id: "Monday", says: ["One"] }];
  const second = [{ id: "Monday", says: ["One", "Two"] }];
  expect(show(page("A", first))).toEqual([]);
  expect(show(page("B", first))).toEqual([]);
  expect(show(page("B", second))).toEqual(["Two"]);
  expect(show(page("C", second))).toEqual([]);
  expect(show(page("D", second))).toEqual([]);
});

it("knows the words of a row that nobody has made yet", () => {
  const Long = drawing({
    Home: screen({
      Lines: column.rest.scrollsFromTheEnd({ Line: row.many.high(40)({ Says: text }) }),
    }),
  });
  const { show } = run(Long);
  const many = (count: number): object => ({
    Line: each(
      Array.from({ length: count }, (_, id) => id),
      (id) => ({ Says: `Line ${id}` }),
    ),
  });
  show(many(500));
  expect(show(many(501))).toEqual(["Line 500"]);
});

it("says a message with words that stand out as the plain ones, and only what somebody adds to them", () => {
  const Plans = drawing({
    Home: screen({
      Said: column.rest.scrollsFromTheEnd({ Message: column.many({ Who: text, Says: text }) }),
      Saved: text.over("Home").at("bottom"),
    }),
  });
  const { show, notes } = run(Plans);
  interface Message {
    readonly id: number;
    readonly says: ReturnType<typeof mixed>;
  }
  const page = (...all: readonly Message[]): object => ({
    Saved: null,
    Message: each(all, ({ says }) => ({ Who: "Ada", Says: says })),
  });
  const first = { id: 1, says: mixed("Hello") };
  show(page(first));
  const next = { id: 2, says: mixed("Run ", code("bun dev"), ", ", bold("now")) };
  expect(show(page(first, next))).toEqual(["Ada, Run bun dev, now"]);
  show({ ...page(first, next), Saved: mixed("Saved ", bold("plan 7")) });
  expect(notes()).toEqual(["Saved plan 7"]);
});

it("never takes an open choice in a chat for a list of messages", () => {
  const Poll = drawing({
    Home: screen({
      Lines: column.rest.scrollsFromTheEnd({
        Filter: choice("All", "Mine").row,
        Line: column.many({ Says: text, Vote: choice("Yes", "No").row }),
      }),
    }),
  });
  const { show } = run(Poll);
  const poll = (
    filter: readonly string[],
    votes: readonly string[],
    ...messages: readonly (readonly [id: string, says: string])[]
  ): object => ({
    Filter: { value: filter[0] ?? null, options: filter, onChoose: nothing },
    Line: each(
      messages.map(([id, says]) => ({ id, says })),
      ({ says }) => ({
        Says: says,
        Vote: { value: null, options: votes, onChoose: nothing },
      }),
    ),
  });
  expect(show(poll(["All"], ["Yes"], ["first", "Ready?"]))).toEqual([]);
  // New options in an open choice are choices, not incoming chat messages.
  expect(show(poll(["All", "Mine"], ["Yes", "No"], ["first", "Ready?"]))).toEqual([]);
  // A message whose id matches an option beside it is still announced.
  expect(show(poll(["All", "Mine"], ["Yes", "No"], ["first", "Ready?"], ["Mine", "Here"]))).toEqual(
    ["Here"],
  );
});

it("computes reading durations for plain notes, buttons, pressable notes, and long messages", () => {
  expect(readTime(5, false)).toBe(3300);
  expect(readTime(80, false)).toBe(7800);
  expect(readTime(6, false)).toBe(3360);
  expect(readTime(5, true)).toBe(20_000);
  expect(readTime(284, true)).toBe(20_040);
  expect(readTime(300, true)).toBe(21_000);
});

it("finds onRead targets, note roots, reading times, and transient button speech", () => {
  const Page = drawing({
    Home: screen({
      Copy: button("Copy"),
      IconCopy: button("✓"),
      IconRowCopy: button.row({ Mark: text("✓") }),
      FancyCopy: button.row({ Mark: text("✓"), Label: text("Copy").example }),
      File: row.many({
        Name: text,
        RowCopy: button("Copy"),
      }),
      Fab: button("+").over("Home").at("bottom right"),
      Saved: text("Saved").over("Home").at("top"),
      Offline: text("Reconnecting…").over("Home").at("top right").onlyIn("offline"),
      Note: row.many.over("Home").at("bottom right")({
        Icon: text("✓"),
        Says: text,
        Undo: button("Undo").onlyIn("undo"),
      }),
      Dialog: column.over("Home").at("middle")({
        Ask: title("Sure?"),
        InDialog: button("Copy"),
      }),
    }),
  });
  const { whole, listAt, show, notes } = run(Page);
  const base = {
    is: null,
    Copy: nothing,
    IconCopy: nothing,
    IconRowCopy: nothing,
    FancyCopy: nothing,
    Label: "Copy",
    File: each(["a.ts"], (Name) => ({ Name, RowCopy: nothing })),
    Fab: nothing,
    Saved: null,
    Note: each([], () => ({ is: null, Says: "" })),
    Dialog: null,
  };
  show(base);
  expect(hasReadIn(whole, listAt)).toBe(false);
  expect([...readsIn(whole, listAt)]).toEqual([]);
  expect([...noteRootsIn(whole, listAt)]).toEqual([]);
  expect(notes()).toEqual([]);

  const sentence80 = "a".repeat(80);
  const long300 = "b".repeat(300);
  show({
    ...base,
    is: "offline",
    Copy: { onPress: nothing, says: "Copied", onRead: nothing },
    IconCopy: { onPress: nothing, says: "✓", called: "Copied", onRead: nothing },
    IconRowCopy: { onPress: nothing, called: "Copied", onRead: nothing },
    FancyCopy: { onPress: nothing, onRead: nothing },
    Label: "Copied",
    File: each(["a.ts", "b.ts"], (Name) => ({
      Name,
      RowCopy:
        Name === "b.ts"
          ? { onPress: nothing, says: "Copied", called: "Copied", onRead: nothing }
          : nothing,
    })),
    Saved: { onRead: nothing },
    Note: each(
      [
        { id: 1, says: "Saved", undo: "none" },
        { id: 2, says: sentence80, undo: "none" },
        { id: 3, says: "“Groceries” removed", undo: "on" },
        { id: 4, says: "“Books” removed", undo: "off" },
        { id: 5, says: long300, undo: "on" },
        { id: 6, says: mixed("Archived. ", link("Undo", nothing)), undo: "none" },
      ],
      ({ says, undo }) => ({
        is: undo === "none" ? null : "undo",
        Says: says,
        Undo: undo === "on" ? nothing : undo === "off" ? null : undefined,
        onRead: nothing,
      }),
    ),
    Dialog: { InDialog: { onPress: nothing, says: "Copied", onRead: nothing } },
  });

  expect(hasReadIn(whole, listAt)).toBe(true);
  // Note roots include Saved, Offline (no onRead), and all 6 Note rows, excluding Fab and Dialog.
  expect([...noteRootsIn(whole, listAt)]).toHaveLength(8);

  const reads = [...readsIn(whole, listAt)].map(({ words, letters, hasPress, time, isNote }) => ({
    words,
    letters,
    hasPress,
    time,
    isNote,
  }));
  expect(reads).toEqual([
    { words: "Copied", letters: 6, hasPress: false, time: 3360, isNote: false },
    { words: "Copied", letters: 6, hasPress: false, time: 3360, isNote: false },
    { words: "Copied", letters: 6, hasPress: false, time: 3360, isNote: false },
    { words: "Copied", letters: 6, hasPress: false, time: 3360, isNote: false },
    { words: "Copied", letters: 6, hasPress: false, time: 3360, isNote: false },
    { words: "Saved", letters: 5, hasPress: false, time: 3300, isNote: true },
    { words: "Saved", letters: 5, hasPress: false, time: 3300, isNote: true },
    { words: sentence80, letters: 80, hasPress: false, time: 7800, isNote: true },
    { words: "“Groceries” removed, Undo", letters: 23, hasPress: true, time: 20_000, isNote: true },
    { words: "“Books” removed, Undo", letters: 19, hasPress: false, time: 4140, isNote: true },
    { words: `${long300}, Undo`, letters: 304, hasPress: true, time: 21_240, isNote: true },
    { words: "Archived. Undo", letters: 14, hasPress: true, time: 20_000, isNote: true },
    { words: "Copied", letters: 6, hasPress: false, time: 3360, isNote: false },
  ]);

  // Spoken notes announce transient buttons once alongside lifted notes, and never announce plain buttons without onRead.
  const spoken = [...spokenNotesIn(whole, listAt)].map(({ words }) => said(words));
  expect(spoken.filter((line) => line === "Copied")).toHaveLength(6);
  expect(spoken).toContain("Saved");
  expect(spoken).toContain("Reconnecting…");
  expect(spoken).toContain("“Groceries” removed, Undo");

  // Once onRead drops from the copy button, "Copy" is never announced.
  show({ ...base, Copy: { onPress: nothing, says: "Copy" } });
  expect(hasReadIn(whole, listAt)).toBe(false);
  expect(notes()).toEqual([]);
});
