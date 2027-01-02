import { expect, it } from "vitest";
import { chart } from "#chart/chart";
import { meter } from "#chart/meter";
import {
  bold,
  button,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  link,
  picture,
  row,
  screen,
  slider,
  text,
  tick,
  toggle,
  words as mixed,
} from "#draw/index";
import { write } from "#twin/write";
import { watcher } from "#engine/checks";
import { newPart, rowsOf, take } from "#engine/given";
import { type Id, List } from "#engine/list";
import { type Cells, prepare } from "#engine/page";
import type { OwnSketch, Sketch } from "#engine/sketch";
import { scene } from "#scene/scene";
import { inside } from "#sketch/fixture";
import { sketch } from "#sketch/sketch";
import { bones } from "#skin/bones";

const Chats = drawing({
  Chats: screen({
    Head: row({ User: button, Home: link, Find: field, Dark: toggle }),
    List: column.scrolls({ Chat: row.many({ Name: text }) }),
    Ask: column.over("Chats")({ Yes: button("Yes") }),
  }),
});
interface Chat {
  readonly id: number;
  readonly name: string;
}
const CHATS: readonly Chat[] = "Ada Ben Cleo Dan Ella".split(" ").map((name, id) => ({ id, name }));
const ChatRow = ({ name }: Chat, mark = ""): { Name: string } => ({ Name: name + mark });
const nothing = (): void => undefined;
const page = (more: object = {}): Filled =>
  fill(Chats, "Chats", {
    User: { onPress: nothing, says: "Ada" },
    Home: { to: "/", says: "Home" },
    Find: { value: "", onType: nothing, says: "Find" },
    Dark: { on: true, onToggle: nothing, says: "Dark" },
    Chat: each(CHATS, ChatRow),
    Ask: null,
    ...more,
  });

/** Shows one page after the other as a player does, and gives back what was said about that. */
const watched = (...pages: readonly (Filled | (() => Filled))[]): readonly string[] =>
  watchedIn(prepare(Chats, "Chats", bones), pages);
function watchedIn(cells: Cells, pages: readonly (Filled | (() => Filled))[]): readonly string[] {
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const whole = newPart(cells);
  const cell = whole.list.cells.find(({ rows }) => rows);
  const list = cell?.rows && new List(cell.rows);
  for (const one of pages) {
    const { values } = typeof one === "function" ? one() : one;
    take(whole, values);
    checks.part(whole);
    for (const old of (cell && list?.give(rowsOf(whole, cell))) ?? []) {
      take(old, list?.valuesOf(old));
      checks.part(old);
    }
    if (list) {
      checks.list(list);
    }
  }
  return said;
}

it("says nothing about a page that's right", () => {
  const more = [...CHATS, { id: 9, name: "Zoe" }];
  const Ask = { Yes: nothing, onClose: nothing };
  expect(watched(page(), page({ Ask }), page({ Chat: each(more, ChatRow) }), page())).toEqual([]);
});

it("names a list whose items are made anew each time", () => {
  const copied = (): Filled =>
    page({
      Chat: each(
        CHATS.map((chat) => ({ ...chat })),
        ChatRow,
      ),
    });
  // A server may send everything again. That happens now and then, and isn't a mistake.
  const again = copied();
  expect(watched(page(), again, again, copied())).toEqual([]);
  const said = watched(copied(), copied(), copied(), copied());
  expect(said).toHaveLength(1);
  expect(said[0]).toMatch(
    /^Chats\.List\.Chat: all 5 rows ran again, and none of them changed\. Hand/,
  );
  // The same when what they share is made anew.
  const shared = (): Filled => page({ Chat: each(CHATS, (chat) => ChatRow(chat), {}) });
  expect(watched(shared(), shared(), shared())).toHaveLength(1);
  // Here, every row has something else to say each time.
  const marked = (mark: string): Filled => page({ Chat: each(CHATS, ChatRow, mark) });
  expect(watched(marked("a"), marked("b"), marked("c"))).toEqual([]);
});

it("names a row that shows something else than its item", () => {
  const withMark = (mark: string): Filled =>
    page({ Chat: each(CHATS, (chat) => ChatRow(chat, mark)) });
  const said = watched(withMark("!"), withMark("?"));
  expect(said).toEqual([
    expect.stringMatching(/^Chats\.List\.Chat: row \d would look different by now, but its item/),
  ]);
  // An item that changes in its place is another reason for the same.
  const ella = { id: 4, name: "Ella" };
  const only = page({ Chat: each([ella], ChatRow) });
  const later = (): Filled => {
    ella.name = "Ella, away";
    return only;
  };
  expect(watched(only, later)).toHaveLength(1);
});

