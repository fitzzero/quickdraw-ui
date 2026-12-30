import { expect, it } from "vitest";
import {
  bold,
  button,
  choice,
  code,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  link,
  picture,
  row,
  same,
  screen,
  service,
  text,
  title,
  toggle,
  words as mixed,
} from "#draw/index";
import {
  canPress,
  chosenIn,
  givenTo,
  handsOf,
  isOff,
  isOn,
  newPart,
  optionsIn,
  type Part,
  rowsOf,
  take,
} from "#engine/given";
import { type Cell, type Cells, prepare } from "#engine/page";
import { bones } from "#skin/bones";

function partOf({ drawing: tree, screen: address, values }: Filled): Part {
  const part = newPart(prepare(tree, address, bones));
  take(part, values);
  return part;
}
/** What is there, with its words. */
const seen = ({ list, isThere, words }: Part): readonly string[] =>
  list.cells
    .filter(({ at }) => isThere[at])
    .map(({ at, box: { name } }) => (words[at] ? `${name}: ${words[at]}` : name));

const chats = drawing({
  Chats: screen({
    Title: title,
    Home: link("Home"),
    New: button("New").to("Ask", "opens"),
    List: column.scrolls.states({
      filled: { Chat: row.many({ Name: text, Online: text("On").onlyIn("online") }) },
      empty: { Hint: text("No chats yet.") },
    }),
    Offline: text("Offline").over("Chats").onlyIn("offline"),
    Ask: column.over("Chats")({ Question: title, Yes: button }),
    Saved: text("Saved").over("Chats"),
  }),
  Phone: screen({ Rows: same("Chats.List") }),
});
interface Chat {
  readonly id: number;
  readonly name: string;
}
const people: readonly Chat[] = [
  { id: 1, name: "Ada" },
  { id: 2, name: "Ben" },
];
const ChatRow = ({ id, name }: Chat): { Name: string; is: "online" | null } => ({
  Name: name,
  is: id === 1 ? "online" : null,
});
const nothing = (): void => undefined;
const values = {
  is: null,
  Title: "Your chats",
  Home: "/",
  New: nothing,
  List: "filled",
  Chat: each(people, ChatRow),
  Ask: null,
  Saved: false,
} as const;

it("knows what each box says, and which ones are there", () => {
  const part = partOf(fill(chats, "Chats", values));
  expect(seen(part)).toEqual([
    "Chats",
    "Title: Your chats",
    "Home: Home",
    "New: New",
    "List",
    "Chat",
  ]);
  const other = fill(chats, "Chats", {
    ...values,
    is: ["offline"],
    Home: { to: "/", says: "Start" },
    New: { onPress: null, says: "Not now" },
    List: "empty",
    Ask: { Question: "Sure?", Yes: { onPress: nothing, says: "Yes" } },
    Saved: true,
  });
  expect(seen(partOf(other))).toEqual([
    "Chats",
    "Title: Your chats",
    "Home: Start",
    "New: Not now",
    "List",
    "Hint: No chats yet.",
    "Offline: Offline",
    "Ask",
    "Question: Sure?",
    "Yes: Yes",
    "Saved: Saved",
  ]);
});

it("takes new values into the same arrays, and says which boxes that changes", () => {
  const part = partOf(fill(chats, "Chats", values));
  const { words } = part;
  const namesOf = (changed: readonly number[]): readonly (string | undefined)[] =>
    changed.map((at) => part.list.cells[at]?.box.name);
  expect(take(part, values)).toEqual([]);
  expect(namesOf(take(part, { ...values, Title: "Later" }))).toEqual(["Title"]);
  expect(part.words).toBe(words);
  expect(words[1]).toBe("Later");
  // A dialog comes with everything that is in it.
  const Ask = { Question: "Sure?", Yes: { onPress: nothing, says: "Yes" } };
  const asked = take(part, { ...values, Title: "Later", Ask });
  expect(namesOf(asked)).toEqual(["Ask", "Question", "Yes"]);
});

