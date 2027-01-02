import { expect, it, vi } from "vitest";
import { now } from "#board/follow";
import { change } from "#bones/lines";
import { readText, writeText } from "#bones/text";
import { type Look, Trial } from "#twin/trial";

const TEXT = `Home: screen, 390 x 844
  Head: row
    Menu: button
    Settings: button
  Search: field "Search"
  List: rest, scrolls
    Row: 72 high, only in filled, many
      Name: text
      Star: switch "Star"
      Drop: button "Drop"
    Hint: text "Nothing yet.", only in empty
  Tags
    Tag: many
  Send: button
  Places: over Home, left
    Out: button

Profile: screen, 390 x 844
  Back: button
  Same list: same as Home.List
  Mute: switch "Mute", on
  Off: switch "Off", disabled
  Ways in
    Google: button
    Mail: button

Settings page: screen, 390 x 844
  Home: link
  Sure: over Settings page, middle
    No: button

Store: database

Menu -> Home.Places: opens
Out -> Home.Places: closes
Home.Head.Settings -> Settings page: goes there
Home.List.Row -> Profile: goes there
Search -> Profile: finds them
Home.Send -> Store: writes to
Profile.Back -> Home: goes back
Ways in -> Settings page: goes there
Settings page.Home -> Home: goes there
`;
type Values = Readonly<Record<string, unknown>>;
interface Tried {
  readonly trial: Trial;
  readonly says: string[];
  readonly onChange: () => void;
  /** What a box gets right now, by its keys. */
  readonly at: (...keys: readonly (string | number)[]) => Values;
  readonly press: (...keys: readonly (string | number)[]) => void;
  /** Somebody else changes the drawing. Says whether the page is still there. */
  readonly draw: (...lines: readonly string[]) => boolean;
}
function tryIt(page = "Home", stateOf?: (path: string) => string | undefined): Tried {
  let { tree } = readText(TEXT);
  const [says, onChange]: [string[], () => void] = [[], vi.fn()];
  const trial = new Trial({ tree, page, stateOf, onChange, onSay: (what) => says.push(what) });
  const at = (...keys: readonly (string | number)[]): Values => {
    let values = trial.filled().values as Values;
    for (const key of keys) {
      values = (
        typeof key === "number" ? (values["row"] as (item: number) => unknown)(key) : values[key]
      ) as Values;
    }
    return values;
  };
  const press = (...keys: readonly (string | number)[]): void =>
    (at(...keys)["onPress"] as () => void)();
  const draw = (...lines: readonly string[]): boolean => {
    const { moved, wrong = [], ...answer } = change(tree, lines.join("\n"));
    expect(wrong).toEqual([]);
    ({ tree } = answer);
    return trial.show(tree, (path) => now(path, moved));
  };
  return { trial, says, onChange, at, press, draw };
}
it("goes from page to page, and to the one that one came from it's back", () => {
  const { trial, press, onChange } = tryIt();
  press("Settings");
  expect(trial.at).toBe("Settings page");
  press("Home");
  expect(trial.at).toBe("Home");
  press("Row", 1);
  expect(trial.at).toBe("Profile");
  expect(onChange).toHaveBeenCalledTimes(3);
  // A button that has no arrow itself follows that of the box around it, which nobody could press.
  press("Google");
  expect(trial.at).toBe("Settings page");
});

it("opens what lies on top, and closes it by its own button, by the same one again, and when the player asks", () => {
  const { at, press } = tryIt();
  const isOpen = (): boolean => at()["Places"] !== null;
  const ways = [
    () => press("Places", "Out"),
    () => press("Menu"),
    // A press beside it, or Escape.
    () => (at("Places")["onClose"] as () => void)(),
  ];
  for (const close of ways) {
    expect(isOpen()).toBe(false);
    press("Menu");
    expect(isOpen()).toBe(true);
    close();
  }
  expect(isOpen()).toBe(false);
  // Whoever goes to another page and comes back finds it closed.
  press("Menu");
  press("Settings");
  press("Home");
  expect(isOpen()).toBe(false);
  expect(tryIt("Home.Places.Out").at()["Places"]).not.toBeNull();
});