it("compares the columns that code gives to a row by what one sees of them", () => {
  const Watch = drawing({ Watch: screen({ Who: row.many({ Name: text, Night: text.many }) }) });
  /** Every row makes its columns anew, each time that it runs. */
  const nights = (count: number, mark: () => string): Filled =>
    fill(Watch, "Watch", {
      Who: each(
        CHATS,
        ({ name }, many) => ({
          Name: name,
          Night: each(
            Array.from({ length: many }, (_, id) => ({ id })),
            ({ id }) => `${name} ${id}${mark()}`,
          ),
        }),
        count,
      ),
    });
  const seen = (mark: () => string, ...counts: readonly number[]): readonly string[] =>
    watchedIn(
      prepare(Watch, "Watch", bones),
      counts.map((count) => nights(count, mark)),
    );
  expect(seen(() => "", 3, 4, 5, 4)).toEqual([]);
  // One of them can still show something that neither an item nor the third value says.
  let turn = 0;
  expect(seen(() => String((turn += 1)), 3)).toEqual([
    expect.stringMatching(/^Watch\.Who: row \d would look different by now/),
  ]);
});

it("compares words of which some stand out by what one sees of them", () => {
  const marks = (mark: string, item = {}): Filled =>
    page({
      Chat: each(
        CHATS.map((chat) => ({ ...chat, ...item })),
        ({ name }) => ({ Name: mixed(`${name} `, bold(mark)) as unknown as string }),
      ),
    });
  expect(watched(marks("a"), marks("b"), marks("c"), marks("d"))).toEqual([]);
  expect(watched(marks("a"), marks("a"), marks("a"))).toEqual([
    expect.stringContaining("all 5 rows ran again, and none of them changed"),
  ]);
});

const Tiles = drawing({
  Tiles: screen({ Tile: row.many({ Line: picture, City: picture, Part: picture, Own: picture }) }),
});
it("compares what code draws by itself by what it's made of, and not by who draws it right now", () => {
  const [line, city] = [inside(chart), inside(scene)];
  /** The player opens what it shows, and never what only `watch` asks for. */
  const seen = new Set<Id>();
  const rowOf = ({ id }: Chat, most = 8): Readonly<Record<string, Sketch>> => {
    const all = {
      Line: line({ says: "", most, from: 0, step: 60, lanes: [{ id, name: "Crane", of: [1, 2] }] }),
      City: city({ says: "", most, things: [{ id, name: "Crane", floor: 1, high: 2 }] }),
      ...{ Part: meter({ most, parts: [{ id, value: 1 }] }), Own: sketch("", nothing) },
    };
    if (!seen.has(id)) {
      seen.add(id);
      Object.values(all).forEach((one) => (one as OwnSketch).open());
    }
    return all;
  };
  const cells = prepare(Tiles, "Tiles", bones);
  const said = (...most: readonly number[]): readonly string[] => {
    seen.clear();
    const pages = most.map((one) =>
      fill(Tiles, "Tiles", { Tile: each(CHATS, (chat) => rowOf(chat, one)) }),
    );
    return watchedIn(cells, pages);
  };
  expect(said(8, 8)).toEqual([]);
  expect(said(8, 9)).toEqual([expect.stringContaining("would look different by now")]);
});

it("names whatever can be used and has no words", () => {
  const said = watched(
    page({
      User: { onPress: nothing, says: "" },
      Home: { to: "/", says: "  " },
      Find: { value: "", onType: nothing, says: "" },
      Dark: { on: true, onToggle: nothing, says: "" },
    }),
    // It's said once, and not with every picture.
    page({ User: { onPress: nothing, says: "" } }),
  );
  expect(said).toEqual([
    "Chats.Head.User: a button needs words, because not everybody can see it",
    "Chats.Head.Home: a link needs words, because not everybody can see it",
    "Chats.Head.Find: a field needs words, because not everybody can see it",
    "Chats.Head.Dark: a toggle needs words, because not everybody can see it",
  ]);
});

