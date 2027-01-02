import { expect, it } from "vitest";
import { find } from "#bones/address";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { bringChoices } from "#draw/choice";
import {
  box,
  button,
  column,
  drawing,
  field,
  link,
  model,
  picture,
  row,
  same,
  screen,
  service,
  text,
  title,
} from "#draw/index";
import { bringTables } from "#draw/table";
import {
  type Cell,
  type Cells,
  isBlock,
  isInHanging,
  isLifted,
  isScroller,
  type Page,
  prepare,
  prepareFor,
  scrollerOf,
} from "#engine/page";
import { asLook } from "#flesh/dress";
import { bones } from "#skin/bones";
import { larger, withoutNames } from "#skin/skin";
import { dress } from "#solid/dress";

const pageOf = (tree: Tree, address: string): Page => prepare(tree, address, bones);
const names = ({ cells }: Cells): readonly string[] => cells.map(({ box: { name } }) => name);
function cell(list: Cells, name: string): Cell {
  const found = list.cells.find((one) => one.box.name === name);
  if (!found) {
    throw new Error(`no cell is called ${name}`);
  }
  return found;
}

const chats = drawing({
  Chats: screen.wide(390).high(844)({
    Head: row.high(56)({ Title: title("Your chats").rest, New: button("New") }),
    List: column.rest.scrolls({
      Chat: row.many.high(72)({ Name: text.rest, Online: picture.onlyIn("online") }),
      Hint: text("No chats yet.").at("top middle").onlyIn("empty"),
    }),
    Ask: column.wide(300).over("Chats").at("middle")({ Topic: field("Chat title") }),
    Saved: text("Saved").over("Chats").at("bottom"),
  }),
});

it("puts every box into one list, each followed by what is inside of it", () => {
  const page = pageOf(chats, "Chats");
  const wanted = "Chats Head Title New List Chat Hint Ask Topic Saved".split(" ");
  expect(names(page)).toEqual(wanted);
  const around = page.cells.map(({ up }) => page.cells[up]?.box.name);
  expect(around.join(" ")).toBe(" Chats Head Head Chats List List Chats Ask Chats");
  expect(page.cells.map(({ at }) => at)).toEqual(wanted.map((_, at) => at));
  expect([cell(page, "Head").end, cell(page, "List").end, cell(page, "Chats").end]).toEqual([
    4, 7, 10,
  ]);
});

it("keeps the boxes of a row in a list of their own", () => {
  const page = pageOf(chats, "Chats");
  const { rows, size, along, look } = cell(page, "Chat");
  // The list has no size and no look. That's what each of its rows has.
  expect([size, along, look.line, look.padX]).toEqual([[-1, -1], 1, 0, 0]);
  expect(rows && names(rows)).toEqual(["Chat", "Name", "Online"]);
  expect(rows?.cells[0]).toMatchObject({ up: -1, size: [-1, 72], along: 0 });
  const ids = [...page.cells, ...(rows?.cells ?? [])].map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
});

it("knows how far it is from one row to the next, where the drawing says how high they are", () => {
  const home = drawing({
    Home: screen.row({
      Main: column.rest({
        Chat: row.many.high(72)({ Name: text }),
        // Less than its own padding, which is 6 above and 6 below.
        Line: row.many.high(4)({ Name: text }),
        // As high as its words, side by side, or in a box that is as wide as the widest of them.
        Open: row.many({ Name: text }),
        Strip: row({ Tag: box.many.high(30) }),
        Card: column.at("left")({ Fact: row.many.high(30)({ Name: text }) }),
        // This one is as wide as somebody says, so its rows don't matter for that.
        Wide: column.at("left").wide(200)({ Point: row.many.high(30)({ Name: text }) }),
      }),
      Side: column({ Friend: row.many.high(56)({ Name: text }) }),
      Menu: column.over("Main").at("top left")({ Pick: row.many.high(40)({ Name: text }) }),
      Toast: row.many.high(40).over("Main").at("bottom right")({ Name: text }),
    }),
  });
  const page = pageOf(home, "Home");
  const pitch = (name: string): number | undefined => cell(page, name).pitch;
  expect([pitch("Chat"), pitch("Line"), pitch("Point")]).toEqual([82, 22, 40]);
  for (const name of ["Open", "Tag", "Fact", "Friend", "Pick", "Toast"]) {
    expect([name, pitch(name)]).toEqual([name, undefined]);
  }
});