it("remembers what somebody has typed and turned, for each row, and also when they come back", () => {
  const { trial, at, press } = tryIt();
  const type = (text: string): void => (at("Search")["onType"] as (text: string) => void)(text);
  const before = at("Search");
  type("Ada");
  expect([at("Search")["value"], before["value"]]).toEqual(["Ada", "Ada"]);
  const star = (row: number): unknown => at("Row", row, "Star")["on"];
  (at("Row", 2, "Star")["onToggle"] as (on: boolean) => void)(true);
  expect([star(0), star(1), star(2)]).toEqual([false, false, true]);
  // For a field, Enter is what a press is for a button.
  (at("Search")["onEnter"] as () => void)();
  expect(trial.at).toBe("Profile");
  expect(at("Mute")["on"]).toBe(true);
  press("Back");
  expect([at("Search")["value"], star(2)]).toEqual(["Ada", true]);
  expect(tryIt().at("Search")["value"]).toBe("");
});

it("remembers what somebody has chosen, for each row, and follows the arrow of a choice", () => {
  const { tree } = readText(`Order: screen
  Size: choice "Choose a size"
  Shirt: many
    Fit: choice "Fit"
  Done: choice "Ready?", disabled

Thanks: screen
  Back: button

Order.Shirt.Fit -> Thanks: goes there
Thanks.Back -> Order: goes back
`);
  interface Order extends Values {
    readonly Size: Values & { readonly onChoose: (option: string) => void };
    readonly Shirt: { readonly row: (item: number) => { readonly Fit: Order["Size"] } };
    readonly Back: { readonly onPress: () => void };
  }
  const begin = (isFilled: boolean): { readonly trial: Trial; readonly at: () => Order } => {
    const trial = new Trial({ tree, page: "Order", isFilled, onChange: vi.fn(), onSay: vi.fn() });
    return { trial, at: () => trial.filled().values as Order };
  };
  const { trial, at } = begin(false);
  const chosen = ({ Size, Shirt: { row } }: Order): readonly unknown[] =>
    [Size, row(0).Fit, row(1).Fit].map(({ value }) => value);
  // Nobody knows what there is. So it's three of which one sees that.
  expect(at().Size).toMatchObject({ value: null, options: ["First", "Second", "Third"] });
  expect(at()["Done"]).not.toHaveProperty("options");
  at().Size.onChoose("Second");
  expect([trial.at, chosen(at())]).toEqual(["Order", ["Second", null, null]]);
  at().Shirt.row(1).Fit.onChoose("Third");
  expect(trial.at).toBe("Thanks");
  at().Back.onPress();
  expect(chosen(at())).toEqual(["Second", null, "Third"]);
  const { tree: next, moved } = change(tree, "rename Order.Size: Shirt size");
  trial.show(next, (path) => now(path, moved));
  expect(at()["Shirt size"]).toMatchObject({ value: "Second" });
  // Where somebody wants to see something in all of them, that's the first one.
  expect(chosen(begin(true).at())).toEqual(["First", "First", "First"]);
});

it("remembers where somebody has pulled a knob, for each row, and follows the arrow of a slider", () => {
  const { tree } = readText(`Room: screen
  Loud: slider
  Lamp: many
    Light: slider
  Dead: slider, disabled

Done: screen
  Back: button

Room.Lamp.Light -> Done: goes there
Done.Back -> Room: goes back
`);
  interface Room extends Values {
    readonly Loud: Values & { readonly onChoose: (value: number) => void };
    readonly Lamp: { readonly row: (item: number) => { readonly Light: Room["Loud"] } };
    readonly Back: { readonly onPress: () => void };
  }
  const trial = new Trial({ tree, page: "Room", onChange: vi.fn(), onSay: vi.fn() });
  const at = (): Room => trial.filled().values as Room;
  const numbers = ({ Loud, Lamp: { row } }: Room): readonly unknown[] =>
    [Loud, row(0).Light, row(1).Light, row(2).Light].map(({ value }) => value);
  // The first ones are as one has seen them on a board, and all of them as in the lab.
  expect(numbers(at())).toEqual([50, 50, 0, null]);
  expect(at().Loud).not.toHaveProperty("options");
  expect(at()["Dead"]).toEqual({ value: 50 });
  at().Loud.onChoose(0);
  at().Lamp.row(1).Light.onChoose(80);
  expect(trial.at).toBe("Done");
  at().Back.onPress();
  expect(numbers(at())).toEqual([0, 50, 80, null]);
});

