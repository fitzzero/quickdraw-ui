import { expect, it } from "vitest";
import { needs } from "#bones/needs";
import {
  button,
  choice,
  column,
  drawing,
  field,
  type Files,
  row,
  same,
  screen,
  slider,
  text,
  title,
  toggle,
} from "#draw/index";
import { type Choice, choices, filledOf, type Picked, sample } from "#twin/sample";

const shop = drawing({
  Shop: screen({
    Title: title,
    List: column.states({
      filled: { Row: row.many({ Name: text, Buy: button.onlyIn("in stock") }) },
      loading: { Wait: text("One moment") },
    }),
    Side: column({
      Rename: field("Name").onlyIn("owner"),
      Hidden: toggle("Hidden"),
      Rows: column.many({ Line: text }),
    }),
    Offline: text("Offline").over("Shop").onlyIn("offline"),
    Ask: column.over("Shop")({ Question: title, Why: text("Late").onlyIn("late") }),
  }),
  Phone: screen({ Goods: same("Shop.List") }),
});
type Values = Readonly<Record<string, unknown>>;
const values = (screenName: string, picked?: Picked): Values =>
  sample(shop, screenName, picked) as Values;

it("knows what there is to pick on a page", () => {
  const say = ({ key, name, path, states, isAlwaysInOne }: Choice): string =>
    `${key} (${name}, ${path}): ${states?.join(", ") ?? "on top"}${isAlwaysInOne ? ", always" : ""}`;
  expect(choices(shop, "Shop").map(say)).toEqual([
    "/is (Shop, Shop): offline",
    // Everything in the list belongs to a state, so it's always in one of them.
    "List/is (List, Shop.List): filled, loading, always",
    "Side/is (Side, Shop.Side): owner",
    "Ask (Ask, Shop.Ask): on top",
    "Ask/is (Ask, Shop.Ask): late",
  ]);
  expect(choices(shop, "Phone").map(say)).toEqual([
    "Goods/is (Goods, Phone.Goods): filled, loading, always",
  ]);
});

it("gives a page something for each thing that it needs", () => {
  for (const name of ["Shop", "Phone"]) {
    expect(Object.keys(values(name)).filter((key) => key !== "is")).toEqual(
      needs(shop, name).inside.map(({ key }) => key),
    );
  }
  const first = values("Shop");
  expect(first).toMatchObject({ Title: { says: "Title" }, List: { is: ["filled"] }, Ask: null });
  expect(first).toMatchObject({ is: [], Side: { is: [] }, Hidden: { on: false } });
});

it("says the example that the drawing has, and the name of a box that has none", () => {
  const team = drawing({
    Team: screen({
      Name: title("Dragons").example,
      List: column.onlyIn("ready")({
        Member: row.many({ Who: text("Ada").example, Role: text, Drop: button("×") }),
      }),
      Send: button("Send 3 files").example,
    }),
    Phone: screen({ Who: same("Team.Name"), List: same("Team.List") }),
  });
  const { Name, Member, Send } = sample(team, "Team") as Record<string, Values>;
  expect([Name, Send]).toMatchObject([{ says: "Dragons" }, { says: "Send 3 files" }]);
  const { row: rowOf } = Member as unknown as { readonly row: (item: number) => Values };
  expect(rowOf(0)).toMatchObject({ Who: { says: "Ada" }, Role: { says: "Role" } });
  // A page without code shows a part in its state, just as it does with the part itself.
  expect(sample(team, "Phone")).toMatchObject({ is: [], Who: { says: "Dragons" } });
  expect(choices(team, "Phone")).toMatchObject([{ key: "/is", states: ["ready"] }]);
});

it("shows what somebody picked", () => {
  const picked = values("Shop", {
    "List/is": ["loading"],
    Ask: true,
    "Ask/is": ["late"],
    "/is": ["offline"],
  });
  expect(picked).toMatchObject({ is: ["offline"], List: { is: ["loading"] } });
  expect(picked["Ask"]).toMatchObject({ Question: { says: "Question" }, is: ["late"] });
});