it("knows where a box sits, how it runs, and what it can do", () => {
  const page = pageOf(chats, "Chats");
  expect(cell(page, "Hint").sits).toEqual(["middle", "start"]);
  expect(cell(page, "Head")).toMatchObject({ along: 0, size: [-1, 56], sits: ["fill", "fill"] });
  // The size of a screen is what its drawing assumes. The window has the last word.
  expect(cell(page, "Chats").size).toEqual([-1, -1]);
  expect(page.cells.filter(isScroller).map(({ box: { name } }) => name)).toEqual(["List", "Ask"]);
  // Somebody can type into Ask. Saved only says something.
  expect([cell(page, "Ask").isDialog, cell(page, "Saved").isDialog]).toEqual([true, false]);
});

it("is a dialog in the middle and along a side, and not at an edge or beside its button", () => {
  const all = drawing({
    Home: screen({
      Go: button("Go"),
      List: column.rest,
      Middle: column.over("Home").at("middle")({ A: button("A") }),
      Whole: column.over("Home")({ B: button("B") }),
      Left: column.over("Home").at("left")({ C: button("C") }),
      Right: column.over("Home").at("right")({ D: button("D") }),
      Top: row.over("Home").at("top")({ E: button("E") }),
      Bottom: row.over("Home").at("bottom")({ F: button("F") }),
      Corner: column.over("Home").at("top right")({ G: button("G") }),
      Under: column.over("Home").at("top middle")({ H: button("H") }),
      Beside: column.over("Home").at("left middle")({ I: button("I") }),
      Menu: column.over("Home").below("Go")({ J: button("J") }),
      Inner: column.over("List").at("middle")({ K: button("K") }),
    }),
  });
  const { cells } = pageOf(all, "Home");
  const dialogs = cells.filter(({ isDialog }) => isDialog).map(({ box: { name } }) => name);
  expect(dialogs).toEqual(["Middle", "Whole", "Left", "Right"]);
});

