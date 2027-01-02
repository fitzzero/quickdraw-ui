// What somebody hears who develops a page and sees nothing of it, or can't use it. Whoever only waits for data hears nothing.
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
  link,
  picture,
  row,
  same,
  screen,
  slider,
  table,
  text,
  title,
  toggle,
  words,
} from "#draw/index";
import { watcher } from "#engine/checks";
import { bringChoices, choiceKit } from "#engine/choice-kit";
import { newPart, type Part, rowsOf, take } from "#engine/given";
import { List } from "#engine/list";
import { prepare } from "#engine/page";
import { bringSliders, sliderKit } from "#engine/slider-kit";
import { bringTables, tableKit } from "#engine/table-kit";
import { bones } from "#skin/bones";

const Dinner = drawing({
  Dinner: screen({
    Question: title,
    List: column.states({
      filled: {
        Dish: row.many({ Name: text, Face: picture, "Me too": button("Me too") }),
        Count: text,
      },
      empty: { Hint: text, Ask: button("Ask them").to("Sure", "opens") },
    }),
    Idea: field("Something else?"),
    Size: choice("Choose a size"),
    Loud: toggle("Loud"),
    Home: link("Home"),
    Note: text.to("Sure", "opens"),
    Send: button("Send").disabled,
    Bar: same("Frame"),
    Sure: column.over("Dinner")({ Why: text, Yes: button("Yes") }),
  }),
  Frame: row({ Who: text }),
});
const go = (): void => undefined;
const RIGHT = {
  Question: "What do we eat?",
  List: "filled",
  Dish: each([1], () => ({ Name: "Soup", "Me too": go })),
  Count: "One dish",
  ...{ Hint: undefined, Ask: undefined },
  Idea: { value: "", onType: go },
  Size: { value: "m", options: ["s", { id: "m", says: "Medium" }, 3], onChoose: go },
  Loud: { on: false, onToggle: go },
  Home: "/",
  Note: { says: "Until eight", onPress: go },
  Bar: { Who: "Ada" },
  Sure: { Why: "It's hot.", Yes: go, onClose: go },
};

/** What is said about the page with these values, as a player says them: the page itself first, and then each of its rows. */
function saidOf(values: unknown): readonly string[] {
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const show = (part: Part, given: unknown): void => {
    take(part, given);
    checks.part(part);
    for (const cell of part.list.cells) {
      const list = cell.rows && new List(cell.rows);
      const rows = part.isThere[cell.at] ? rowsOf(part, cell) : undefined;
      list?.give(rows).forEach((one) => show(one, list.valuesOf(one)));
    }
  };
  const page = newPart(prepare(Dinner, "Dinner", bones));
  show(page, values);
  // Each picture asks again, and nobody hears it twice.
  show(page, values);
  return said;
}
const without = (...names: readonly string[]): object =>
  Object.fromEntries(Object.entries(RIGHT).filter(([name]) => !names.includes(name)));

it("says nothing about a page that is right, or that waits for its data", () => {
  expect(saidOf(RIGHT)).toEqual([]);
  // Its data comes later: no items yet, no words, another state, and nothing on top.
  const waiting = {
    ...{ ...RIGHT, List: null, Dish: each(undefined, () => ({})), Count: undefined, Sure: null },
    ...{ Question: undefined, Home: undefined, Idea: undefined, Bar: { Who: undefined } },
    // Until somebody knows what there is, nobody can know either whether the chosen one is in there.
    Size: { value: "m", options: undefined, onChoose: go },
  };
  expect(saidOf(waiting)).toEqual([]);
  expect(saidOf({ ...waiting, Size: undefined })).toEqual([]);
  expect(saidOf({ ...waiting, Size: { value: "m", options: [], onChoose: go } })).toEqual([]);
  expect(saidOf({ ...waiting, Size: { ...RIGHT.Size, value: null } })).toEqual([]);
  expect(saidOf({ ...waiting, Question: "", Bar: { Who: "" } })).toEqual([]);
  // Some words can stand out in what one reads.
  const marked = {
    ...{ Question: words("What do we ", bold("eat")), Count: code("1") },
    ...{
      Note: { says: bold("Until eight"), onPress: go },
      ...dishes({ Name: bold("Soup"), "Me too": go }),
    },
  };
  expect(saidOf({ ...RIGHT, ...marked })).toEqual([]);
  // What nobody can use right now, says so.
  const off = {
    ...{ Idea: { value: "", onType: null }, Loud: { on: true, onToggle: null } },
    ...{ Size: { ...RIGHT.Size, onChoose: null } },
    ...{ Note: { says: "Until eight", onPress: null }, Send: undefined },
  };
  expect(saidOf({ ...RIGHT, ...off })).toEqual([]);
});