it("names a button of which nobody hears what it's for", () => {
  const Signs = drawing({
    Signs: screen({
      "Button 2": button("☰"),
      "Open menu": button("☰"),
      Icon: button.row({ Cross: picture }),
      Link: link("Home"),
      Row: row.many({ Name: text, Toggle: toggle("★") }),
    }),
  });
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const all = prepare(Signs, "Signs", bones);
  const show = (more: object = {}): void => {
    const whole = newPart(all);
    const icon = { onPress: nothing, says: "✕" };
    const values = { "Button 2": nothing, "Open menu": nothing, Icon: icon, Link: "/", ...more };
    take(whole, { ...values, Row: each([], nothing as never) });
    checks.part(whole);
  };
  show();
  const why = (name: string): string =>
    `whoever can't see it only hears "${name}". Call the box by what it does, such as "Open menu"`;
  expect(said).toEqual([`Signs.Button 2: ${why("Button 2")}`, `Signs.Icon: ${why("Icon")}`]);
  // Code can say it as well, and somebody who only speaks has to find the words that they see.
  show({
    "Button 2": { onPress: nothing, called: "Open the menu" },
    Link: { to: "/", called: "Back to the start" },
  });
  expect(said.slice(2)).toEqual([
    `Signs.Link: one sees "Home", but it's called "Back to the start". Whoever speaks to their computer says what they see, so that has to be in there`,
  ]);
  show({ Link: { to: "/", called: "Home, back to  the start" } });
  expect(said).toHaveLength(3);
  // In each row of a list, it's the same one.
  const { rows } = all.cells.find(({ box }) => box.name === "Row") ?? {};
  const row1 = newPart(rows ?? all);
  take(row1, { Name: "Ada", Toggle: { on: true, onToggle: nothing } });
  checks.part(row1);
  expect(said.slice(3)).toEqual([`Signs.Row.Toggle: ${why("Toggle")}`]);

  // A closed choice that kept several example options falls back to its box name, and warns when that name says nothing.
  const Closed = drawing({
    Closed: screen({
      Size: choice("Small", "Medium", "Large"),
      "Choice 2": choice("Small", "Medium", "Large"),
    }),
  });
  const closedSaid = watchedIn(prepare(Closed, "Closed", bones), [
    fill(Closed, "Closed", {
      Size: { value: null, options: ["Small", "Medium", "Large"], onChoose: nothing },
      "Choice 2": { value: null, options: ["Small", "Medium", "Large"], onChoose: nothing },
    }),
  ]);
  expect(closedSaid).toEqual([`Closed.Choice 2: ${why("Choice 2")}`]);

  // Symbol-only options on an open choice warn until `called` names them, and `called` names empty inputs without placeholder words.
  const Stars = drawing({
    Stars: screen({
      Rating: choice("★", "☆").row,
      "Tick 2": tick,
    }),
  });
  const starCells = prepare(Stars, "Stars", bones);
  const starPage = newPart(starCells);
  const starSaid: string[] = [];
  const starChecks = watcher((what) => starSaid.push(what));
  const checkStars = (options: readonly unknown[], tickGiven: object): readonly string[] => {
    starSaid.length = 0;
    take(starPage, {
      Rating: { value: 1, options, onChoose: nothing },
      "Tick 2": tickGiven,
    });
    starChecks.part(starPage);
    const cell = starCells.cells.find((one) => one.rows);
    const list = cell?.rows && new List(cell.rows);
    for (const optionRow of (cell && list?.give(rowsOf(starPage, cell))) ?? []) {
      take(optionRow, list?.valuesOf(optionRow));
      starChecks.part(optionRow);
    }
    return [...starSaid];
  };
  expect(
    checkStars(
      [
        { id: 1, says: "★" },
        { id: 2, says: "☆" },
      ],
      { on: false, onToggle: nothing },
    ),
  ).toEqual([
    "Stars.Tick 2: a tick needs words, because not everybody can see it",
    `Stars.Rating.Option: ${why("Option")}`,
  ]);
  expect(
    checkStars(
      [
        { id: 1, says: "★", called: "1 star" },
        { id: 2, says: "☆", called: "2 stars" },
      ],
      { on: false, onToggle: nothing, called: "Accept terms" },
    ),
  ).toEqual([]);
  const { body: starHtml } = write(
    fill(Stars, "Stars", {
      Rating: {
        value: 1,
        options: [
          { id: 1, says: "★", called: "1 star" },
          { id: 2, says: "☆", called: "2 stars" },
        ],
        onChoose: nothing,
      },
      "Tick 2": { on: false, onToggle: nothing, called: "Accept terms", says: "" },
    }),
    bones,
  );
  expect(starHtml).toContain('aria-label="1 star"');
  expect(starHtml).toContain('aria-label="2 stars"');

  // Searchable choices also thread `Option.called` onto `role="option"` elements.
  const SearchStars = drawing({
    Pick: screen({ Level: choice("Pick a level").takes("search") }),
  });
  const searchOpen = Object.defineProperty(
    {
      value: null,
      options: [{ id: 1, says: "★", called: "1 star" }],
      onChoose: nothing,
    },
    Symbol.for("quickdraw.choice-open"),
    { value: true, enumerable: false },
  );
  const { body: searchHtml } = write(fill(SearchStars, "Pick", { Level: searchOpen }), bones);
  expect(searchHtml).toContain('role="option" aria-selected="true" aria-label="1 star"');
});