it("follows the arrow of a field as soon as somebody has given files to it, and keeps none of them", () => {
  const { tree } = readText(`Boat: screen
  Photo: field "Photo", takes picture
  Papers: field "Papers", takes files
  Closed: field "Closed", takes files, disabled

Thanks: screen

Boat.Photo -> Thanks: shows it
`);
  interface Boat extends Values {
    readonly Photo: Values & { readonly onFiles: (files: readonly unknown[]) => void };
    readonly Papers: Boat["Photo"];
  }
  const [onChange, onSay] = [vi.fn(), vi.fn()];
  const trial = new Trial({ tree, page: "Boat", isFilled: true, onChange, onSay });
  const { Photo, Papers, Closed } = trial.filled().values as Boat;
  expect([Photo["several"], Papers["several"], Closed]).toEqual([false, true, {}]);
  expect([Photo, Papers].some((one) => "value" in one)).toBe(false);
  // Without an arrow, there is nothing to say: somebody has seen how it works.
  Papers.onFiles([{}]);
  expect([trial.at, onChange.mock.calls, onSay.mock.calls]).toEqual(["Boat", [], []]);
  Photo.onFiles([{}]);
  expect([trial.at, onChange.mock.calls]).toEqual(["Thanks", [[]]]);
});

it("says what a drawing can't do alone, and when what one presses has no arrow yet", () => {
  const { trial, says, at, press, draw, onChange } = tryIt();
  press("Send");
  expect(says).toEqual(["Send writes to Store"]);
  // A row leads somewhere, but this button in it doesn't say where.
  press("Row", 0, "Drop");
  expect([trial.at, says]).toEqual(["Home", ["Send writes to Store", '"Drop" has no arrow yet']]);
  expect(onChange).not.toHaveBeenCalled();
  // A switch turns itself, and a link whose arrow leads to this very page has an arrow already.
  (at("Row", 0, "Star")["onToggle"] as (on: boolean) => void)(true);
  draw("add Home.Here: link, last", "add Home.Alone: link, last", "Home.Here -> Home: stays");
  press("Here");
  expect(says).toHaveLength(2);
  press("Alone");
  expect(says.at(-1)).toBe("Alone has no arrow yet");
});

it("has enough rows to scroll where a list stands in something that scrolls", () => {
  const { at } = tryIt();
  expect([at("Row")["items"], at("Tag")["items"]].map((all) => (all as unknown[]).length)).toEqual([
    20, 3,
  ]);
});

it("begins with the states that one looks at on the board, and shows others when somebody chooses them", () => {
  const { trial, at, press } = tryIt("Home", (path) =>
    path === "Home.List" ? "empty" : undefined,
  );
  const looks = (): unknown =>
    trial.looks.map(({ name, all }) => [
      name,
      ...all.map(({ says, isOn }) => (isOn ? `[${says}]` : says)),
    ]);
  const choose = (says: string): void =>
    trial.looks
      .flatMap(({ all }) => all)
      .find((one) => one.says === says)
      ?.choose();
  expect(at("List")["is"]).toEqual(["empty"]);
  expect(looks()).toEqual([
    ["List", "filled", "[empty]"],
    ["On top", "Places"],
  ]);
  choose("filled");
  choose("Places");
  expect(at("List")["is"]).toEqual(["filled"]);
  expect(looks()).toEqual([
    ["List", "[filled]", "empty"],
    ["On top", "[Places]"],
  ]);
  // The same part on another page shows the same.
  press("Row", 0);
  expect(looks()).toEqual([["Same list", "[filled]", "empty"]]);
  // Something is always in one of those, so a second press changes nothing.
  choose("filled");
  expect(looks()).toEqual([["Same list", "[filled]", "empty"]]);
});