const dishes = (...rows: readonly unknown[]): object => ({
  Dish: each(
    rows.map((_, id) => ({ id })),
    ({ id }) => rows[id],
  ),
});
type Mistake = readonly [mistake: string, values: unknown, ...said: readonly string[]];
const READ = "Only words that one reads can do that";
const MISTAKES: readonly Mistake[] = [
  [
    "a number for a text, once for all rows",
    { ...RIGHT, Count: 2, ...dishes({ Name: 1, "Me too": go }, { Name: 2, "Me too": go }) },
    "Dinner.List.Count: it stays blank, because its words are a number. Give it text, such as `${count}`",
    "Dinner.List.Dish.Name: it stays blank, because its words are a number. Give it text, such as `${count}`",
  ],
  [
    "what a server sends for a text that isn't there",
    { ...RIGHT, Question: null, Note: { says: ["Until", "eight"], onPress: go } },
    "Dinner.Question: it stays blank, because its words are null. Give it text, such as `${count}`",
    "Dinner.Note: it stays blank, because its words are an array. Give it text, such as `${count}`",
  ],
  [
    "forgotten values",
    without("Question", "Idea", "Dish"),
    "Dinner.Question: it stays blank, because code gives nothing for it. `fill` needs `Question`",
    "Dinner.List.Dish: it stays blank, because code gives nothing for it. `fill` needs `Dish`",
    "Dinner.Idea: nobody can use it, because code gives nothing for it. `fill` needs `Idea`",
  ],
  [
    "forgotten values in an object of their own, and a whole one",
    { ...without("Bar"), Sure: { onClose: go } },
    "Dinner.Bar: it stays blank, because code gives nothing for it. `fill` needs `Bar`",
    "Dinner.Sure.Why: it stays blank, because code gives nothing for it. `fill` needs `Why`",
    "Dinner.Sure.Yes: nobody can use it, because code gives nothing for it. `fill` needs `Yes`",
  ],
  [
    "a value that an item doesn't have",
    { ...RIGHT, ...dishes({ Name: undefined }) },
    "Dinner.List.Dish.Name: it stays blank, because code gives nothing for it. Each row needs `Name`",
    "Dinner.List.Dish.Me too: nobody can use it, because code gives nothing for it. Each row needs `Me too`",
  ],
  [
    "a row that gives nothing back",
    { ...RIGHT, ...dishes(undefined) },
    "Dinner.List.Dish: it stays blank, because code gives nothing for it. The function that `each` gets has to give something back",
  ],
  [
    "an array without `each`",
    { ...RIGHT, Dish: [{ Name: "Soup" }] },
    "Dinner.List.Dish: one sees no rows, because code gives a bare array. Write `each(items, (item) => ({ … }))`",
  ],
  [
    "things to use that nobody can use",
    {
      ...RIGHT,
      ...{ Idea: { value: "" }, Loud: { on: true }, Home: {}, List: "empty", Hint: "", Ask: {} },
    },
    "Dinner.List.Ask: without `onPress`, nobody can press it. If that's meant so, write `onPress: null`",
    "Dinner.Idea: without `onType`, nobody can type in it. If that's meant so, write `onType: null`",
    "Dinner.Loud: without `onToggle`, nobody can turn it. If that's meant so, write `onToggle: null`",
    "Dinner.Home: without `to`, it leads nowhere",
  ],
  [
    "a field whose words are no text, or that has none",
    { ...RIGHT, Idea: { value: 5, onType: go } },
    "Dinner.Idea: nobody can type in it, because its `value` is a number. Give it text, such as `${count}`",
  ],
  [
    "a choice that forgets what there is to choose from, or whom to tell",
    { ...RIGHT, Size: { value: "m", onChoose: go } },
    "Dinner.Size: without `options`, there is nothing to choose from. As long as nobody knows them, write `options: undefined`",
  ],
  [
    "a choice that tells nobody",
    { ...RIGHT, Size: { value: "m", options: ["s", "m"] } },
    "Dinner.Size: without `onChoose`, nobody can choose anything there. If that's meant so, write `onChoose: null`",
  ],
  [
    "a value that no option has",
    { ...RIGHT, Size: { ...RIGHT.Size, value: "xl" } },
    'Dinner.Size: it has the value "xl", and none of its options is called that. As long as nothing is chosen, write `value: null`',
  ],
  [
    "a number for a text, because no option is called that either",
    { ...RIGHT, Size: { ...RIGHT.Size, value: "3" } },
    'Dinner.Size: it has the value "3", and none of its options is called that. As long as nothing is chosen, write `value: null`',
  ],
  [
    "a choice without a value",
    { ...RIGHT, Size: { options: ["s"], onChoose: go } },
    "Dinner.Size: without `value`, nobody sees what they choose. As long as nothing is chosen, write `value: null`",
  ],
  [
    "a value that is a whole option",
    { ...RIGHT, Size: { ...RIGHT.Size, value: { id: "m", says: "Medium" } } },
    "Dinner.Size: nobody sees what they choose, because its `value` is an object. Give it the `id` of an option. As long as nothing is chosen, write `value: null`",
  ],
  [
    "options that a server has sent in some other form",
    { ...RIGHT, Size: { ...RIGHT.Size, options: { s: "Small" } } },
    "Dinner.Size: there is nothing to choose from, because its `options` is an object. Give it an array",
  ],
  [
    "an option that is none",
    { ...RIGHT, Size: { ...RIGHT.Size, options: ["m", { says: "Small" }, null] } },
    'Dinner.Size: nobody can choose `options[1]`, because that is an object without an `id`. Give it a text, a number, or `{ id: "s", says: "Small" }`',
  ],
  [
    "an option without words",
    { ...RIGHT, Size: { ...RIGHT.Size, options: [{ id: "m", says: 5 }] } },
    'Dinner.Size: one only sees the `id` of `options[0]`, because its words are a number. Give it a text, a number, or `{ id: "s", says: "Small" }`',
  ],
  [
    "an option whose called is no text",
    { ...RIGHT, Size: { ...RIGHT.Size, options: [{ id: "m", says: "★", called: 3 }] } },
    'Dinner.Size: nobody hears what `options[0]` is called, because its `called` is a number. Give it text, such as `"3 stars"`',
  ],
  [
    "words that stand out where somebody uses them, and none there",
    {
      ...RIGHT,
      ...{
        Sure: { ...RIGHT.Sure, Yes: { says: bold("Yes"), onPress: go } },
        Note: { says: words() },
      },
      ...{
        Home: { says: words("Home"), to: "/" },
        Idea: { value: "", says: code("x"), onType: go },
      },
    },
    `Dinner.Idea: none of its words stands out, because a field is one thing. ${READ}`,
    `Dinner.Home: none of its words stands out, because a link is one thing. ${READ}`,
    "Dinner.Note: without `onPress`, nobody can press it. If that's meant so, write `onPress: null`",
    `Dinner.Sure.Yes: none of its words stands out, because a button is one thing. ${READ}`,
  ],
  [
    "a link that is all of a text",
    { ...RIGHT, Question: link("What do we eat?", "/dinner"), Count: words(link("One", "/1")) },
    'Dinner.Question: nobody can press it, because a link with an address goes among other words: `words("See ", link("the plan", "/plans/7"))`. Alone, it\'s a `link` in the drawing',
  ],
  [
    "a field without a value, and a press without words",
    { ...RIGHT, Idea: { onType: go }, Note: { onPress: go } },
    "Dinner.Idea: without `value`, nobody sees what they type",
    "Dinner.Note: without `says`, it stays blank",
  ],
];
it.each(MISTAKES)("names %s", (_, values, ...said) => {
  expect(saidOf(values)).toEqual(said);
});