/** The words of a page of which some stand out, as HTML and by the names of their boxes. */
const standsOut = ({ list, marks }: Part): object =>
  Object.fromEntries(
    marks.flatMap((one, at) => (one ? [[list.cells[at]?.box.name, one.html] as const] : [])),
  );
it("keeps which words stand out beside all of them, so whoever only needs those never sees a difference", () => {
  const part = partOf(fill(chats, "Chats", values));
  expect(part.marks).toEqual([]);
  const change = (Title: string | ReturnType<typeof mixed>): readonly number[] =>
    take(part, { ...values, Title });
  expect(change(mixed("Your ", bold("chats")))).toEqual([1]);
  expect(seen(part)).toContain("Title: Your chats");
  expect(standsOut(part)).toEqual({ Title: "Your <b>chats</b>" });
  // The same ones, made anew, as with every new state of an app.
  expect(change(mixed("Your ", bold("chats")))).toEqual([]);
  expect(change(mixed(bold("Your"), " chats"))).toEqual([1]);
  expect(change("Your chats")).toEqual([1]);
  expect([seen(part)[1], standsOut(part)]).toEqual(["Title: Your chats", {}]);
});
it("takes them alone or beside a press, in a row and in a dialog, and only where one reads them", () => {
  const Plans = drawing({
    Plans: screen({
      Note: text.to("Plans"),
      Open: button,
      Fixed: text("Fixed"),
      Line: row.many({ Hash: text }),
      Ask: column.over("Plans")({ Question: title }),
    }),
  });
  const Row = (): object => ({ Hash: code("4faeec6") });
  const part = newPart(prepare(Plans, "Plans", bones));
  // No compiler has looked at this: a button can't have such words, and one box has its own in the drawing.
  take(part, {
    Note: { says: mixed("See ", bold("plan 7")), onPress: nothing },
    Open: { says: bold("Open"), onPress: nothing },
    Fixed: bold("Other words"),
    Line: each([1], Row as never),
    Ask: { Question: bold("Sure?") },
  });
  expect(standsOut(part)).toEqual({ Note: "See <b>plan 7</b>", Question: "<b>Sure?</b>" });
  expect(seen(part)).toEqual([
    ...["Plans", "Note: See plan 7", "Open: Open", "Fixed: Fixed", "Line", "Ask"],
    "Question: Sure?",
  ]);
  const line = newPart(part.list.cells.find(({ rows }) => rows)?.rows as Cells);
  take(line, Row());
  expect(standsOut(line)).toEqual({ Hash: '<code translate="no">4faeec6</code>' });
});

it("finds what code gives to a single box", () => {
  const { list } = partOf(fill(chats, "Chats", values));
  const Yes = { onPress: nothing, says: "Yes" };
  const all = { ...values, Ask: { Question: "Sure?", Yes } };
  const given = (name: string): unknown =>
    givenTo(list, all, list.cells.find(({ box }) => box.name === name)?.at ?? -1);
  expect(given("New")).toBe(nothing);
  expect(given("Ask")).toBe(all.Ask);
  expect(given("Yes")).toBe(Yes);
  expect(given("Offline")).toBeUndefined();
});

it("hands on the rows of a list, and leaves out a list without any", () => {
  const part = partOf(fill(chats, "Chats", values));
  const list = part.list.cells.find(({ rows }) => rows);
  const rows = list && rowsOf(part, list);
  expect(rows?.items).toBe(people);
  const said = people.map((chat) => {
    const one = newPart(list?.rows as Cells);
    take(one, rows?.row(chat as never, undefined as never));
    return seen(one);
  });
  expect(said).toEqual([
    ["Chat", "Name: Ada", "Online: On"],
    ["Chat", "Name: Ben"],
  ]);
  const nobody = fill(chats, "Chats", { ...values, Chat: each([], ChatRow) });
  expect(seen(partOf(nobody))).not.toContain("Chat");
  const waiting = fill(chats, "Chats", { ...values, Chat: each(undefined, ChatRow) });
  expect(seen(partOf(waiting))).not.toContain("Chat");
});

