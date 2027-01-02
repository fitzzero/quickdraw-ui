import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { entries, type Place, PLACES, type Tree } from "#bones/tree";
import {
  type Address,
  box,
  button,
  choice,
  column,
  drawing,
  field,
  link,
  type Drawn,
  model,
  picture,
  row,
  same,
  screen,
  service,
  slider,
  table,
  text,
  tick,
  title,
  toggle,
} from "#draw/index";

it("turns every word into its fact", () => {
  const { boxes, arrows } = drawing({
    Home: screen("My home").row.wide(1280).high(800)({
      Menu: column.wide(280).scrolls({
        Save: button("Save").to("Ask", "opens").to("Map"),
        Online: picture.onlyIn("online"),
      }),
      List: row.rest.states({
        filled: { Row: box.many.high(72).thick(12) },
        empty: { Hint: text("No chats yet.").at("middle") },
      }),
      Ask: column.over("Home").at("top left")({ Name: field, Dark: toggle }),
      Again: same("Menu").rest,
      Dragon: model.over("Save").inFrontOf("Row").rightOf("Hint", 8).leftOf("Again"),
      Bell: title.above("Ask").below("Menu", 4),
      Who: text("Ada").example.rest,
      Log: column.scrollsFromTheEnd({ Line: text.many }),
      Runs: table.rest.scrolls({
        Heads: row({ Name: title("Name") }),
        Run: row.many({ Name: text }),
      }),
    }),
    Map: screen.behind("Home", 400).turned(30, "left"),
    Back: screen.turned(45, "right"),
    Server: service.column({ Users: service.row }),
  });
  expect(boxes).toEqual([
    {
      ...{ name: "Home", kind: "screen", words: "My home", row: true, wide: 1280, high: 800 },
      inside: [
        {
          ...{ name: "Menu", wide: 280, scrolls: true },
          inside: [
            { name: "Save", kind: "button", words: "Save" },
            { name: "Online", kind: "picture", onlyIn: "online" },
          ],
        },
        {
          ...{ name: "List", row: true, rest: true },
          inside: [
            { name: "Row", many: true, high: 72, thick: 12, onlyIn: "filled" },
            { name: "Hint", kind: "text", words: "No chats yet.", at: "middle", onlyIn: "empty" },
          ],
        },
        {
          ...{ name: "Ask", over: "Home", at: "top left" },
          inside: [
            { name: "Name", kind: "field" },
            { name: "Dark", kind: "toggle" },
          ],
        },
        { name: "Again", same: "Home.Menu", rest: true },
        {
          ...{ name: "Dragon", kind: "model", over: "Home.Menu.Save" },
          near: [
            { side: "in front of", to: "Home.List.Row" },
            { side: "right of", to: "Home.List.Hint", by: 8 },
            { side: "left of", to: "Home.Again" },
          ],
        },
        {
          ...{ name: "Bell", kind: "title" },
          near: [
            { side: "above", to: "Home.Ask" },
            { side: "below", to: "Home.Menu", by: 4 },
          ],
        },
        { name: "Who", kind: "text", words: "Ada", example: true, rest: true },
        {
          ...{ name: "Log", scrolls: "from the end" },
          inside: [{ name: "Line", kind: "text", many: true }],
        },
        {
          ...{ name: "Runs", table: true, rest: true, scrolls: true },
          inside: [
            { name: "Heads", row: true, inside: [{ name: "Name", kind: "title", words: "Name" }] },
            { name: "Run", row: true, many: true, inside: [{ name: "Name", kind: "text" }] },
          ],
        },
      ],
    },
    { name: "Map", kind: "screen", near: [{ side: "behind", to: "Home", by: 400 }], turned: 30 },
    { name: "Back", kind: "screen", turned: -45 },
    { name: "Server", kind: "service", inside: [{ name: "Users", kind: "service", row: true }] },
  ]);
  expect(arrows).toEqual([
    { from: "Home.Menu.Save", to: "Home.Ask", does: "opens" },
    { from: "Home.Menu.Save", to: "Map", does: "" },
  ]);
});