it("names a link in the words of a button, and none in those of a row", () => {
  const Shop = drawing({
    Shop: screen({ Buy: button.row({ Offer: text }), Card: row.to("Shop")({ What: text }) }),
  });
  const said: string[] = [];
  const page = newPart(prepare(Shop, "Shop", bones));
  const says = words("Tea, ", link("more", "/tea"));
  take(page, { Buy: { says: "Buy", onPress: go }, Offer: says, Card: go, What: says });
  watcher((what) => said.push(what)).part(page);
  expect(said).toEqual([
    "Shop.Buy.Offer: nobody can press a link in its words, because it stands in a button or a link, and that's one thing",
  ]);
});

it("names a page to which code gives nothing at all, and one without its state", () => {
  const Lamps = drawing({ Lamps: screen.states({ some: { Name: text }, none: { Hint: text } }) });
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const page = newPart(prepare(Lamps, "Lamps", bones));
  for (const values of [undefined, {}, { is: null }, { is: "none", Hint: "None" }]) {
    take(page, values);
    checks.part(page);
  }
  expect(said).toEqual([
    "Lamps: it stays blank, because code gives nothing for it. `fill` needs an object with its values",
    "Lamps: without `is`, one sees nothing that is only there in a state. For none of them, write `is: null`",
  ]);
});