it("shows a state together with the one that something in there needs as well", () => {
  const { tree } = readText(`Home: screen
  List
    Row: text "Ada", only in filled
    Gray: box, only in loading
    Late: text "The server is slow", only in loading, only in slow
`);
  const says: string[] = [];
  const begin = { tree, page: "Home", onChange: () => says.push("other"), onSay: () => undefined };
  const isOf = (trial: Trial): unknown =>
    (trial.filled().values as { List: { is: unknown } }).List.is;
  const lookIn = (trial: Trial, name: string): Look | undefined =>
    trial.looks.flatMap(({ all }) => all).find((one) => one.says === name);
  const trial = new Trial(begin);
  expect(isOf(trial)).toEqual(["filled"]);
  lookIn(trial, "slow")?.choose();
  expect(isOf(trial)).toEqual(["loading", "slow"]);
  expect(trial.looks[0]?.all.map((one) => one.isOn)).toEqual([false, true, true]);
  lookIn(trial, "loading")?.choose();
  expect(isOf(trial)).toEqual(["loading"]);
  // Whoever begins it can say one of them, or both.
  for (const stateOf of [() => "slow", () => ["loading", "slow"]]) {
    expect(isOf(new Trial({ ...begin, stateOf }))).toEqual(["loading", "slow"]);
  }
});

it("shows what is wrong with a field once somebody chooses that, and nothing is wrong with the others", () => {
  const { tree } = readText(`Join: screen
  Name label: text "Name", for Name
  Name: field "Ada Lovelace"
  Name mistake: text "Say who you are", for Name, only in wrong
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address", for Email, only in wrong, over Join, below Name
  Code: field, takes code
`);
  const trial = new Trial({ tree, page: "Join", onChange: vi.fn(), onSay: vi.fn() });
  const wrong = (): unknown => {
    const values = trial.filled().values as Readonly<Record<string, Values>>;
    return ["Name", "Email", "Code"].map((name) => values[name]?.["wrong"]);
  };
  const names = trial.looks.map(({ name, all }) => [name, ...all.map(({ says }) => says)]);
  expect(names).toEqual([
    ["Name", "wrong"],
    ["Email", "wrong"],
  ]);
  expect(wrong()).toEqual([undefined, undefined, undefined]);
  const [name, email] = trial.looks.map(({ all }) => all[0]);
  // The text that says so stands at another field, and that isn't wrong because of it.
  email?.choose();
  expect(wrong()).toEqual([undefined, true, undefined]);
  expect(trial.looks.map(({ all }) => all[0]?.isOn)).toEqual([false, true]);
  name?.choose();
  expect(wrong()).toEqual([true, true, undefined]);
  // A second press lets it go again.
  trial.looks[1]?.all[0]?.choose();
  expect(wrong()).toEqual([true, undefined, undefined]);
});

it("knows what is wrong with each field by itself, also when several of them are the same part", () => {
  const { tree } = readText(`Join: screen
  Post: same as Mail
  Post mistake: text "No post gets there", for Post, only in wrong
  Reply: same as Mail
  Reply mistake: text "Nobody can answer that", for Reply, only in wrong
  Next: button
Other: screen
  Post: same as Mail
  Post mistake: text "Not there either", for Other.Post, only in wrong
Mail: field, takes email
Join.Next -> Other: goes there
`);
  const begin = { page: "Join", onChange: vi.fn(), onSay: vi.fn() };
  const trial = new Trial({ ...begin, tree });
  const wrong = (one: Trial, ...names: readonly string[]): unknown => {
    const values = one.filled().values as Readonly<Record<string, Values>>;
    return names.map((name) => values[name]?.["wrong"] === true);
  };
  const choose = (name: string): void =>
    trial.looks.find((one) => one.name === name)?.all[0]?.choose();
  expect(wrong(trial, "Post", "Reply")).toEqual([false, false]);
  choose("Post");
  expect(wrong(trial, "Post", "Reply")).toEqual([true, false]);
  expect(trial.looks.map(({ all }) => all[0]?.isOn)).toEqual([true, false]);
  choose("Reply");
  expect(wrong(trial, "Post", "Reply")).toEqual([true, true]);
  choose("Post");
  expect(wrong(trial, "Post", "Reply")).toEqual([false, true]);
  // Whoever begins it says it for one of them, by the address of that field.
  const stateOf = (path: string): string | undefined =>
    path === "Join.Post" ? "wrong" : undefined;
  expect(wrong(new Trial({ ...begin, tree, stateOf }), "Post", "Reply")).toEqual([true, false]);
  expect(wrong(new Trial({ ...begin, tree, stateOf, page: "Other" }), "Post")).toEqual([false]);
  // It stays with its field when that gets another name.
  const { tree: renamed, moved, wrong: refused = [] } = change(tree, "rename Join.Reply: Answer");
  expect(refused).toEqual([]);
  expect(trial.show(renamed, (path) => now(path, moved))).toBe(true);
  expect(wrong(trial, "Post", "Answer")).toEqual([false, true]);
  // And another page with the same part has nothing of it.
  const { Next } = trial.filled().values as { readonly Next: { readonly onPress: () => void } };
  Next.onPress();
  expect(trial.at).toBe("Other");
  expect(wrong(trial, "Post")).toEqual([false]);
});