it("knows every place, also the middle of a side", () => {
  const at = (place: Place): Place | undefined =>
    drawing({ Home: screen({ Save: button("Save").at(place) }) }).boxes[0]?.inside?.[0]?.at;
  expect(PLACES.map(at)).toEqual([
    ...["middle", "left", "right", "top", "bottom"],
    ...["top left", "top middle", "top right", "left middle", "right middle"],
    ...["bottom left", "bottom middle", "bottom right"],
  ]);
});

it("never changes a chain that it has handed out", () => {
  const list = column.rest;
  const tree: Tree = drawing({
    One: list.high(10)({ Hint: text }),
    Two: list.states({ empty: { Hint: text } }),
    Three: list,
  });
  expect(tree.boxes.at(2)).toEqual({ name: "Three", rest: true });
});

it("counts both states when onlyIn is said twice or inside states", () => {
  const { boxes } = drawing({
    Home: screen({
      Direct: text("Wait").onlyIn("loading").onlyIn("slow"),
      List: column.states({
        loading: { Slow: text("Still here").onlyIn("slow"), Fast: box },
        filled: { Row: box.many },
      }),
    }),
  });
  expect(boxes[0]?.inside).toEqual([
    { name: "Direct", kind: "text", words: "Wait", onlyIn: ["loading", "slow"] },
    {
      name: "List",
      inside: [
        { name: "Slow", kind: "text", words: "Still here", onlyIn: ["loading", "slow"] },
        { name: "Fast", onlyIn: "loading" },
        { name: "Row", many: true, onlyIn: "filled" },
      ],
    },
  ]);
});

it("shows a part always in one state, or in several", () => {
  const { boxes } = drawing({
    Home: screen({
      One: same("Side").wide(200).as("signed out"),
      Two: same("Side").as("signed out").as("empty").as("empty"),
    }),
    Side: column({
      List: column.states({ filled: { Bed: text }, empty: { Hint: text } }),
      Go: button.onlyIn("signed out"),
    }),
  });
  expect(boxes[0]?.inside).toEqual([
    { name: "One", same: "Side", as: "signed out", wide: 200 },
    { name: "Two", same: "Side", as: ["signed out", "empty"] },
  ]);
  // Somebody on a board can take away the last box of a state. That stops no app, and the compiler says where it is.
  const { boxes: later } = drawing({
    // @ts-expect-error: nothing in that part is only in signed of
    Home: screen({ One: same("Side").as("signed of") }),
    Side: row,
  });
  expect(later[0]?.inside).toEqual([{ name: "One", same: "Side", as: "signed of" }]);
});