it("counts a button that is used again, for a dialog and for a row that one can press", () => {
  const tree = drawing({
    Desk: screen({ Yes: button("Yes") }),
    Phone: screen({
      Chat: row.many({ Name: text, Go: same("Desk.Yes") }),
      Ask: column.over("Phone").at("middle")({ Question: text("Sure?"), Go: same("Desk.Yes") }),
      Said: column.over("Phone").at("middle")({ Answer: text("Yes.") }),
    }),
  });
  const page = pageOf(tree, "Phone");
  expect([cell(page, "Ask").isDialog, cell(page, "Said").isDialog]).toEqual([true, false]);
  expect(cell(page, "Chat").rows?.cells[0]?.holdsUsed).toBe(true);
});
it("only counts what one can see there when a page always shows a part in one state", () => {
  const tree = drawing({
    Phone: screen({
      Ask: same("Sure").as("asking").over("Phone").at("middle"),
      Said: same("Sure").as("done").over("Phone").at("middle"),
      Row: same("Sure").as("done").many,
      More: button("More"),
      Menu: same("Sure").as("asking").over("Phone").below("More"),
      Note: same("Sure").as("done").over("Phone").above("More"),
    }),
    Sure: column({
      Yes: button("Yes").onlyIn("asking"),
      Answer: column.onlyIn("done")({ Words: text("Yes.") }),
    }),
  });
  const page = pageOf(tree, "Phone");
  expect(["Ask", "Said"].map((name) => cell(page, name).isDialog)).toEqual([true, false]);
  expect(cell(page, "Row").rows?.cells[0]?.holdsUsed).toBe(false);
  expect(names(cell(page, "Row").rows as Cells)).toEqual(["Row", "Answer", "Words"]);
  // A button opens what one can press something in, and a few words beside it are no menu.
  expect(cell(page, "More").menus?.map(({ at }) => page.cells[at ?? -1]?.box.name)).toEqual([
    "Menu",
  ]);
});
it("leaves out what needs a box that one never sees, because a page always shows the part in another state", () => {
  const tree = drawing({
    Home: screen({ Side: same("Side") }),
    Gate: screen({ Side: same("Side").as("shut") }),
    Both: screen({ Two: same("Side").as("shut"), One: same("Side") }),
    Side: column({
      Me: button("Me").onlyIn("open"),
      "Sign in": button("Sign in").onlyIn("shut"),
      Card: same("Card"),
      Menu: column.over("Side").below("Me")({ Out: button("Sign out") }),
      More: column.over("Side").rightOf("Menu.Out")({ Why: text("Why?") }),
      Hint: text("New").over("Side").above("Card.Face"),
      Help: column.over("Side").below("Sign in")({ Ask: button("Ask") }),
      "Mail label": text("Mail").for("Mail"),
      Mail: field.onlyIn("open"),
    }),
    Card: row({ Face: picture.onlyIn("open"), Nobody: text("Nobody").onlyIn("shut") }),
  });
  const onTop = (page: string): readonly unknown[] => {
    const { cells } = pageOf(tree, page);
    const all = cells.filter((one) => one.box.over !== undefined && one.up >= 0);
    return all.map((one) => [cells[one.within]?.box.name, one.box.name]);
  };
  // A menu at a button that isn't there, one at that menu, and a hint at a part in there.
  const all = ["Menu", "More", "Hint", "Help"];
  expect(onTop("Home")).toEqual(all.map((name) => ["Side", name]));
  expect(onTop("Gate")).toEqual([["Side", "Help"]]);
  // With the same part twice on a page, none of them goes over to the other one, and neither does a label.
  expect(onTop("Both")).toEqual([["Two", "Help"], ...all.map((name) => ["One", name])]);
  const { cells } = pageOf(tree, "Both");
  const texts = cells.find((one) => one.box.name === "Mail")?.texts ?? [];
  expect(texts.map((at) => cells[cells[at]?.within ?? -1]?.box.name)).toEqual(["One"]);
});
it("goes by the state around a list in each of its rows, and by its own on a page that is another one", () => {
  const tree = drawing({
    Home: screen({ List: same("List") }),
    Gate: screen({ List: same("List").as("shut") }),
    Night: same("List").as("shut"),
    List: column({
      Row: row.many({
        Main: column({ Ask: button("Ask").onlyIn("open"), Why: text("It's late").onlyIn("shut") }),
      }),
      Note: text("Come again").onlyIn("shut"),
    }),
  });
  const rowsOn = (page: string): Cells => cell(pageOf(tree, page), "Row").rows as Cells;
  expect(names(rowsOn("Home"))).toEqual(["Row", "Main", "Ask", "Why"]);
  expect(names(rowsOn("Gate"))).toEqual(["Row", "Main", "Why"]);
  // So nothing in there keeps somebody from pressing all of it.
  expect(["Home", "Gate"].map((page) => rowsOn(page).cells[0]?.holdsUsed)).toEqual([true, false]);
  expect(cell(pageOf(tree, "Night"), "Note").box.onlyIn).toBeUndefined();
  expect(names(rowsOn("Night"))).toEqual(names(rowsOn("Gate")));
});

const shop = drawing({
  Shop: screen({
    Menu: column.over("World").at("top right")({ Buy: button("Buy") }),
    Main: row({
      World: box.rest,
      Side: column.rest({ Go: button("Go") }),
    }),
    Dragon: model.over("Go"),
    Toast: text.many.over("Shop").at("bottom right"),
  }),
  Phone: screen({ Again: same("Shop.Main").rest }),
});

it("lays something over a part also where that is used again", () => {
  const tree = drawing({
    Desk: screen({
      Main: column.rest({
        Save: button("Save"),
        Toast: row.over("Desk.Main").at("bottom")({ Close: button("Close") }),
      }),
    }),
    Phone: screen({ Bar: row.high(56), Main: same("Desk.Main").rest }),
  });
  for (const address of ["Desk", "Phone"]) {
    const page = pageOf(tree, address);
    const toast = cell(page, "Toast");
    expect(page.cells[toast.up]?.box.name, address).toBe("Main");
    // Over a whole screen, it would be a dialog.
    expect(toast.isDialog, address).toBe(false);
  }
});