it("finds the values of a part used again in its own object", () => {
  const Rows = { is: "empty", Chat: each(people, ChatRow) } as const;
  expect(seen(partOf(fill(chats, "Phone", { Rows })))).toEqual([
    "Phone",
    "Rows",
    "Hint: No chats yet.",
  ]);
});

it("never says an example, whatever code gives", () => {
  const team = drawing({
    Team: screen({
      Who: text("Ada").example,
      Send: button("Send 3 files").example,
      Role: text("Warden"),
    }),
  });
  const says = (given: unknown): readonly string[] => {
    const part = newPart(prepare(team, "Team", bones));
    take(part, given);
    return seen(part);
  };
  const Send = { onPress: nothing, says: "Send it" };
  expect(says({ Who: "Ben", Send })).toEqual([
    ...["Team", "Who: Ben", "Send: Send it", "Role: Warden"],
  ]);
  // The compiler asks for the words. Whoever leaves them out all the same shows nothing there.
  for (const given of [undefined, {}, { Who: undefined, Send: nothing }]) {
    expect(says(given)).toEqual(["Team", "Who", "Send", "Role: Warden"]);
  }
});

it("shows a part used again when code says the state of that part", () => {
  const game = drawing({
    Desk: screen({
      World: column.onlyIn("playing")({ Score: text }),
      Failed: text("It didn't load.").onlyIn("failed"),
    }),
    Phone: screen({ World: same("Desk.World"), Failed: same("Desk.Failed") }),
    // It repeats one that repeats another one, and that one says the state.
    Watch: screen({ World: same("Phone.World") }),
  });
  const World = { Score: "12" };
  const all = ["World", "Score: 12"];
  expect(seen(partOf(fill(game, "Phone", { is: "playing", World })))).toEqual(["Phone", ...all]);
  expect(seen(partOf(fill(game, "Phone", { is: "failed", World: undefined })))).toEqual([
    "Phone",
    "Failed: It didn't load.",
  ]);
  expect(seen(partOf(fill(game, "Phone", { is: null, World })))).toEqual(["Phone"]);
  expect(seen(partOf(fill(game, "Watch", { is: "playing", World })))).toEqual(["Watch", ...all]);
  expect(seen(partOf(fill(game, "Watch", { is: null, World })))).toEqual(["Watch"]);
});

it("opens and closes a borrowed dialog, and it lies over the page that borrows it", () => {
  const chat = drawing({
    Desk: screen({
      Places: column({ Home: link("Home") }),
      Menu: column.over("Places")({ Leave: button("Leave") }),
      Confirm: column.over("Desk").at("middle")({ Yes: button("Yes") }),
    }),
    Phone: screen({
      Side: same("Desk.Places"),
      Menu: same("Desk.Menu"),
      Confirm: same("Desk.Confirm"),
    }),
  });
  const shown = (Confirm: { readonly Yes: () => void } | null): Part =>
    partOf(fill(chat, "Phone", { Side: { Home: "/" }, Menu: null, Confirm }));
  expect(seen(shown(null))).toEqual(["Phone", "Side", "Home: Home"]);
  const { list, isThere } = shown({ Yes: nothing });
  const [confirm, menu] = ["Confirm", "Menu"].map((name) =>
    list.cells.find(({ box }) => box.name === name),
  ) as [Cell, Cell];
  expect([isThere[confirm.at], confirm.up, confirm.isDialog]).toEqual([true, 0, true]);
  // What the menu lies over is borrowed as well, so it lies over that here.
  expect(list.cells[menu.up]?.box.name).toBe("Side");
});