it("changes nothing in the drawing, whatever somebody does", () => {
  const { trial, at, press } = tryIt();
  const { drawing } = trial.filled();
  const before = writeText(drawing);
  press("Menu");
  (at("Search")["onType"] as (text: string) => void)("Ada");
  (at("Row", 0, "Star")["onToggle"] as (on: boolean) => void)(true);
  trial.looks.forEach(({ all }) => all.forEach(({ choose }) => choose()));
  trial.lengthen(["Home"]);
  press("Settings");
  expect(writeText(drawing)).toBe(before);
});

it("stays the same page when somebody draws elsewhere, and is another one when that is to be seen here", () => {
  const { trial, press, draw } = tryIt("Profile");
  const { drawing } = trial.filled();
  expect(draw("add Settings page.New: button, last")).toBe(true);
  expect(trial.filled().drawing).toBe(drawing);
  // But a press already follows the arrows as they are now.
  draw("remove Ways in -> Settings page");
  expect(trial.filled().drawing).not.toBe(drawing);
  press("Google");
  expect(trial.at).toBe("Profile");
  // This page shows a part of that one.
  const second = trial.filled().drawing;
  draw("add Home.List.Foot: 20 high, last");
  expect(trial.filled().drawing).not.toBe(second);
});

it("keeps what somebody has typed, turned, opened and chosen when boxes get other names and places", () => {
  const { trial, at, press, draw } = tryIt();
  press("Menu");
  (at("Search")["onType"] as (text: string) => void)("Ada");
  (at("Row", 1, "Star")["onToggle"] as (on: boolean) => void)(true);
  trial.looks[0]?.all[0]?.choose();
  const isThere = draw(
    "rename Home.Search: Find",
    "rename Home.List.Row.Star: Liked",
    "rename Home.Places: Drawer",
    "rename Home: Start",
    "move Start.Find: into Start.Head, last",
  );
  expect(isThere).toBe(true);
  expect(trial.at).toBe("Start");
  expect(at("Find")["value"]).toBe("Ada");
  expect(at("Row", 1, "Liked")["on"]).toBe(true);
  expect(at()["Drawer"]).not.toBeNull();
  expect(at("List")["is"]).toEqual(["filled"]);
});

it("lets go of what is gone, and says when that's the page itself", () => {
  const { trial, at, press, draw } = tryIt();
  press("Menu");
  draw("remove Home.Places");
  expect(trial.looks.flatMap(({ all }) => all.map(({ says }) => says))).not.toContain("Places");
  // Undone, it's there again, and nobody has opened that one.
  draw("add Home.Places: over Home, left");
  expect(at()["Places"]).toBeNull();
  press("Settings");
  // The page that one came from goes away, and nobody has to notice.
  expect(draw("remove Profile.Same list", "remove Home")).toBe(true);
  expect(trial.at).toBe("Settings page");
  expect(at()["Home"]).toBeDefined();
  expect(draw("remove Settings page")).toBe(false);
});