it("names what no browser reads as a day, a time or a color, because it says nothing about that", () => {
  const Trip = drawing({
    Trip: screen({
      Start: field("Start").takes("date"),
      At: field("At").takes("time"),
      Ink: field("Ink").takes("color"),
      Seats: field("Seats").takes("number"),
    }),
  });
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const page = newPart(prepare(Trip, "Trip", bones));
  const heard = (values: object): readonly string[] => {
    take(page, values);
    checks.part(page);
    return said.splice(0);
  };
  const typed = (value: unknown, more: object = {}): object => ({ value, onType: go, ...more });
  const right = {
    Start: typed("2027-03-12", { least: "2027-03-01", most: undefined }),
    At: typed("18:30", { least: "08:00" }),
    Ink: typed("#2155C4"),
    Seats: typed("4", { least: 1, most: 6 }),
  };
  expect(heard(right)).toEqual([]);
  expect(heard({ ...right, Start: typed(""), At: typed("18:30:15.5"), Ink: typed("") })).toEqual(
    [],
  );
  expect(heard({ ...right, Start: undefined })).toEqual([]);
  expect(
    heard({
      Start: typed("2027-03-12T10:00:00Z"),
      At: typed("6:30 PM"),
      Ink: typed("red"),
      Seats: typed("four"),
    }),
  ).toEqual([
    'Trip.Start: its `value` counts for nothing, because "2027-03-12T10:00:00Z" is no day. Write it such as `"2027-03-12"`',
    'Trip.At: its `value` counts for nothing, because "6:30 PM" is no time. Write it such as `"18:30"`',
    'Trip.Ink: its `value` counts for nothing, because "red" is no color. Write it such as `"#2155c4"`',
  ]);
  // Without this, one would choose a day that code doesn't want, and wonder.
  expect(heard({ ...right, Start: typed("", { least: "1.3.2027" }) })).toEqual([
    'Trip.Start: its `least` counts for nothing, because "1.3.2027" is no day. Write it such as `"2027-03-12"`',
  ]);
});

const Sound = drawing({ Sound: screen({ Loud: slider }) });
/** What is said about a slider with these values, one after the other. */
function saidOfSlider(...all: readonly unknown[]): readonly string[] {
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const page = newPart(prepare(Sound, "Sound", bones));
  for (const Loud of all) {
    take(page, { Loud });
    checks.part(page);
  }
  return said;
}

it("says nothing about a slider whose numbers fit", () => {
  const right = { value: 30, onChoose: go };
  expect(
    saidOfSlider(
      ...[right, { ...right, value: null }, { ...right, onChoose: null }, undefined],
      ...[
        { ...right, value: 0 },
        { ...right, value: 100 },
        { ...right, onMove: go, says: "Loud" },
      ],
      ...[{ ...right, value: -7.5, least: -10, most: 10, step: 2.5 }],
      // What a computer makes of 0.1 + 0.2 is still a step of 0.1.
      { ...right, value: 0.1 + 0.2, most: 1, step: 0.1 },
      // Nobody sees that a song has gone on by half a second.
      { ...right, value: 63.27, most: 214.5 },
      // And without any seats left, nobody chooses one.
      { ...right, value: 0, most: 0, onChoose: null },
    ),
  ).toEqual([]);
});