it("puts what lies over a box behind it, wherever it's written", () => {
  const page = pageOf(shop, "Shop");
  expect(names(page)).toEqual("Shop Main World Menu Buy Side Go Dragon Toast".split(" "));
  const menu = cell(page, "Menu");
  expect(menu.up).toBe(cell(page, "World").at);
  expect(menu.within).toBe(0);
  // A button has no place for something on top. The screen carries it until menus come.
  expect(cell(page, "Dragon").up).toBe(0);
  // Where many lie on top, the list has the place, and each of them only its look.
  const toast = cell(page, "Toast");
  expect([toast.sits, isLifted(toast), isBlock(toast)]).toEqual([["end", "end"], true, false]);
  const [first] = toast.rows?.cells ?? [];
  expect(first && [first.sits, isLifted(first), first.look.fill]).toEqual([
    ["fill", "fill"],
    false,
    bones.over?.fill,
  ]);
});

it("says who shares the rest", () => {
  const page = pageOf(shop, "Shop");
  expect([cell(page, "World").isShared, cell(page, "Side").isShared]).toEqual([true, true]);
  expect(cell(pageOf(shop, "Phone"), "Again").isShared).toBe(false);
});

it("gives a part used again its own facts on top of the part's", () => {
  const page = pageOf(shop, "Phone");
  expect(names(page)).toEqual("Phone Again World Side Go".split(" "));
  expect(cell(page, "Again")).toMatchObject({ along: 0, box: { rest: true, row: true } });
  expect(cell(page, "World").needed).toBeUndefined();
});

it("shows a name where it helps", () => {
  const home = drawing({
    Home: screen({
      Bar: row.high(72)({ Inside: column({ Line: text("Hi") }), Space: box, Icon: picture }),
      Photo: picture.wide(200),
      Dot: box.wide(12),
      Drawer: column.over("Home").at("left")({ Go: link("Go") }),
      Card: column.many({ Line: text }),
    }),
    Empty: screen,
    Gate: service,
  });
  const named = (list: Cells): Record<string, unknown> =>
    Object.fromEntries(list.cells.map((one) => [one.box.name, one.named]));
  expect(named(pageOf(home, "Home"))).toEqual({
    // A whole page has its name in the lab, and a low row no room for more of them.
    ...{ Home: undefined, Bar: "edge", Inside: undefined, Line: undefined },
    ...{ Space: "middle", Icon: undefined, Photo: "middle", Dot: undefined, Card: undefined },
    // Its edge lies at the edge of the page, so the name would be cut off there.
    ...{ Drawer: "top", Go: undefined },
  });
  expect(named(pageOf(home, "Empty"))).toEqual({ Empty: "middle" });
  // For a part of a back end, its name is what it says.
  expect(named(pageOf(home, "Gate"))).toEqual({ Gate: undefined });
  const silent = prepare(home, "Home", withoutNames(bones));
  expect(silent.cells.some((one) => one.named)).toBe(false);
});

it("shows the name of a picture that is large without a width, and not that of an icon", () => {
  const game = drawing({
    Game: screen({
      Dragon: picture.rest,
      Band: picture.high(200),
      ...{ Icon: picture, Low: picture.high(20), Aside: picture.high(200).at("left") },
      Bar: row.high(120)({ Hoard: picture.rest, Coin: picture.high(80), Gold: picture.wide(64) }),
      Night: picture.over("Game"),
      Moon: picture.over("Game").at("top"),
    }),
  });
  const { cells } = pageOf(game, "Game");
  const pictures = cells.filter((one) => one.box.kind === "picture");
  const isNamed = (is: boolean): readonly string[] =>
    pictures.filter(({ named }) => (named !== undefined) === is).map((one) => one.box.name);
  expect(isNamed(true)).toEqual(["Dragon", "Band", "Hoard", "Gold", "Night"]);
  expect(isNamed(false)).toEqual(["Icon", "Low", "Aside", "Coin", "Moon"]);
});