it("has three rows in a list, each in another state, and none where it's empty", () => {
  interface Rows {
    readonly items: readonly number[];
    readonly row: (item: number) => { readonly is: string | null };
  }
  const { items, row: rowOf } = values("Shop")["Row"] as Rows;
  expect(items.map((item) => rowOf(item).is)).toEqual(["in stock", null, "in stock"]);
  expect(values("Shop", { "Side/is": ["empty"] })["Rows"]).toMatchObject({ items: [] });
});
it("goes by the state in which a page always shows a list, or each of its rows", () => {
  const ward = drawing({
    Usual: screen({ Beds: same("Beds") }),
    Empty: screen({ Beds: same("Beds").as("empty") }),
    Beds: column({ Bed: same("Bed").as("new").many, None: text("Nobody").onlyIn("empty") }),
    Bed: row({ Name: text, Dot: text("New").onlyIn("new"), Old: text("Old").onlyIn("old") }),
  });
  interface Beds {
    readonly Bed: { readonly items: readonly number[]; readonly row: (item: number) => object };
  }
  const bedsOn = (page: string): Beds["Bed"] => {
    const { Beds: beds } = sample(ward, page) as { readonly Beds: Beds };
    return beds.Bed;
  };
  expect(["Usual", "Empty"].map((page) => bedsOn(page).items.length)).toEqual([3, 0]);
  // So nobody has to say which state a row is in.
  expect(bedsOn("Usual").row(0)).not.toHaveProperty("is");
});

it("lets somebody type into a field, although no code is behind it", () => {
  interface Field {
    readonly value: string;
    readonly onType: (text: string) => void;
  }
  const Rename = values("Shop", { "Side/is": ["owner"] })["Rename"] as Field;
  expect(Rename.value).toBe("");
  Rename.onType("Bakery");
  expect(Rename.value).toBe("Bakery");
});

it("lets somebody give files, although nobody gets them, and shows nothing of them", () => {
  const boat = drawing({
    Boat: screen({
      Photo: field("Photo").takes("picture"),
      Papers: field("Papers").takes("files"),
      Dead: field("Dead").takes("files").disabled,
    }),
  });
  const { Photo, Papers, Dead } = sample(boat, "Boat") as Record<string, Files>;
  // While no code says how many there can be, a picture is one.
  expect([Photo?.several, Papers?.several]).toEqual([false, true]);
  expect([Photo, Papers].map((one) => one?.onFiles?.([]))).toEqual([undefined, undefined]);
  expect(Dead).toEqual({});
  expect(sample(boat, "Boat", {}, { give: filledOf })).toEqual({ Photo: {}, Papers: {}, Dead: {} });
});

it("fills in a day, a time and a color that a browser can read, and else the name of the field", () => {
  const trip = drawing({
    Trip: screen({
      Start: field.takes("date"),
      Born: field.takes("birthday"),
      At: field.takes("time"),
      Ink: field.takes("color"),
      Email: field.takes("email"),
    }),
  });
  const all = sample(trip, "Trip", {}, { give: filledOf }) as Record<string, { value: string }>;
  expect(Object.values(all).map(({ value }) => value)).toEqual([
    ...["2027-03-12", "1990-05-17", "18:30", "#2155c4", "Email"],
  ]);
});

it("lets somebody choose one of three, although no code says what there is", () => {
  interface Choosing {
    readonly value: string | null;
    readonly options: readonly string[];
    readonly onChoose: (option: string) => void;
  }
  const order = drawing({
    Order: screen({ Size: choice("Choose a size"), Dead: choice.disabled }),
  });
  const { Size, Dead } = sample(order, "Order") as Values;
  const size = Size as Choosing;
  expect([size.value, size.options]).toEqual([null, ["First", "Second", "Third"]]);
  size.onChoose("Second");
  expect(size.value).toBe("Second");
  expect(Dead).toEqual({ says: "Dead" });
});