it.each([
  [
    "nothing for one",
    {},
    "without `value`, nobody sees what they choose. As long as nothing is chosen, write `value: null`",
  ],
  [
    "a value that is a text",
    { value: "30" },
    "nobody sees what they choose, because its `value` is a string. Give it a number. As long as nothing is chosen, write `value: null`",
  ],
  [
    "a value that is no number any more",
    { value: 0 / 0 },
    "nobody sees what they choose, because its `value` is NaN. Give it a number. As long as nothing is chosen, write `value: null`",
  ],
  [
    "limits from a server that has sent a text",
    { value: 30, most: "60" },
    "its `most` counts for nothing, because it's a string. Give it a number",
  ],
  [
    "no way from one number to the next",
    { value: 30, step: 0 },
    "its `step` counts for nothing, because it's 0. Give it a number above 0",
  ],
  [
    "limits the wrong way around",
    { value: 30, least: 100, most: 0, onChoose: null },
    "nobody can choose anything there, because its numbers go from 100 to 0",
  ],
  [
    "a slider with a single number",
    { value: 0, most: 0 },
    "nobody can choose anything there, because its numbers go from 0 to 0",
  ],
  [
    "forgotten limits",
    { value: 214 },
    "its knob stays at the end, because its `value` is more than its `most`, and that's 100",
  ],
  [
    "a number below all others",
    { value: -5 },
    "its knob stays at the end, because its `value` is less than its `least`, and that's 0",
  ],
  [
    "a part of one, in whole steps",
    { value: 0.3, most: 1 },
    "one sees another number than its `value`, because no step of 1 leads there from 0. Give it a smaller `step`",
  ],
])("names %s", (_, given, said) => {
  expect(saidOfSlider({ onChoose: go, ...given })).toEqual([`Sound.Loud: ${said}`]);
});

it("names a slider that tells nobody, and hears each thing once while a song plays", () => {
  expect(saidOfSlider({ value: 30 })).toEqual([
    "Sound.Loud: without `onChoose`, nobody can choose anything there. If that's meant so, write `onChoose: null`",
  ]);
  const song = Array.from({ length: 9 }, (_, k) => ({ value: 101 + k, onChoose: go }));
  expect(saidOfSlider(...song)).toHaveLength(1);
});

it("names a slider when nobody has brought along what it needs", () => {
  const { numbers } = sliderKit();
  bringSliders({ numbers: undefined });
  try {
    expect(saidOfSlider({ value: 30, onChoose: go })).toEqual([
      expect.stringContaining(
        "Sound.Loud: nobody can choose anything there, because nobody has brought along what a slider needs. Write its drawing with `writeData` from `@fitzzero/quickdraw-ui/code`, or call `bringSliders()` from `@fitzzero/quickdraw-ui/draw/slider` first",
      ),
    ]);
  } finally {
    bringSliders({ numbers });
  }
});

it("names a choice when nobody has brought along what it needs", () => {
  const { options } = choiceKit();
  bringChoices({ options: undefined });
  try {
    expect(saidOf(RIGHT)).toEqual([
      expect.stringContaining(
        "Dinner.Size: nobody can choose anything there, because nobody has brought along what a choice needs. Write its drawing with `writeData` from `@fitzzero/quickdraw-ui/code`, or call `bringChoices()` from `@fitzzero/quickdraw-ui/draw/choice` first",
      ),
    ]);
  } finally {
    bringChoices({ options });
  }
});

it("names a field that nobody can give any files, and never what stands in one", () => {
  const Boat = drawing({
    Boat: screen({
      Photo: field("Photo").takes("picture"),
      Papers: field.takes("files"),
      Mistake: text.for("Photo").onlyIn("wrong"),
    }),
  });
  const heard = (values: object): readonly string[] => {
    const said: string[] = [];
    const page = newPart(prepare(Boat, "Boat", bones));
    take(page, values);
    watcher((what) => said.push(what)).part(page);
    return said;
  };
  const Papers = { onFiles: go, says: "Papers", several: true };
  expect(heard({ Photo: { onFiles: go }, Papers })).toEqual([]);
  expect(heard({ Photo: { onFiles: null, wrong: "Too large" }, Papers })).toEqual([]);
  // Whoever has only changed the word in the drawing still gives it what a field with letters needs.
  expect(heard({ Photo: { value: "", onType: go }, Papers: { onFiles: go } })).toEqual([
    "Boat.Photo: without `onFiles`, nobody can give it any files. If that's meant so, write `onFiles: null`",
    "Boat.Papers: a field needs words, because not everybody can see it",
  ]);
});

