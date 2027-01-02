// A board that people and an agent have used for a while, stroke by stroke. Together, these strokes say all that one can say
// on a board. So whoever adds a word says it here as well, in a stroke at the end with the new number.
import type { Change } from "#bones/act";
import type { Takes } from "#bones/takes";
import { BACK_END, type Box, type Facts, PLACES, SIDES } from "#bones/tree";
import type { Beside, Who } from "#board/wire";

export interface Drawn {
  /** The number since which a version can say this. The ones before the first number have a name in its place. */
  readonly since: string;
  readonly id: string;
  readonly by: Who;
  /** So many strokes of others hadn't come to this page yet. */
  readonly behind?: number;
  readonly changes: readonly Change[];
  readonly beside?: Beside;
  readonly undoes?: string;
  readonly whole?: true;
  /** The server has started again before this one, with what it has kept. */
  readonly isAfterStart?: true;
}
/** All that could be a `since`, the oldest first. The numbers come behind these. */
export const BEFORE_NUMBERS = ["2026.12.1", "2026.12.2"];
const [FIRST = "", SECOND = ""] = BEFORE_NUMBERS;

const ada: Who = { id: "ada", name: "Ada" };
const ben: Who = { id: "ben", name: "Ben" };
const eve: Who = { id: "eve", name: "Eve", isAgent: true };
const box = (name: string, facts: Facts = {}, ...inside: readonly Box[]): Box => ({
  ...{ name, ...facts },
  ...(inside.length > 0 && { inside }),
});
const put = (into: string, own: Box): Extract<Change, { readonly do: "add" }> => ({
  ...{ do: "add", into, box: own },
});

/** What else somebody can type into a field since number 3. A word that comes later needs a stroke with its own number. */
const TYPED = [
  ...["name", "first name", "last name", "user name", "phone", "web address"],
  ...["password", "new password", "code", "street", "postcode", "city", "region", "country"],
  ...["company", "job title", "number", "search"],
] as readonly Takes[];

/** Pins of threads: where one was put after this stroke, and the box that it was on. */
export const PINS: readonly (readonly [after: string, on: string])[] = [
  ["a1", "Home.Head.Title"],
  ["a2", "Home.List.Dish.Vote"],
  ["a2", "Home.List"],
  ["b1", "Phone.Bar"],
  ["b1", "Phone.Ask.Yes"],
  ["b3", "Home.Side.Tip"],
  ["a8", "Checkout → Paid.Learn more →"],
];