it("asks the box that something is written in, not only the one it lies over", () => {
  const map = drawing({
    Home: screen({
      World: column({ Sea: text("Sea") }),
      Side: column.onlyIn("open")({ Pin: text("Here").over("World").onlyIn("new") }),
    }),
  });
  const isPinned = (is: "open" | null, Side: "new" | null): boolean =>
    seen(partOf(fill(map, "Home", { is, Side }))).includes("Pin: Here");
  expect([isPinned("open", "new"), isPinned("open", null), isPinned(null, "new")]).toEqual([
    true,
    false,
    false,
  ]);
});

it("lets a part of a back end say its name", () => {
  const back = drawing({ Mill: column({ Gate: service, Load: service("Load balancer") }) });
  const part = newPart(prepare(back, "Mill", bones));
  take(part, {});
  expect(seen(part)).toEqual(["Mill", "Gate: Gate · service", "Load: Load balancer"]);
});

it("reads a single value as what it means for a box that can be used", () => {
  expect(handsOf(nothing)).toEqual({ onPress: nothing });
  expect(handsOf(null)).toEqual({ onPress: null });
  expect(handsOf("/home")).toEqual({ to: "/home" });
  const name = { value: "Hi", onType: nothing };
  expect(handsOf(name)).toBe(name);
  expect(handsOf(undefined)).toEqual({});
});

it("knows whether something can be pressed", () => {
  const some = [nothing, { onPress: nothing }, null, { onPress: null }, undefined];
  expect(some.map(canPress)).toEqual([true, true, false, false, true]);
});

it("lets code count more than the drawing, for whether something can be used, and is on", () => {
  const all = drawing({
    Home: screen({
      Save: button("Save"),
      Dead: button("Dead").disabled,
      Trips: link("Trips").disabled,
      Name: field("Name").disabled,
      Find: field("Find"),
      Dark: toggle("Dark").on.disabled,
      Tab: button("Tab").on,
      Icon: button.disabled,
      Hint: text("Hi"),
    }),
  });
  const { cells } = prepare(all, "Home", bones);
  const cell = (name: string): Cell => cells.find(({ box }) => box.name === name) as Cell;
  const is = (name: string, given?: unknown): readonly [isOff: boolean, isOn: boolean] => [
    isOff(cell(name), given),
    isOn(cell(name), given),
  ];
  const [go, off, live] = [(): void => undefined, [true, false], [false, false]];
  expect(is("Save")).toEqual(live);
  expect(is("Save", null)).toEqual(off);
  for (const name of ["Dead", "Trips", "Name", "Icon"]) {
    expect(is(name), name).toEqual(off);
  }
  expect(is("Dark")).toEqual([true, true]);
  // As soon as code gives it something to do, it isn't dead any more.
  expect(is("Dead", go)).toEqual(live);
  expect(is("Trips", "/trips")).toEqual(live);
  expect(is("Name", { value: "", onType: go })).toEqual(live);
  expect(is("Dark", { on: false, onToggle: go })).toEqual(live);
  // Code can turn a field off as well, whatever stands in it.
  expect(is("Find", { value: "", onType: go })).toEqual(live);
  for (const name of ["Find", "Name"]) {
    expect(is(name, { value: "Ada", onType: null, onEnter: go }), name).toEqual(off);
  }
  // And a switch, which goes on showing how it is.
  expect(is("Dark", { on: true, onToggle: null })).toEqual([true, true]);
  expect(is("Dark", { on: false, onToggle: null })).toEqual(off);
  // Its words alone are nothing to do.
  expect(is("Icon", { says: "Save" })).toEqual(off);
  expect(is("Icon", "Save")).toEqual(off);
  // For a tab, the drawing says it, unless code does.
  expect(is("Tab", go)).toEqual([false, true]);
  expect(is("Tab", { onPress: go, on: false })).toEqual(live);
  expect(is("Save", { onPress: go, on: true })).toEqual([false, true]);
  expect(is("Hint", null)).toEqual(live);
});