it("names a slider of which nobody hears what it's for, because it never shows any words", () => {
  const Sound = drawing({
    Sound: screen({
      Loudness: slider,
      "Slider 2": slider,
      "Third label": text("Bass").for("Slider 3"),
      "Slider 3": slider,
      "Slider 4": slider,
    }),
  });
  const given = { value: 30, onChoose: nothing };
  const all = {
    ...{ Loudness: given, "Slider 2": given, "Slider 3": given },
    "Slider 4": { ...given, says: "Treble" },
  };
  // A compiler asks for `says` there, and not everybody has one.
  const said = watchedIn(prepare(Sound, "Sound", bones), [fill(Sound, "Sound", all as never)]);
  expect(said).toEqual([
    `Sound.Slider 2: whoever can't see it only hears "Slider 2". Call the box by what it does, such as "Open menu"`,
  ]);
});

it("asks no number of a slider that is drawn off, also when its name comes from code", () => {
  const Sound = drawing({
    Sound: screen({ Loudness: slider.disabled, "Slider 2": slider.disabled, "Slider 3": slider }),
  });
  const given = { "Slider 2": { says: "Bass" }, "Slider 3": { says: "Treble" } };
  const said = watchedIn(prepare(Sound, "Sound", bones), [fill(Sound, "Sound", given as never)]);
  expect(said.map((one) => one.split(": ", 1)[0])).toEqual(["Sound.Slider 3"]);
});

it("names a dialog that nobody can close", () => {
  expect(watched(page({ Ask: { Yes: nothing } }))).toEqual([
    expect.stringMatching(/^Chats\.Ask: without `onClose`, neither Escape nor/),
  ]);
  // Here, code says that it can't be closed right now.
  expect(watched(page({ Ask: { Yes: nothing, onClose: null } }))).toEqual([]);
});

it("still compares all other boxes while nobody sees an open menu", () => {
  const Plans = drawing({
    Plans: screen({
      List: column.scrolls({ Sort: button("Sort"), Rest: text("And more") }),
      Order: column.over("Plans").below("Sort")({ Newest: row({ First: button("First") }) }),
    }),
  });
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const part = newPart(prepare(Plans, "Plans", bones));
  take(part, { Sort: nothing, Order: { First: nothing, onClose: nothing } });
  const { cells } = part.list;
  const numberOf = (name: string): number => cells.findIndex(({ box }) => box.name === name);
  for (const { at } of cells) {
    [part.x[at], part.y[at], part.w[at], part.h[at]] = [0, 0, 100, 40];
  }
  // Only the browser has moved the menu, and an app's style sheet the words below the button.
  const [menu, words] = [numberOf("Order"), numberOf("Rest")];
  const compare = (): void => {
    for (const _ of cells) {
      checks.picture(part, (at) => [0, at >= menu ? 300 : at === words ? 16 : 0, 100, 40]);
    }
  };
  part.away.add(menu);
  compare();
  expect(said).toEqual([
    expect.stringMatching(/^Plans\.List\.Rest: the browser and our layout are 16\.0 pixels/),
  ]);
  // As soon as one sees its button again, the menu counts as well, with all that is in it.
  part.away.clear();
  compare();
  expect(said.slice(1).map((what) => what.split(":")[0])).toEqual([
    ...["Plans.Order", "Plans.Order.Newest", "Plans.Order.Newest.First"],
  ]);
});

it("names a box that the browser puts somewhere else", () => {
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const part = newPart(prepare(Chats, "Chats", bones));
  take(part, page().values);
  const { cells } = part.list;
  for (const { at } of cells) {
    [part.x[at], part.y[at], part.w[at], part.h[at]] = [at, 0, 100, 40];
  }
  const user = cells.find(({ box: { name } }) => name === "User")?.at;
  for (const _ of cells) {
    checks.picture(part, (at) => [at, 0, at === user ? 116 : 100, 40.5]);
  }
  expect(said).toEqual([
    expect.stringMatching(
      /^Chats\.Head\.User: the browser and our layout are 16\.0 pixels apart\./,
    ),
  ]);
});

it("says why one doesn't see a picture", () => {
  const Team = drawing({
    Team: screen({
      Hall: picture.wide(400).high(90),
      Face: picture.wide(40).high(40),
      Rest: picture.rest,
    }),
  });
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const part = newPart(prepare(Team, "Team", bones));
  const shown = { src: "https://example.com/a.png", says: "Ada" };
  take(part, { Hall: { src: null, says: "Hall" }, Face: shown, Rest: shown });
  checks.part(part);
  expect(said).toEqual([]);
  take(part, { Hall: shown, Face: shown, Rest: shown });
  checks.part(part);
  // The player sees how large this one is, and what its server says.
  checks.noPicture(part, 3, "large");
  checks.noPicture(part, 2, "closed");
  checks.noPicture(part, 2, "closed");
  expect(said).toEqual([
    expect.stringMatching(/^Team\.Hall: .* because its box is more than 256 pixels wide or high$/),
    expect.stringMatching(/^Team\.Rest: .* because its box is more than 256 pixels wide or high$/),
    expect.stringMatching(/^Team\.Face: .* because its server .* `Access-Control-Allow-Origin`$/),
  ]);
});