it("lets a page scroll that is longer than there is room, and still has as many rows", () => {
  const { trial, at, draw } = tryIt();
  trial.lengthen(["Home"]);
  const home = (): unknown => trial.filled().drawing.boxes[0];
  expect(home()).toMatchObject({ name: "Home", scrolls: true });
  expect((at("Tag")["items"] as unknown[]).length).toBe(3);
  draw("rename Home: Start");
  expect(home()).toMatchObject({ name: "Start", scrolls: true });
});

it("says the examples of the drawing, and knows in which state a part is there that is used again", () => {
  const { tree } = readText(`Chat: screen, 390 x 844
  Row: many
    Who: text "Ada", example
    Drop: button
  Wait: over Chat, middle, only in waiting
    Stop: button "Stop"

Other: screen, 390 x 844
  Wait: over Other, same as Chat.Wait
  Say: field "Write to Ada", example
`);
  const open = (page: string): Trial =>
    new Trial({ tree, page, onChange: vi.fn(), onSay: vi.fn() });
  const valuesOn = (page: string): Values => open(page).filled().values as Values;
  const { row } = valuesOn("Chat")["Row"] as { readonly row: (item: number) => unknown };
  expect(row(0)).toMatchObject({ Who: { says: "Ada" }, Drop: { says: "Drop" } });
  const other = valuesOn("Other");
  expect(other["Say"]).toMatchObject({ says: "Write to Ada", value: "" });
  // It comes and goes with its state, also here. So nobody closes it.
  expect(other["Wait"]).not.toHaveProperty("onClose");
  expect(open("Other").looks).toMatchObject([{ name: "Other", all: [{ says: "waiting" }] }]);
});

it("begins with what somebody says is open, also in a part that is written on another page", () => {
  const { tree } = readText(`Home: screen
  Side
    Name: button
    Menu: over Home.Side, below Name
      Out: button
Home phone: screen
  Drawer: over Home phone, left
    Side: same as Home.Side
`);
  const open = ["Home phone.Drawer", "Home.Side.Menu", "Home.Side.Nothing"];
  const how = { tree, page: "Home phone", onChange: vi.fn(), onSay: vi.fn() };
  const values = (trial: Trial): unknown => trial.filled().values;
  expect(values(new Trial(how))).toMatchObject({ Drawer: null });
  const trial = new Trial({ ...how, open });
  expect(trial.at).toBe("Home phone");
  expect(values(trial)).toMatchObject({ Drawer: { Side: { Menu: { Out: { says: "Out" } } } } });
});

it("offers no menu whose button one never sees on that page, and a press that leads there only says so", () => {
  const { tree, wrong } = readText(`Welcome: screen
  Side: same as Side, as signed out
  Menu: over Welcome, below Side.Me
    Out: button
  Help: button
Home: screen
  Side: same as Side
  Menu: over Home, below Side.Me
    Out: button
  Help: button
Side
  Me: button, only in signed in
  Sign in: button, only in signed out
Welcome.Help -> Welcome.Menu: opens it
Home.Help -> Home.Menu: opens it`);
  expect(wrong).toEqual([]);
  const on = (page: string): unknown => {
    const says: string[] = [];
    const trial = new Trial({ tree, page, onChange: () => {}, onSay: (what) => says.push(what) });
    const { Help: help } = trial.filled().values as { readonly Help: Values };
    (help["onPress"] as () => void)();
    const looks = trial.looks.map(({ name, all }) => [
      name,
      all.map((one) => [one.says, one.isOn]),
    ]);
    return { looks, says };
  };
  expect(on("Welcome")).toEqual({ looks: [], says: ["Help opens it"] });
  const states = [
    "Side",
    [
      ["signed in", true],
      ["signed out", false],
    ],
  ];
  expect(on("Home")).toEqual({ looks: [states, ["On top", [["Menu", true]]]], says: [] });
});
it("begins with words in its fields and a picture where one is, if somebody wants to see them so", () => {
  const { tree } = readText(`Home: screen
  Name: field "Ada"
  Face: picture
  Rows: many
    Note: field "Hi"
`);
  const trial = new Trial({
    ...{ tree, page: "Home", isFilled: true, onChange: vi.fn(), onSay: vi.fn() },
  });
  interface Home {
    readonly Name: Values & { readonly onType: (text: string) => void };
    readonly Face: Values;
    readonly Rows: { readonly row: (item: number) => { readonly Note: Values } };
  }
  const home = (): Home => trial.filled().values as Home;
  expect(home().Face["src"]).toMatch(/^data:image/);
  expect(home().Rows.row(1).Note["value"]).toBe("Hi");
  expect(home().Name["value"]).toBe("Ada");
  // From then on, it holds what somebody types, also when that's nothing.
  home().Name.onType("");
  expect(home().Name["value"]).toBe("");
});