it("lets nobody choose where code says so, where there is nothing to choose from, and where the drawing says it", () => {
  const all = drawing({
    Home: screen({
      Size: choice("Choose a size"),
      Color: choice("Choose a color").disabled,
      Role: choice.disabled,
    }),
  });
  const { cells } = prepare(all, "Home", bones);
  const isDead = (name: string, given?: unknown): boolean =>
    isOff(cells.find(({ box }) => box.name === name) as Cell, given);
  const live = { value: null, options: ["s", "m"], onChoose: nothing };
  for (const name of ["Size", "Color", "Role"]) {
    expect(isDead(name, live), name).toBe(false);
    expect(isDead(name, { ...live, onChoose: null }), name).toBe(true);
    // As long as nobody knows what there is, or when there is nothing.
    expect(isDead(name, { ...live, options: undefined }), name).toBe(true);
    expect(isDead(name, { ...live, options: [] }), name).toBe(true);
    // A server can send anything, and nobody can choose one of these.
    expect(isDead(name, { ...live, options: [null, {}, { says: "Small" }] }), name).toBe(true);
    expect(isDead(name, { ...live, options: { s: "Small" } }), name).toBe(true);
    expect(isDead(name), name).toBe(true);
  }
  expect(isDead("Role", "Role")).toBe(true);
  // Without any code, such as on a board, only the drawing says it.
  const Bare = prepare(all, "Home", bones).cells.map(({ needed: _, ...cell }) => cell as Cell);
  expect(Bare.filter((cell) => isOff(cell, undefined)).map(({ box }) => box.name)).toEqual([
    "Color",
    "Role",
  ]);
});

it("reads what there is to choose from, whatever a server sends", () => {
  const given = (value: unknown, ...options: readonly unknown[]): object => ({ value, options });
  const sizes = given("m", "s", { id: "m", says: "Medium" }, 40);
  expect(optionsIn(sizes)).toEqual([
    { id: "s", says: "s" },
    { id: "m", says: "Medium" },
    { id: 40, says: "40" },
  ]);
  expect(chosenIn(sizes)).toEqual({ id: "m", says: "Medium" });
  expect(chosenIn({ ...sizes, value: 40 })).toEqual({ id: 40, says: "40" });
  // A text isn't the number that looks the same.
  for (const value of ["40", "xl", "Medium", null, undefined, { id: "m" }, Number.NaN]) {
    expect(chosenIn({ ...sizes, value }), String(value)).toBeUndefined();
  }
  // Whatever isn't one is left out. One without words that are text is called by its id.
  const odd = given(undefined, null, ["s"], {}, { id: null }, { id: "l", says: 3 }, { id: "xs" });
  expect(optionsIn(odd)).toEqual([
    { id: "l", says: "l" },
    { id: "xs", says: "xs" },
  ]);
  expect(chosenIn(odd)).toBeUndefined();
  // Words are one line, as a browser shows them. A blank that keeps two words together stays.
  const long = given("a", { id: "a", says: "  North\n\tRhine\u00A0 " }, { id: "b", says: " \n " });
  expect(optionsIn(long).map(({ says }) => says)).toEqual(["North Rhine\u00A0", "b"]);
  expect([undefined, null, "s", nothing, {}].flatMap(optionsIn)).toEqual([]);
});

it("shows a box with two states only when both of them hold", () => {
  const wait = drawing({
    Home: screen.states({
      loading: {
        Spinner: picture,
        Slow: text("Taking longer").onlyIn("slow"),
      },
      ready: { Done: text("Here").onlyIn("online").onlyIn("paid") },
    }),
  });
  const shown = (is: readonly ("loading" | "slow" | "ready" | "online" | "paid")[] | null) =>
    seen(partOf(fill(wait, "Home", { is })));
  expect(shown(["loading"])).toEqual(["Home", "Spinner"]);
  expect(shown(["slow"])).toEqual(["Home"]);
  expect(shown(["loading", "slow"])).toEqual(["Home", "Spinner", "Slow: Taking longer"]);
  expect(shown(["ready", "online"])).toEqual(["Home"]);
  expect(shown(["ready", "online", "paid"])).toEqual(["Home", "Done: Here"]);
});