/** What the running code says about one box in a drawing. */
function saidOf(one: Drawn): string {
  try {
    drawing({ Home: screen({ Menu: column, Save: one as typeof box }) });
  } catch (error) {
    return error instanceof Error ? error.message : "";
  }
  return "nothing";
}
// The compiler refuses nearly all of these. But a dev server strips the types without checking them.
it("says which box it is when words don't go together", () => {
  const refuse = (one: Drawn, ...why: readonly string[]): void =>
    expect(saidOf(one)).toBe(
      ["Mistakes in this drawing:", ...why.map((what) => `  Home.Save: ${what}`)].join("\n"),
    );
  refuse(column.wide(300).wide(40), '"wide" is said twice');
  refuse(box.turned(-30, "left"), "turned wants a whole number above 0, not -30");
  refuse(
    // @ts-expect-error: a plain box holds nothing
    box({ Hint: text }),
    "a box that holds others is a row({ ... }) or a column({ ... })",
  );
  refuse(
    // @ts-expect-error: and says nothing
    box("Hello"),
    '"Save" says something, so it needs a kind, such as text or button',
  );
  refuse(
    // @ts-expect-error: words stand right after the kind
    button.wide(120)("Save"),
    "words come once, right after the kind: button(words).wide(120)",
  );
  refuse(
    // @ts-expect-error: a button doesn't say which way its boxes go
    button({ Icon: picture }),
    "a box that holds others says .row or .column before its boxes",
  );
  const holdsNothing = '"Save" is a choice, so nothing can stand in it';
  refuse(
    // @ts-expect-error: what there is to choose from, only code knows
    choice({ Small: text }),
    holdsNothing,
  );
  refuse(
    // @ts-expect-error: what a box shows of itself is up to its own boxes
    row.as("signed out"),
    "only a part used again can say how one sees it, like same as Sidebar, as signed out",
  );
  refuse(
    same("Menu").as("usual"),
    "`as usual` takes a state away again, so none can be called that here",
  );
  // @ts-expect-error: so nothing in there goes from left to right
  refuse(choice.row({ Small: text }), holdsNothing);
  // @ts-expect-error: and nobody calls it after its words
  refuse(choice("Choose a size")({ Small: text }), holdsNothing);
  refuse(
    // @ts-expect-error: nor is it ever on, and it has one line
    choice("Choose a size").on.lines(2),
    "only a title, a text, a button, a link or a field can say how many lines it has",
    "only a button, a link or a switch can be on",
  );
  refuse(
    // @ts-expect-error: words stand right after the kind here as well
    choice.wide(120)("Choose a size"),
    "words come once, right after the kind: button(words).wide(120)",
  );
  refuse(
    // @ts-expect-error: a part used again is what it is
    same("Menu")({ Hint: text }),
    `"Save" is a part used again, so it can't hold anything of its own`,
  );
  refuse(
    // @ts-expect-error: a row is a row
    row.column,
    "a box is a row or a column, not both",
  );
  refuse(
    // @ts-expect-error: the rows of a table stand below each other
    table.row,
    "a box is a row or a column, not both",
  );
  refuse(
    // @ts-expect-error: a table says nothing itself, only what is in it does
    table("Runs"),
    '"Save" says something, so it needs a kind, such as text or button',
  );
  refuse(
    // @ts-expect-error: without words there is no example
    text.example,
    'an example needs words, like text "Ada", example',
  );
  refuse(
    // @ts-expect-error: one example is enough
    text("Ada").example.example,
    '"example" is said twice',
  );
  refuse(
    // @ts-expect-error: a plain box can't be used, and has no lines
    box.disabled.on.lines(3),
    "only a title, a text, a button, a link or a field can say how many lines it has",
    "only a button, a link or a switch can be on",
    "only a button, a link, a field, a choice, a slider or a switch can be disabled",
  );
  refuse(
    // @ts-expect-error: two boxes have one name
    column.states({ empty: { Hint: text }, failed: { Hint: text } }),
    '"Hint" is in another state too, give one of them another name',
  );
  refuse(
    // @ts-expect-error: a slider shows no words
    slider("Loudness"),
    'a slider shows no words and holds nothing. A text says what it\'s for, like text "Loudness", for Loud',
  );
  refuse(
    // @ts-expect-error: and nothing stands in it
    slider({ Hint: text("Loud") }),
    '"Save" is a slider, so nothing can stand in it',
  );
  // Several at once, and nothing about the boxes in it, which are there all the same.
  const both = row.high(10).high(20).wide(5).wide(6)({ Hint: text("Hi") });
  refuse(both, '"high" is said twice', '"wide" is said twice');
  expect(saidOf(button("Save").wide(120).to("Menu"))).toBe("nothing");
  // @ts-expect-error: nobody asks code for the title of a page
  expect(() => drawing({ Home: screen("Home").example })).toThrow(
    "  Home: only a title, a text, a button, a link, a field, a choice or a switch can be an example",
  );
});