it("runs interactive form recipes in Try: stars, -/+ stepper, Other reveal, and card selection", () => {
  const { tree } = readText(`Form: screen
  Stars: choice "★", "★", "★", "☆", "☆", row
  Guests: row
    Less: button "−"
    Count: field "2", takes number, rest
    More: button "+"
  Heard
    Source: choice "A friend", "A harbour", "Other: …", column
    Where: field "Where?", only in other
  Cards: row
    Card: button, on, many
      Name: text "Berth", example
`);
  const [onChange, onSay] = [vi.fn(), vi.fn()];
  const trial = new Trial({ tree, page: "Form", onChange, onSay });
  const values = (): Values => trial.filled().values as Values;

  // Stars start empty when not filled, and picking a star fills up to that count with accessible names.
  const stars = () =>
    values()["Stars"] as {
      readonly value: number | null;
      readonly options: readonly {
        readonly id: number;
        readonly says: string;
        readonly called: string;
      }[];
      readonly onChoose: (id: number) => void;
    };
  expect(stars().value).toBeNull();
  expect(stars().options.map((one) => [one.says, one.called])).toEqual([
    ["☆", "1 star"],
    ["☆", "2 stars"],
    ["☆", "3 stars"],
    ["☆", "4 stars"],
    ["☆", "5 stars"],
  ]);
  stars().onChoose(3);
  expect(stars().value).toBe(3);
  expect(stars().options.map((one) => one.says)).toEqual(["★", "★", "★", "☆", "☆"]);

  // -/+ buttons step the sibling takes("number") field without saying "has no arrow yet".
  (values()["More"] as { readonly onPress: () => void }).onPress();
  expect((values()["Count"] as Values)["value"]).toBe("3");
  (values()["Less"] as { readonly onPress: () => void }).onPress();
  (values()["Less"] as { readonly onPress: () => void }).onPress();
  expect((values()["Count"] as Values)["value"]).toBe("1");

  // Choosing "Other: …" reveals the sibling field only in "other", and choosing another option hides it again.
  expect((values()["Heard"] as Values)["is"]).toEqual([]);
  (values()["Source"] as { readonly onChoose: (id: string) => void }).onChoose("Other: …");
  expect((values()["Heard"] as Values)["is"]).toEqual(["other"]);
  (values()["Source"] as { readonly onChoose: (id: string) => void }).onChoose("A friend");
  expect((values()["Heard"] as Values)["is"]).toEqual([]);

  // button.many.on cards default to row 0 selected, and pressing another card moves selection there.
  const cards = () =>
    values()["Card"] as {
      readonly row: (item: number) => { readonly on: boolean; readonly onPress: () => void };
    };
  expect([0, 1, 2].map((k) => cards().row(k).on)).toEqual([true, false, false]);
  cards().row(2).onPress();
  expect([0, 1, 2].map((k) => cards().row(k).on)).toEqual([false, false, true]);
  expect(onSay).not.toHaveBeenCalled();

  // Filled mode starts stars at the drawing's initial ★ count (3).
  const filledTrial = new Trial({
    tree,
    page: "Form",
    isFilled: true,
    onChange: vi.fn(),
    onSay: vi.fn(),
  });
  const filledStars = (filledTrial.filled().values as Values)["Stars"] as {
    readonly value: number;
    readonly options: readonly { readonly says: string }[];
  };
  expect(filledStars.value).toBe(3);
  expect(filledStars.options.map((one) => one.says)).toEqual(["★", "★", "★", "☆", "☆"]);
});