it("shows nothing of a box that only puts others in order", () => {
  const home = drawing({
    Home: screen({
      Row: row({ Card: column({ Line: text("Hi") }), "Column 2": column({ Photo: picture }) }),
      Rows: row({ Dot: box }),
      "Row 2": row.many({ Name: text }),
    }),
  });
  const page = pageOf(home, "Home");
  const seen = (name: string): readonly unknown[] => {
    const { look, named } = cell(page, name);
    return [look.padY, look.padX, look.line, look.fill, named];
  };
  const nothing = [0, 0, 0, 0, undefined];
  expect([seen("Row"), seen("Column 2")]).toEqual([nothing, nothing]);
  expect(cell(page, "Row").look.gap).toBe(bones.kinds.row?.gap);
  // Nobody sees that there is one more box around it. So it isn't darker than what stands beside.
  expect(cell(page, "Card").look.fill).toBe(cell(page, "Rows").look.fill);
  // This name is somebody's own, and one of many is always meant.
  const [entry] = cell(page, "Row 2").rows?.cells ?? [];
  expect([cell(page, "Rows"), entry].map((one) => one?.look.line)).toEqual([1, 1]);
});

it("finds the screen by any address that fits, and says when there is none", () => {
  expect(pageOf(chats, "Chats").screen).toBe(find(chats, "Chats").path);
  expect(() => pageOf(chats, "Chat")).not.toThrow();
  expect(() => pageOf(chats, "Chots")).toThrow(`no box is called "Chots"`);
});

it("knows in which box that scrolls each box stands", () => {
  const home = drawing({
    Home: screen.scrolls({
      Strip: row.scrolls({ Tag: text("Tag") }),
      List: column.scrolls({ Chat: row.many.scrolls({ Name: text }) }),
      Ask: column.over("Home")({ Go: button("Go") }),
      Pick: column.over("Home")({
        Choices: column.scrolls({ One: text("One") }),
        Ok: button("Ok"),
      }),
    }),
  });
  const page = pageOf(home, "Home");
  const places = (list: Cells): Record<string, number> =>
    Object.fromEntries(list.cells.map((one) => [one.box.name, one.place]));
  expect(page.scrollers.map((at) => page.cells[at]?.box.name)).toEqual([
    "Home",
    "Strip",
    "List",
    "Ask",
    "Choices",
  ]);
  // What lies on top doesn't scroll with the page; without a scroller in it, the whole of it scrolls.
  expect(places(page)).toEqual({
    Home: 0,
    Strip: 1,
    Tag: 2,
    List: 1,
    Chat: 3,
    Ask: 0,
    Go: 4,
    Pick: 0,
    Choices: 0,
    One: 5,
    Ok: 0,
  });
  // A row counts for itself.
  expect(places(cell(page, "Chat").rows as Cells)).toEqual({ Chat: 0, Name: 1 });
});

it("gives a box that code places a number for itself and all that is on it, behind those that scroll", () => {
  const home = drawing({
    Home: screen.scrolls({
      Scene: picture.high(200),
      Clock: column.placed({ Time: text, Days: row.scrolls({ Day: text("Mo") }) }),
      Strip: row.scrolls({ Tag: text("Tag"), Mark: column.placed({ Says: text }) }),
      Name: button.many.placed,
      Pick: column.over("Home")({ Hand: text.placed }),
    }),
  });
  const page = pageOf(home, "Home");
  const places = Object.fromEntries(page.cells.map((one) => [one.box.name, one.place]));
  expect(page.scrollers.map((at) => page.cells[at]?.box.name)).toEqual([
    ...["Home", "Days", "Strip", "Pick"],
  ]);
  expect(page.placed.map(({ at, around }) => [page.cells[at]?.box.name, around])).toEqual([
    ...[["Clock", 1] as const, ["Mark", 3] as const, ["Hand", 4] as const],
  ]);
  expect(places).toEqual({
    ...{ Home: 0, Scene: 1, Clock: 5, Time: 5, Days: 5, Day: 2, Strip: 1, Tag: 3 },
    // A list whose rows get a place each stands where it is.
    ...{ Mark: 6, Says: 6, Name: 1, Pick: 0, Hand: 7 },
  });
  // Whoever asks what scrolls such a box gets the same answer as for the box beside it.
  const scroller = (name: string): string | undefined =>
    scrollerOf(page, cell(page, name).place)?.box.name;
  expect(["Time", "Day", "Says", "Hand", "Pick"].map(scroller)).toEqual([
    ...["Home", "Days", "Strip", "Pick", undefined],
  ]);
  // The rows of such a list aren't counted by their height, and none of them is left out.
  expect(cell(page, "Name").pitch).toBeUndefined();
  // On a board there is no code that could give a place to anything.
  expect(prepareFor(home, "Home", bones, null).placed).toEqual([]);
});