it("lists everything that only shows when the file loads", () => {
  const draw = (): Tree =>
    drawing({
      Home: screen({
        Save: button,
        SAVE: button,
        Ask: column.over("Ask")({ "Hint ": text }),
        Head: row.high(0),
        Side: box.rightOf("Save").rightOf("Head", 8),
      }),
    });
  expect(draw).toThrow(
    [
      "Mistakes in this drawing:",
      `  Home.SAVE: "Save" is already there, give one of them another name`,
      `  Home.Ask.Hint : a name can't start or end with a space, or go on in a new line: "Hint "`,
      `  Home.Head: high wants a whole number above 0, not 0`,
      `  Home.Ask: no other box is called "Ask"`,
      `  Home.Side: "right of" is said twice`,
    ].join("\n"),
  );
});

it("refuses small names where no compiler has read the file", () => {
  const why = "start this name with a capital letter, because small words are those of fill";
  // @ts-expect-error: and so does the compiler
  expect(() => drawing({ home: screen({ Bar: row({ hint: text, value: text }) }) })).toThrow(
    [
      "Mistakes in this drawing:",
      `  home: ${why}`,
      `  home.Bar.hint: ${why}`,
      `  home.Bar.value: ${why}`,
    ].join("\n"),
  );
});

it("says what stands there that is no box, such as a link that knows where it leads", () => {
  // @ts-expect-error: the compiler does as well
  const draw = (): Tree => drawing({ Home: screen({ Nav: link("Home", "/home"), Save: "Save" }) });
  const why =
    "it's no box, as text(words) or link(words) is. And where a link leads, only code says";
  expect(draw).toThrow(
    ["Mistakes in this drawing:", `  Home.Nav: ${why}`, `  Home.Save: ${why}`].join("\n"),
  );
});

it.each(readdirSync("drawings"))("loads drawings/%s", async (file) => {
  const { default: tree } = (await import(resolve("drawings", file))) as { default: Tree };
  expect(entries(tree).length).toBeGreaterThan(5);
});

it("draws open choices with variadic options, several, and ticks, and refuses row with column", () => {
  const { boxes } = drawing({
    Booking: screen({
      Size: choice("Small", "Medium", "Large").row,
      Extras: choice("Bag", "Tag").column.several,
      Packed: tick("Packed").on,
    }),
  });
  expect(boxes[0]?.inside).toEqual([
    { name: "Size", kind: "choice", words: "Small", moreWords: ["Medium", "Large"], row: true },
    {
      name: "Extras",
      kind: "choice",
      words: "Bag",
      moreWords: ["Tag"],
      column: true,
      several: true,
    },
    { name: "Packed", kind: "tick", words: "Packed", on: true },
  ]);
  // @ts-expect-error: a choice is either a row or a column
  const bad = (): Tree => drawing({ Booking: screen({ Size: choice("S", "M").row.column }) });
  expect(bad).toThrow("Booking.Size: a box is a row or a column, not both");
});

it("keeps <Choice>.Option for looks only and never collides with a real Option box", () => {
  const withReal = drawing({
    Booking: screen({
      Size: choice("Small", "Medium").row,
      Go: button("Go").to("Option"),
    }),
    Other: screen({ Option: text("Real option") }),
  });
  expect(withReal.arrows).toEqual([{ from: "Booking.Go", to: "Other.Option", does: "" }]);
  const lookPath: Address<typeof withReal> = "Booking.Size.Option";
  const listLookPath: Address<typeof withReal> = "Booking.Size.Options";
  expect([lookPath, listLookPath]).toEqual(["Booking.Size.Option", "Booking.Size.Options"]);

  const refusePointer = (build: () => Tree): void =>
    expect(build).toThrow('no box is called "Size.Option"');
  refusePointer(() =>
    // @ts-expect-error: Size.Option is not a box that same() can repeat
    drawing({ Home: screen({ Size: choice("S", "M").row, Again: same("Size.Option") }) }),
  );
  refusePointer(() =>
    drawing({
      // @ts-expect-error: Size.Option is not a field that text.for() can target
      Home: screen({ Size: choice("S", "M").row, Label: text("Size").for("Size.Option") }),
    }),
  );
  refusePointer(() =>
    // @ts-expect-error: Size.Option is not a box that near can stand beside
    drawing({ Home: screen({ Size: choice("S", "M").row, Tip: text("Hi").below("Size.Option") }) }),
  );
  refusePointer(() =>
    // @ts-expect-error: Size.Option is not a box that over can cover
    drawing({ Home: screen({ Size: choice("S", "M").row, Cover: column.over("Size.Option") }) }),
  );
  refusePointer(() =>
    // @ts-expect-error: Size.Option is not a box that an arrow can point to
    drawing({ Home: screen({ Size: choice("S", "M").row, Go: button("Go").to("Size.Option") }) }),
  );
  expect(() =>
    // @ts-expect-error: Size.Options is also for looks only
    drawing({ Home: screen({ Size: choice("A").takes("search"), Again: same("Size.Options") }) }),
  ).toThrow('no box is called "Size.Options"');
});

