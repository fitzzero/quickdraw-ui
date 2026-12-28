import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { entries, type Place, PLACES, type Tree } from "#bones/tree";
import {
  box,
  button,
  column,
  drawing,
  field,
  model,
  picture,
  row,
  same,
  screen,
  service,
  text,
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

// The compiler refuses nearly all of these. But a dev server strips the types without checking them.
it("says at once when words don't go together", () => {
  expect(() => column.wide(300).wide(40)).toThrow('"wide" is said twice');
  expect(() => box.turned(-30, "left")).toThrow("turned wants a whole number above 0, not -30");
  // @ts-expect-error: a plain box holds nothing
  expect(() => box({ Hint: text })).toThrow(
    "a box that holds others is a row({ ... }) or a column({ ... })",
  );
  // @ts-expect-error: and says nothing
  expect(() => box("Hello")).toThrow("a plain box says nothing, so give it a kind: text(words)");
  // @ts-expect-error: words stand right after the kind
  expect(() => button.wide(120)("Save")).toThrow(
    "words come once, right after the kind: button(words).wide(120)",
  );
  // @ts-expect-error: a button doesn't say which way its boxes go
  expect(() => button({ Icon: picture })).toThrow(
    "a box that holds others says .row or .column before its boxes",
  );
  // @ts-expect-error: a part used again is what it is
  expect(() => same("Menu")({ Hint: text })).toThrow(
    "a part used again can't hold anything of its own",
  );
  // @ts-expect-error: what a box shows of itself is up to its own boxes
  expect(() => row.as("signed out")).toThrow(
    "only a part that is used again can always be in one state, as signed out",
  );
  // @ts-expect-error: a row is a row
  expect(() => row.column).toThrow("a box is a row or a column, not both");
  // @ts-expect-error: without words there is no example
  expect(() => text.example).toThrow(
    'only what a title, a text, a button, a link, a field or a toggle says can be an example: text("Ada").example',
  );
  // @ts-expect-error: nobody asks code for the title of a page
  expect(() => screen("Home").example).toThrow("only what a title, a text, ");
  // @ts-expect-error: one example is enough
  expect(() => text("Ada").example.example).toThrow('"example" is said twice');
  // @ts-expect-error: two boxes have one name
  expect(() => column.states({ empty: { Hint: text }, failed: { Hint: text } })).toThrow(
    '"Hint" is in another state too, give one of them another name',
  );
});

it("lists everything that only shows when the file loads", () => {
  const draw = (): Tree =>
    drawing({
      Home: screen({
        Save: button,
        save: button,
        Ask: column.over("Ask")({ "Hint ": text }),
        Head: row.high(0),
        Side: box.rightOf("Save").rightOf("Head", 8),
      }),
    });
  expect(draw).toThrow(
    [
      "Mistakes in this drawing:",
      `  Home.save: "Save" is already there, give one of them another name`,
      `  Home.Ask.Hint : a name can't start or end with a space, or go on in a new line: "Hint "`,
      `  Home.Head: high wants a whole number above 0, not 0`,
      `  Home.Ask: no other box is called "Ask"`,
      `  Home.Side: "right of" is said twice`,
    ].join("\n"),
  );
});

it.each(readdirSync("drawings"))("loads drawings/%s", async (file) => {
  const { default: tree } = (await import(resolve("drawings", file))) as { default: Tree };
  expect(entries(tree).length).toBeGreaterThan(5);
});