it("lets a panel stand turned on a page, and lays it flat where it's the page itself or lies on top of one", () => {
  const home = drawing({
    Home: screen({ Side: column({ Item: row.many({ Name: text }) }) }),
    "Home phone": screen({ Side: same("Home.Side").over("Home phone").at("left") }),
  });
  const turned = { right: 7 } as const;
  const skin = dress(home, {
    ...{ ...asLook(bones), name: "x" },
    boxes: { "Home.Side": { turned }, Item: { turned: { up: 3 } } },
  });
  const lookOn = (address: string, name: string): unknown =>
    cell(prepare(home, address, skin), name).look.turned;
  expect(lookOn("Home", "Side")).toEqual(turned);
  expect(lookOn("Home phone", "Side")).toBeUndefined();
  expect(lookOn("Home.Side", "Side")).toBeUndefined();
  // A row can stand turned as well, and it's the first box of its own list.
  const { rows } = cell(prepare(home, "Home", skin), "Item");
  expect(rows?.cells[0]?.look.turned).toEqual({ up: 3 });
});

it("knows which boxes stand in one that opens at its end", () => {
  const home = drawing({
    Home: screen({
      Log: column.scrollsFromTheEnd({ Line: text.many, Tags: row.scrolls({ Tag: text.many }) }),
      List: column.scrolls({ Chat: text.many }),
    }),
  });
  const page = pageOf(home, "Home");
  const last = page.cells.filter((one) => isInHanging(page, one)).map((one) => one.box.name);
  // The tags open at their beginning, wherever they stand themselves.
  expect(last).toEqual(["Line", "Tags"]);
});

it("makes a page of a drawing that no code gives anything", () => {
  const page = prepare(chats, "Chats", bones, null);
  expect(page.cells.some(({ needed, rows }) => needed ?? rows)).toBe(false);
  expect(page.scopes).toEqual([{ up: -1, key: "", cell: 0 }]);
  // One of many is a box like any other there, with everything in it.
  expect(cell(page, "Chat").holds).toBe(true);
  expect(names(page)).toEqual(expect.arrayContaining(["Chat", "Name", "Online"]));
  // It looks as it does in the app.
  const inApp = cell(pageOf(chats, "Chats"), "Chat").rows?.cells[0];
  expect(cell(page, "Chat").look).toEqual(inApp?.look);
});

it("looks the same in a low row, however large its words are", () => {
  const tree = drawing({
    Home: screen({
      Low: row.high(99)({ Side: column({ Name: text }) }),
      High: row.high(100)({ Other: column({ Name: text }) }),
    }),
  });
  const padOf = (name: string, by: number): number =>
    cell(prepare(tree, "Home", larger(bones, by)), name).look.padY;
  const [low, high] = [padOf("Side", 1), padOf("Other", 1)];
  expect(low).toBeLessThan(high);
  for (const by of [0.75, 1.0625, 1.5, 3]) {
    expect([padOf("Side", by), padOf("Other", by)], String(by)).toEqual([low, high]);
  }
});

it("puts the lines of a text or a title in the middle when the box sits in the middle across", () => {
  const tree = drawing({
    Empty: screen({
      Heading: title("This chat is gone").at("top middle"),
      Gone: text("This chat was deleted, or you are not a member of it").at("top middle"),
      Centered: text("Nothing here yet").at("middle"),
      Low: text("Try another link").at("bottom middle"),
      Right: text("Sent a moment ago").at("top right"),
      Left: text("Pinned at the side").at("left"),
      Plain: text("Regular paragraph"),
      Group: column.at("top middle")({ Inside: text("Inside a centered box") }),
    }),
  });
  const page = pageOf(tree, "Empty");
  const middleOf = (name: string): boolean => cell(page, name).look.middle;
  expect(["Heading", "Gone", "Centered", "Low"].map(middleOf)).toEqual([true, true, true, true]);
  expect(["Right", "Left", "Plain", "Group", "Inside"].map(middleOf)).toEqual([
    false,
    false,
    false,
    false,
    false,
  ]);
});