it("names a box that says how the rows are sorted, but isn't in the head of a table", () => {
  const Runs = drawing({
    Runs: screen({
      Runs: table({
        Heads: row({ Who: button("Who"), When: text }),
        Run: row.many({ Name: text }),
      }),
      Other: button("Other"),
    }),
  });
  const said: string[] = [];
  const checks = watcher((what) => said.push(what));
  const page = newPart(prepare(Runs, "Runs", bones));
  const sorted = { onPress: go, sorted: "up" };
  const values = { Who: sorted, When: { says: "When", sorted: "down" }, Run: each([], () => ({})) };
  take(page, { ...values, Other: go });
  checks.part(page);
  expect(said).toEqual([]);
  take(page, { ...values, Other: sorted });
  checks.part(page);
  expect(said).toEqual([
    "Runs.Other: nobody sees that the rows are sorted by it, because only a box in the head of a table can say that",
  ]);
});

it("names a table when nobody has brought along what it needs", () => {
  const { boxes } = tableKit();
  bringTables({ boxes: undefined });
  try {
    const Runs = drawing({ Runs: screen({ Runs: table({ Run: row({ Who: text("Ada") }) }) }) });
    const said: string[] = [];
    const page = newPart(prepare(Runs, "Runs", bones));
    take(page, {});
    watcher((what) => said.push(what)).part(page);
    expect(said).toEqual([
      expect.stringContaining(
        "Runs.Runs: its rows don't line up, because nobody has brought along what a table needs. Write its drawing with `writeData` from `@fitzzero/quickdraw-ui/code`, or call `bringTables()` from `@fitzzero/quickdraw-ui/draw/table` first",
      ),
    ]);
  } finally {
    bringTables({ boxes });
  }
});

it("checks multi-choice values and warns when an open choice lays 40 or more options on the page", () => {
  const Form = drawing({
    Form: screen({
      Open: choice("S", "M").row,
      Closed: choice("Choose one"),
      Extras: choice("Bag", "Tag").several,
    }),
  });
  const many = Array.from({ length: 40 }, (_, k) => `Option ${k}`);
  const run = (values: object): readonly string[] => {
    const said: string[] = [];
    const page = newPart(prepare(Form, "Form", bones));
    take(page, values);
    watcher((what) => said.push(what)).part(page);
    return said;
  };
  expect(
    run({
      Open: { value: null, options: many.slice(0, 39), onChoose: go },
      Closed: { value: null, options: many, onChoose: go },
      Extras: { value: [], options: ["Bag", "Tag"], onChoose: go },
    }),
  ).toEqual([]);
  expect(
    run({
      Open: { value: null, options: many, onChoose: go },
      Closed: { value: null, options: many, onChoose: go },
      Extras: { value: "Bag", options: ["Bag", "Tag"], onChoose: go },
    }),
  ).toEqual([
    "Form.Open: 40 or more options open on the page are too many to take in at once. Without `row` or `column`, a `choice` opens a list on a press",
    "Form.Extras: nobody sees what they choose, because its `value` is a string. Give it an array of option `id`s. As long as nothing is chosen, write `value: []`",
  ]);
  expect(
    run({
      Open: { value: null, options: ["S"], onChoose: go },
      Closed: { value: null, options: ["S"], onChoose: go },
      Extras: { value: ["Bag", "Unknown"], options: ["Bag", "Tag"], onChoose: go },
    }),
  ).toEqual([
    'Form.Extras: its `value` has "Unknown", and none of its options is called that. As long as nothing is chosen, write `value: []`',
  ]);
  const Unnamed = drawing({ Form: screen({ "Choice 2": choice("S", "M").row }) });
  const unnamedSaid: string[] = [];
  const unnamedPage = newPart(prepare(Unnamed, "Form", bones));
  take(unnamedPage, { "Choice 2": { value: null, options: ["S", "M"], onChoose: go, says: "" } });
  watcher((what) => unnamedSaid.push(what)).part(unnamedPage);
  expect(unnamedSaid).toEqual([
    'Form.Choice 2: whoever can\'t see it only hears "Choice 2". Call the box by what it does, such as "Open menu"',
  ]);
});