it("has a number for each slider, and in the rows of a list also the first one and none", () => {
  const room = drawing({
    Room: screen({
      Loud: slider,
      Dead: slider.disabled,
      Lamp: row.many({ Name: text, Light: slider, Inside: column({ Warm: slider }) }),
    }),
  });
  interface Pulled {
    readonly value: number | null;
    readonly onChoose: (value: number) => void;
  }
  const { Loud, Dead, Lamp } = sample(room, "Room") as Values;
  const loud = Loud as Pulled;
  expect(loud.value).toBe(50);
  loud.onChoose(30);
  expect(loud.value).toBe(30);
  // Nobody can pull this one, and one still sees where its knob is.
  expect(Dead).toEqual({ value: 50 });
  const { row: rowOf } = Lamp as {
    readonly row: (item: number) => Readonly<Record<string, Pulled>>;
  };
  const lights = [0, 1, 2].map((item) => {
    const { Light, Warm } = rowOf(item);
    return [Light?.value, Warm?.value];
  });
  expect(lights).toEqual([
    [50, 50],
    [0, 0],
    [null, null],
  ]);
  // A number in the name of a part is none of a row.
  const hall = drawing({ Hall: screen({ "Lamp 2": same("Lamp") }), Lamp: row({ Light: slider }) });
  expect(sample(hall, "Hall")).toMatchObject({ "Lamp 2": { Light: { value: 50 } } });
  const full = sample(room, "Room", {}, { give: filledOf }) as Record<string, Partial<Pulled>>;
  expect(full["Loud"]?.value).toBe(50);
});

it("is in the states that somebody says, also in each row of a list", () => {
  interface Rows {
    readonly row: (item: number) => { readonly Below: Values };
  }
  const chats = drawing({
    Chats: screen({
      Chat: column.many({
        Below: column.states({ quiet: { Said: text }, typing: { Writes: text } }),
      }),
      List: column.states({ filled: { All: text }, empty: { None: text } }),
    }),
  });
  const given = (picked: Picked): Values =>
    sample(chats, "Chats", picked, {
      inState: ({ entry }) => (entry.box.name === "Below" ? ["typing"] : undefined),
    }) as Values;
  const { Chat, List } = given({});
  expect((Chat as unknown as Rows).row(0).Below).toMatchObject({ is: ["typing"] });
  // About all others, the drawing says it. And what somebody has picked counts more.
  expect(List).toMatchObject({ is: ["filled"] });
  expect(given({ "List/is": ["empty"] })["List"]).toMatchObject({ is: ["empty"] });
});

it("gives star ratings accessible names, deduplicates repeated option examples, and selects only the first button.many.on card", () => {
  const recipes = drawing({
    Form: screen({
      Stars: choice("★", "★", "★", "☆", "☆").row,
      Dupes: choice("Yes", "Yes", "No").row,
      Cards: row({
        Card: button.column.on.many({ Name: text("Berth").example }),
      }),
    }),
  });
  interface StarChoice {
    readonly value: number | null;
    readonly options: readonly {
      readonly id: number;
      readonly says: string;
      readonly called?: string;
    }[];
    readonly onChoose: (value: number) => void;
  }
  const empty = sample(recipes, "Form") as Values;
  const stars = empty["Stars"] as StarChoice;
  expect(stars.value).toBeNull();
  expect(stars.options).toEqual([
    { id: 1, says: "☆", called: "1 star" },
    { id: 2, says: "☆", called: "2 stars" },
    { id: 3, says: "☆", called: "3 stars" },
    { id: 4, says: "☆", called: "4 stars" },
    { id: 5, says: "☆", called: "5 stars" },
  ]);
  stars.onChoose(4);
  expect(stars.value).toBe(4);
  expect(stars.options.map((one) => one.says)).toEqual(["★", "★", "★", "★", "☆"]);
  const filled = sample(recipes, "Form", {}, { give: filledOf }) as Values;
  expect((filled["Stars"] as StarChoice).value).toBe(3);
  expect((filled["Stars"] as StarChoice).options.map((one) => one.says)).toEqual([
    "★",
    "★",
    "★",
    "☆",
    "☆",
  ]);
  expect((empty["Dupes"] as StarChoice).options).toEqual([
    { id: 0, says: "Yes" },
    { id: 1, says: "Yes" },
    { id: 2, says: "No" },
  ]);
  const { row: cardRow } = empty["Card"] as {
    readonly row: (item: number) => { readonly on: boolean };
  };
  expect([0, 1, 2].map((k) => cardRow(k).on)).toEqual([true, false, false]);
});