export const USED: readonly Drawn[] = [
  {
    ...{ since: FIRST, id: "a1", by: ada },
    changes: [
      put(
        "",
        box(
          "Home",
          { kind: "screen", wide: 390, high: 844 },
          box(
            "Head",
            { high: 56, row: true },
            box("Logo", { kind: "picture", wide: 32, high: 32 }),
            box("Title", { kind: "title", words: 'Dinner, for "us"\nall', rest: true }),
          ),
          box("List", { rest: true, scrolls: true }),
        ),
      ),
    ],
    beside: { places: { Home: [0, 0] } },
  },
  {
    ...{ since: FIRST, id: "a2", by: ada },
    changes: [
      put(
        "Home.List",
        box(
          "Dish",
          { high: 72, row: true, many: true, thick: 4 },
          box("Name", { kind: "text", rest: true }),
          box("Votes", { kind: "text", words: "3 votes", onlyIn: "voted" }),
          box("Vote", { kind: "button", words: "I'd eat that" }),
        ),
      ),
      { ...put("Home.List", box("Empty", { kind: "text", words: "Nothing yet" })), place: "first" },
    ],
  },
  {
    ...{ since: FIRST, id: "b1", by: ben, behind: 1 },
    changes: [
      put(
        "",
        box(
          "Phone",
          { kind: "screen", wide: 320, high: 568 },
          box("Bar", { high: 40 }),
          box("Rows", { same: "Home.List", rest: true }),
          box("Ask", { over: "Phone", at: "middle", wide: 240 }, box("Yes", { kind: "button" })),
        ),
      ),
      { do: "connect", arrow: { from: "Home.Head.Logo", to: "Phone.Ask", does: "opens" } },
    ],
    beside: {
      places: { Phone: [500.5, -40] },
      notes: [{ id: "r1", says: "Too small?", on: "Home.List.Dish.Vote" }],
    },
  },
  {
    ...{ since: FIRST, id: "e1", by: eve },
    changes: [
      ...BACK_END.map((kind) => put("", box(`Our ${kind}`, { kind, wide: 120, high: 60 }))),
      { do: "connect", arrow: { from: "Our service", to: "Our database", does: "reads, writes" } },
      { do: "connect", arrow: { from: "Our service", to: "Our queue", does: "" } },
    ],
    beside: {
      places: Object.fromEntries(BACK_END.map((kind, k) => [`Our ${kind}`, [k * 160, 1200]])),
      notes: [
        { id: "r2", says: "Who sees this?", on: "Home.List", by: "Eve", asks: true },
        { id: "s1", says: "The dinner app\nin two pages", at: [0, -120], by: "Ada, in the chat" },
      ],
    },
  },
  {
    ...{ since: FIRST, id: "a3", by: ada },
    changes: [
      put(
        "Home",
        box(
          "Places",
          { high: 200 },
          ...PLACES.map((at) => box(`In ${at}`, { kind: "text", words: at, at })),
        ),
      ),
      put(
        "",
        box(
          "Room",
          { kind: "screen", wide: 800, high: 600 },
          box("Table", { kind: "model", wide: 200, high: 200, turned: 30 }),
          ...SIDES.map((side, k) =>
            box(`Chair ${side}`, {
              ...{ kind: "model", wide: 60, high: 60, turned: -12 },
              near: [{ side, to: "Room.Table", ...(k % 2 === 0 && { by: 24 }) }],
            }),
          ),
        ),
      ),
    ],
    beside: { places: { Room: [1000, 0] } },
  },
  {
    ...{ since: FIRST, id: "b2", by: ben, isAfterStart: true },
    changes: [
      { do: "rename", box: "Home.List", name: "Dishes" },
      put("Home", box("Side", { wide: 200 }, box("Tip", { kind: "text", words: "Vote once" }))),
      { do: "move", box: "Home.Side", place: { before: "Home.Dishes" } },
      { do: "set", box: "Home.Dishes.Dish", facts: { high: 80 }, not: ["thick"] },
    ],
  },
  {
    // This page still knows the list by its old name.
    ...{ since: FIRST, id: "a4", by: ada, behind: 1 },
    changes: [
      { ...put("Home.List.Dish", box("Mail", { kind: "field" })), place: "last" },
      put("Home.List", box("Mute", { kind: "toggle", words: "Mute" })),
      put("Home.List", box("More", { kind: "link", words: "More" })),
      { do: "move", box: "Home.List.Empty", into: "Home", place: "last" },
      { do: "set", box: "Home.List.Empty", facts: { onlyIn: "empty" } },
    ],
  },
  {
    ...{ since: FIRST, id: "b3", by: ben },
    changes: [
      { do: "move", box: "Home.Empty", into: "Home.Side", place: "first" },
      { do: "move", box: "Home.Side.Tip", place: { after: "Home.Side.Empty" } },
      { ...put("Home.Side", box("Line")), place: { before: "Home.Side.Tip" } },
      { ...put("Home.Side", box("Gap", { high: 8 })), place: { after: "Home.Side.Line" } },
      { do: "remove", box: "Home.Side.Line", ifEmpty: true },
      { do: "disconnect", arrow: { from: "Our service", to: "Our queue", does: "" } },
    ],
    beside: { notes: [{ id: "r2", says: null }] },
  },
  {
    ...{ since: FIRST, id: "a5", by: ada },
    changes: [{ do: "remove", box: "Phone" }],
    beside: { places: { Phone: null } },
  },
  {
    ...{ since: FIRST, id: "a6", by: ada, undoes: "a5" },
    changes: [
      put(
        "",
        box(
          "Phone",
          { kind: "screen", wide: 320, high: 568 },
          box("Bar", { high: 40 }),
          box("Rows", { same: "Home.Dishes", rest: true }),
        ),
      ),
    ],
    beside: { places: { Phone: [500, -40] } },
  },
  {
    ...{ since: SECOND, id: "b4", by: ben, whole: true, isAfterStart: true },
    changes: [
      { do: "rename", box: "Home.Head", name: "Top" },
      { do: "set", box: "Home.Dishes", facts: { scrolls: "from the end" } },
      { do: "set", box: "Home.Dishes.Dish.Name", facts: { words: "Soup", example: true } },
      { do: "set", box: "Home.Dishes.Dish.Votes", facts: { onlyIn: ["voted", "open"] } },
      { do: "set", box: "Home.Dishes.Dish.Vote", facts: { disabled: true } },
      { do: "set", box: "Home.Dishes.Mute", facts: { on: true } },
      put("Home.Dishes", box("Say", { kind: "field", words: "Why?", lines: { upTo: 5 } })),
      put("Home.Dishes", box("Note", { kind: "field", lines: 3 })),
    ],
  },
  {
    // All that a box can have goes away again. That's more than any one of them can have.
    ...{ since: SECOND, id: "a7", by: ada },
    changes: [
      {
        ...{ do: "set", box: "Home.Side.Gap", facts: {} },
        not: [
          ...(["at", "disabled", "example", "high", "kind", "lines", "many", "near"] as const),
          ...(["on", "onlyIn", "over", "rest", "row", "same", "scrolls", "thick"] as const),
          ...(["turned", "wide", "words"] as const),
        ],
      },
    ],
  },
  {
    ...{ since: "1", id: "e2", by: eve },
    changes: [],
    beside: {
      notes: [
        { id: "w1", says: "It begins with a list", step: { n: 1, looks: [""] } },
        {
          ...{ id: "w2", says: "Everybody votes" },
          step: { n: 2, shows: ["Home.Dishes.Dish.Vote", "Home.Dishes.Dish.voted"] },
        },
        {
          ...{ id: "w3", says: "" },
          step: { n: 2.5, shows: ["Home.Top.Logo -> Phone"], looks: ["Home.Top", "Phone"] },
        },
      ],
    },
  },
  {
    // Names that the short text would take for something else.
    ...{ since: "1", id: "a8", by: ada },
    changes: [
      put(
        "",
        box(
          "Checkout → Paid",
          { kind: "screen", wide: 390, high: 844 },
          box("“Pay” now", { kind: "button" }),
          box("→", { high: 8, onlyIn: "“ready”" }),
          box("Learn more →", { kind: "link", words: "Learn more →" }),
        ),
      ),
      {
        ...{ do: "connect" },
        arrow: { from: "Home", to: "Checkout → Paid.“Pay” now", does: "says “go” → there" },
      },
    ],
    beside: {
      places: { "Checkout → Paid": [1900, 0] },
      notes: [{ id: "r3", says: "Which day?", on: "Checkout → Paid.→" }],
    },
  },
  {
    // The walk goes along with what it's about.
    ...{ since: "1", id: "b5", by: ben, behind: 1, isAfterStart: true },
    changes: [{ do: "rename", box: "Home.Dishes", name: "Menu" }],
  },
  {
    // Where one of these stands, only code knows. The other one is back where the drawing has it.
    ...{ since: "1", id: "a9", by: ada },
    changes: [
      put("Room", box("Sign", { kind: "text", words: "Table 4", placed: true })),
      { do: "set", box: "Room.Table", facts: {}, not: ["placed"] },
    ],
  },
  {
    // Rows that line up. Another box was a table as well, and isn't any more.
    ...{ since: "2", id: "b6", by: ben },
    changes: [
      put(
        "Checkout → Paid",
        box(
          "Guests",
          { table: true, rest: true, scrolls: true },
          box("Heads", { row: true }, box("Who", { kind: "title" }), box("Pays", { wide: 80 })),
          box("Guest", { row: true, many: true }, box("Name", { kind: "text" }), box("Sum")),
        ),
      ),
      put("Room", box("Seats", { table: true }, box("Seat", { row: true, many: true }))),
      { do: "set", box: "Room.Seats", facts: { row: true }, not: ["table"] },
    ],
  },
  {
    // A form: what each field is for, what somebody types there, and what is wrong with it.
    ...{ since: "3", id: "e3", by: eve },
    changes: [
      put(
        "",
        box(
          "Join",
          { kind: "screen", wide: 390, high: 1200 },
          box("Email label", { kind: "text", words: "E-mail address", for: "Join.Email" }),
          box("Email", { kind: "field", words: "you@example.com", takes: "email" }),
          box("Email hint", { kind: "text", words: "Nobody else sees it", for: "Join.Email" }),
          box("Email mistake", {
            ...{ kind: "text", words: "That's no address", for: "Join.Email", onlyIn: "wrong" },
          }),
          ...TYPED.map((takes) => box(`The ${takes}`, { kind: "field", takes })),
          box(
            "Rules",
            { row: true },
            box("Rules label", { kind: "text", words: "I've read them", for: "Join.Rules.Read" }),
            box("Read", { kind: "toggle" }),
          ),
        ),
      ),
    ],
  },
  {
    ...{ since: "3", id: "a10", by: ada },
    changes: [
      { do: "rename", box: "Join.Email", name: "Address" },
      { do: "set", box: "Join.Email hint", facts: {}, not: ["for"] },
      { do: "set", box: "Join.The number", facts: { words: "Anything" }, not: ["takes"] },
      { do: "set", box: "Join.The search", facts: { takes: "email" } },
      { do: "set", box: "Join.Email hint", facts: { for: "Join.The search", onlyIn: "wrong" } },
    ],
  },
  {
    // One out of a list, where nobody types. A field for the same becomes one as well.
    ...{ since: "4", id: "b7", by: ben, behind: 1 },
    changes: [
      put("Join", box("Size", { kind: "choice", words: "Choose a size" })),
      {
        ...put("Join", box("Size label", { kind: "text", words: "Shirt size", for: "Join.Size" })),
        place: { before: "Join.Size" },
      },
      put(
        "Join",
        box("Size mistake", {
          ...{ kind: "text", words: "Choose a size first", for: "Join.Size", onlyIn: "wrong" },
        }),
      ),
      { do: "set", box: "Join.The country", facts: { kind: "choice" }, not: ["takes"] },
    ],
  },
  {
    // A few answers open on the page, one or several of them, and a tick.
    ...{ since: "5", id: "e4", by: eve },
    changes: [
      {
        do: "set",
        box: "Join.Size",
        facts: { words: "Small", moreWords: ["Medium", "Large"], row: true },
      },
      put(
        "Join",
        box("Extras", {
          ...{ kind: "choice", words: "Bag", moreWords: ["Tag"], column: true, several: true },
        }),
      ),
      put("Join", box("Packed", { kind: "tick", words: "Packed", on: true })),
      {
        do: "set",
        box: "Join.The country",
        facts: {},
        not: ["moreWords", "column", "several"],
      },
    ],
  },
  {
    // A day, a time and a color, for which each device has something of its own. A field can take one of them later as well.
    ...{ since: "6", id: "a11", by: ada },
    changes: [
      put("Join", box("Starts", { kind: "field", words: "Choose a day", takes: "date" })),
      put("Join", box("Born", { kind: "field", words: "Your birthday", takes: "birthday" })),
      put("Join", box("At", { kind: "field", words: "Choose a time", takes: "time" })),
      { do: "set", box: "Join.The number", facts: { words: "Choose a color", takes: "color" } },
    ],
  },
  {
    // Files that somebody gives to a field, or only pictures. A field for something else can take them later as well.
    ...{ since: "7", id: "b8", by: ben },
    changes: [
      put("Join", box("Photo", { kind: "field", words: "Choose a picture", takes: "picture" })),
      { do: "set", box: "Join.The code", facts: { words: "Add your papers", takes: "files" } },
    ],
  },
  {
    // A number that nobody types, with a label, and what can be wrong with it. A field can become one later as well.
    ...{ since: "8", id: "e5", by: eve },
    changes: [
      put("Join", box("Loud", { kind: "slider", wide: 200 })),
      {
        ...put("Join", box("Loud label", { kind: "text", words: "Loudness", for: "Join.Loud" })),
        place: { before: "Join.Loud" },
      },
      put(
        "Join",
        box("Loud mistake", {
          ...{ kind: "text", words: "That's too loud", for: "Join.Loud", onlyIn: "wrong" },
        }),
      ),
      { do: "set", box: "Join.At", facts: { kind: "slider" }, not: ["words", "takes"] },
      { do: "set", box: "Join.Born", facts: { kind: "slider", disabled: true }, not: ["words"] },
    ],
  },
  {
    // A part that other pages always show in one of its states, or in two at once. Nobody has drawn one of these yet, and one page goes
    // back to the usual one.
    ...{ since: "9", id: "a12", by: ada },
    changes: [
      put(
        "",
        box(
          "Account",
          { wide: 200, row: true },
          box("Me", { kind: "button", words: "Ada", example: true, onlyIn: "signed in" }),
          box("Go", { kind: "link", words: "Sign in", onlyIn: "signed out" }),
          box("Wait", { kind: "text", words: "One moment", onlyIn: "busy" }),
        ),
      ),
      put("Phone", box("You", { same: "Account", as: "signed out" })),
      put("Join", box("You", { same: "Account", as: ["signed in", "busy"] })),
      put("Room", box("You", { same: "Account", as: "signed in" })),
      put("Checkout → Paid", box("You", { same: "Account", as: "“away”" })),
      { do: "set", box: "Room.You", facts: {}, not: ["as"] },
    ],
  },
  {
    // A row whose items go on in the next line when there is no more room, and one that stops doing so.
    ...{ since: "10", id: "b9", by: ben },
    changes: [
      put(
        "Home",
        box(
          "Tags",
          { row: true, wraps: true, scrolls: true },
          box("Tag", { kind: "button", words: "Quick", wide: 120, rest: true, many: true }),
        ),
      ),
      { do: "set", box: "Join.Size", facts: { wraps: true } },
      put("Room", box("Badges", { row: true, wraps: true })),
      { do: "set", box: "Room.Badges", facts: {}, not: ["wraps"] },
    ],
  },
  {
    // A choice in which somebody types to search thousands, for one or for several as chips.
    ...{ since: "11", id: "e6", by: eve },
    changes: [
      put("Join", box("Who", { kind: "choice", words: "A name", takes: "search" })),
      put(
        "Join",
        box("Guests", { kind: "choice", words: "Names", takes: "search", several: true }),
      ),
    ],
  },
  {
    // A title, a text, a button or a link stays in at most so many lines, and ends in "…".
    ...{ since: "12", id: "a13", by: ada },
    changes: [
      { do: "set", box: "Home.Top.Title", facts: { lines: 1 } },
      { do: "set", box: "Home.Menu.Dish.Name", facts: { lines: { upTo: 3 } } },
      { do: "set", box: "Home.Menu.Dish.Vote", facts: { lines: 1 } },
      { do: "set", box: "Home.Menu.More", facts: { lines: { upTo: 2 } } },
    ],
  },
];