/** Parts that each show the next one eight times. All of that together would be 37,449 boxes. */
const DEEP = [
  "Home: screen",
  ...[1, 2, 3, 4, 5].flatMap((level) => [
    ...(level === 1 ? [] : [`Part ${level}`]),
    ...Array.from({ length: 8 }, (_, k) => `  Show ${k}: same as ${`Part ${level + 1}`}`),
  ]),
  'Part 6: button "Go"',
].join("\n");

it("shows as much of a page as a computer has room for, however often its parts repeat others", () => {
  const { tree, wrong } = readText(DEEP);
  expect(wrong).toEqual([]);
  const page = pageOf(tree, "Home");
  expect(page.cells).toHaveLength(20_000);
  expect(page.cells.at(-1)?.box.kind).toBe("button");
});

it("looks into each part once when it asks whether somebody can use something", () => {
  const { tree } = readText(
    `${DEEP}\nAsk: screen\n  Sure: over Ask, middle\n    All: same as Home`,
  );
  // A button counts how often somebody asks what it is.
  let asked = 0;
  const boxes = tree.boxes.map((one) => {
    if (one.name !== "Part 6") {
      return one;
    }
    const { kind: _kind, ...others } = one;
    return Object.defineProperty(others, "kind", {
      enumerable: true,
      get: () => (asked++, "text"),
    });
  }) as Tree["boxes"];
  const page = pageOf({ ...tree, boxes }, "Ask");
  expect(page.cells).toHaveLength(20_000);
  expect(cell(page, "Sure").isDialog).toBe(false);
  // Each box on the page asks a few times for itself. Without that rule, 32,768 come on top.
  expect(asked).toBeLessThan(20_000 * 8);
});

const nestedChain = (depth: number, leaf: string, extra = ""): string =>
  [
    "Home: screen",
    "  In: same as Part0",
    ...Array.from(
      { length: depth },
      (_, k) => `Part${k}\n  ${k < depth - 1 ? `In: same as Part${k + 1}` : leaf}${extra}`,
    ),
  ].join("\n");

it("prepares 1,000 chained nested parts quickly with exact cell indices and scopes", () => {
  const { tree, wrong } = readText(nestedChain(1000, 'Go: button "Go"'));
  expect(wrong).toEqual([]);
  const start = performance.now();
  const page = pageOf(tree, "Home");
  expect(performance.now() - start).toBeLessThan(500);
  expect(page.cells).toHaveLength(1002);
  expect(page.scopes).toHaveLength(1001);
  expect(page.cells[0]?.box.name).toBe("Home");
  expect(page.cells.at(-1)?.box.name).toBe("Go");
  expect(page.cells.at(-1)?.box.kind).toBe("button");
  for (let k = 0; k < page.cells.length; k += 1) {
    const one = page.cells[k];
    expect(one?.at).toBe(k);
    expect(one?.end).toBe(page.cells.length);
    expect(one?.up).toBe(k - 1);
    expect(one?.within).toBe(k - 1);
    expect(one?.holdsUsed).toBe(k < page.cells.length - 1);
  }
  expect(page.scopes[0]).toEqual({ up: -1, key: "", cell: 0 });
  expect(page.scopes[1000]).toEqual({ up: 999, key: "In", cell: 1000 });
});