it("draws search choices with one or several values, and refuses other takes or open layouts", () => {
  const { boxes } = drawing({
    Invite: screen({
      Who: choice("A name").takes("search"),
      Guests: choice("Names", "Ada", "Ben").takes("search").several,
      Tags: choice("Tags").several.takes("search"),
    }),
  });
  expect(boxes[0]?.inside).toEqual([
    { name: "Who", kind: "choice", words: "A name", takes: "search" },
    {
      name: "Guests",
      kind: "choice",
      words: "Names",
      moreWords: ["Ada", "Ben"],
      takes: "search",
      several: true,
    },
    { name: "Tags", kind: "choice", words: "Tags", takes: "search", several: true },
  ]);
  expect(() =>
    // @ts-expect-error: a choice only takes search
    drawing({ Invite: screen({ Who: choice("A name").takes("email") }) }),
  ).toThrow('Invite.Who: a choice only takes search, like choice "A name", takes search');
  const badRow = (): Tree =>
    drawing({
      Invite: screen({
        // @ts-expect-error: a search choice opens its list on a press
        Who: choice("A name").takes("search").row,
      }),
    });
  expect(badRow).toThrow(
    "Invite.Who: a choice that takes search opens its list on a press, so it can't be a row or a column",
  );
});

it("draws wrapping rows, wrapping open choices, and wide + rest cards inside row.wraps.scrolls", () => {
  const { boxes } = drawing({
    Home: screen.row.wraps({
      Tags: row.wraps({
        All: button("All").on,
        Chip: button.row.wraps({ Label: text("Sail") }),
        Pick: choice("Wood", "Sail", "Oars").row.wraps.several,
      }),
      Recipes: row.wraps.rest.scrolls({
        Recipe: column
          .wide(300)
          .rest.high(220)
          .many({ Heading: title("Soup") }),
      }),
    }),
  });
  expect(boxes[0]).toMatchObject({
    name: "Home",
    kind: "screen",
    row: true,
    wraps: true,
    inside: [
      {
        name: "Tags",
        row: true,
        wraps: true,
        inside: [
          { name: "All", kind: "button", words: "All", on: true },
          { name: "Chip", kind: "button", row: true, wraps: true },
          {
            name: "Pick",
            kind: "choice",
            words: "Wood",
            moreWords: ["Sail", "Oars"],
            row: true,
            wraps: true,
            several: true,
          },
        ],
      },
      {
        name: "Recipes",
        row: true,
        wraps: true,
        rest: true,
        scrolls: true,
        inside: [{ name: "Recipe", wide: 300, rest: true, high: 220, many: true }],
      },
    ],
  });
  const badPlace = (): Tree =>
    // @ts-expect-error: horizontal place still contradicts rest in a wrapping row
    drawing({ Home: screen({ Row: row.wraps({ A: text("a").at("left").rest }) }) });
  expect(badPlace).toThrow("can't take the rest and sit at the left");
});