it("prepares 3,000 chained nested parts without stack overflow across skins and board mode", () => {
  const { tree, wrong } = readText(nestedChain(3000, 'Go: button "Go"'));
  expect(wrong).toEqual([]);
  const plain = pageOf(tree, "Home");
  expect(plain.cells).toHaveLength(3002);
  expect(plain.cells[0]?.holdsUsed).toBe(true);
  expect(plain.cells.at(-1)?.box.kind).toBe("button");

  const big = prepare(tree, "Home", larger(bones, 2));
  expect(big.cells).toHaveLength(3002);
  expect(big.cells[0]?.scrolls).toBe(true);
  expect(big.cells[1]?.grows).toBe(true);

  const board = prepare(tree, "Home", bones, null);
  expect(board.cells).toHaveLength(3002);
  expect(board.scopes).toEqual([{ up: -1, key: "", cell: 0 }]);
  expect(board.cells.every(({ needed }) => needed === undefined)).toBe(true);
});

it("prepares 3,000 chained same aliases without stack overflow", () => {
  const lines = [
    "Home: screen",
    "  Go: same as Part0",
    ...Array.from({ length: 2999 }, (_, k) => `Part${k}: same as Part${k + 1}`),
    'Part2999: button "Go"',
  ].join("\n");
  const { tree, wrong } = readText(lines);
  expect(wrong).toEqual([]);
  const page = pageOf(tree, "Home");
  expect(page.cells).toHaveLength(2);
  expect(page.cells[1]?.box.kind).toBe("button");
  expect(page.cells[1]?.box.words).toBe("Go");
});

it("prepares 3,000 chained parts with as states, hidden branches, and standing hints", () => {
  const parts = Array.from({ length: 3000 }, (_, k) => {
    const next = k < 2999 ? `Part${k + 1}` : "Card";
    return `Part${k}\n  In: same as ${next}\n  Hint: text "Hi", over Part${k}, below Card.Face`;
  });
  const card = 'Card\n  Face: picture, only in open\n  Late: text "Done", only in shut';
  const hiddenText = ["Home: screen\n  One: same as Part0, as shut", ...parts, card].join("\n");
  const hiddenRead = readText(hiddenText);
  expect(hiddenRead.wrong).toEqual([]);
  const hidden = pageOf(hiddenRead.tree, "Home");
  expect(hidden.cells).toHaveLength(3003);
  expect(hidden.standing).toEqual([]);
  expect(hidden.cells.at(-1)?.box.name).toBe("Late");

  const shownText = ["Home: screen\n  One: same as Part0, as open", ...parts, card].join("\n");
  const shownRead = readText(shownText);
  expect(shownRead.wrong).toEqual([]);
  const shown = pageOf(shownRead.tree, "Home");
  expect(shown.standing).toHaveLength(3000);
  expect(shown.cells).toHaveLength(6003);
});

it("prepares 3,000 chained parts inside a row list and inside a table without stack overflow", () => {
  bringChoices();
  bringTables();
  const listText = [
    "Home: screen",
    "  Item: row, many",
    "    In: same as Part0",
    ...Array.from(
      { length: 3000 },
      (_, k) =>
        `Part${k}\n  ${k < 2999 ? `In: same as Part${k + 1}` : 'Pick: choice "One", takes search'}`,
    ),
  ].join("\n");
  const listRead = readText(listText);
  expect(listRead.wrong).toEqual([]);
  const listPage = pageOf(listRead.tree, "Home");
  const item = cell(listPage, "Item");
  expect(item.rows?.cells).toHaveLength(3002);
  expect(item.rows?.cells.at(-1)?.pageOptionsAt).toBeDefined();
  expect(listPage.standing).toHaveLength(1);

  const tableText = [
    "Home: screen",
    "  Grid: table",
    "    In: same as Part0",
    ...Array.from({ length: 3000 }, (_, k) =>
      k < 2999
        ? `Part${k}\n  In: same as Part${k + 1}`
        : 'Part2999\n  Head: row\n    Col: text "Name"\n  Body: row, many\n    Col: text',
    ),
  ].join("\n");
  const tableRead = readText(tableText);
  expect(tableRead.wrong).toEqual([]);
  const tablePage = prepare(tableRead.tree, "Home", larger(bones, 2));
  const grid = cell(tablePage, "Grid");
  expect(grid.table?.rows).toHaveLength(2);
  expect(grid.table?.rows[0]?.isHead).toBe(true);
  expect(grid.table?.rows[1]?.isHead).toBe(false);
  expect(tablePage.cells[2]?.isBetween).toBe(true);
});
