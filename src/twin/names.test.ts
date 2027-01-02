import { expect, it } from "vitest";
import {
  bold,
  box,
  button,
  code,
  column,
  type Drawing,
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
  title,
  toggle,
  words,
} from "#draw/index";
import { type Cells, prepare } from "#engine/page";
import { chart } from "#chart/chart";
import { sketch } from "#sketch/index";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { write } from "#twin/write";

const nothing = (): void => undefined;
const skin = withoutNames(bones);
/** What the HTML says about each box, by its name: its tag, and what is in there. Of a row, only the first one counts. */
function heard(page: Filled): Readonly<Record<string, string>> {
  const { body } = write(page, skin);
  const names = new Map<number, string>();
  const walk = ({ cells }: Cells): void => {
    for (const { id, box: own, rows } of cells) {
      names.set(id, rows ? `${own.name}, all` : own.name);
      if (rows) {
        walk(rows);
      }
    }
  };
  walk(prepare(page.drawing as Drawing, page.screen, skin));
  const found: Record<string, string> = {};
  for (const [, tag = "", id, about = ""] of body.matchAll(/<(\w+) class="b(\d+)"([^>]*)>/g)) {
    const said = about.replaceAll(
      / (type|tabindex|data-[a-z]+|style|size|autocomplete)(="[^"]*")?/g,
      "",
    );
    found[names.get(Number(id)) ?? ""] ??= `${tag}${said}`;
  }
  return found;
}

it("calls a sign like its box, for whatever somebody can use", () => {
  const Signs = drawing({
    Home: screen({
      "Open menu": button("☰"),
      Code: link("⚗"),
      Quiet: toggle("🔇"),
      Search: field("🔍"),
      Save: button("Save"),
      Chat: button("💬 3"),
    }),
  });
  const {
    "Open menu": menu,
    Code,
    Quiet,
    Search,
    Save,
    Chat,
  } = heard(
    fill(Signs, "Home", {
      ...{ "Open menu": nothing, Code: "/", Save: nothing, Chat: nothing },
      Quiet: { on: false, onToggle: nothing },
      Search: { value: "", onType: nothing },
    }),
  );
  expect([menu, Code, Quiet, Search]).toEqual([
    'button aria-label="Open menu"',
    'a href="/" aria-label="Code"',
    'button role="switch" aria-checked="false" aria-label="Quiet"',
    'input placeholder="🔍" aria-label="Search"',
  ]);
  // Words with a letter or a number in them say it themselves.
  expect([Save, Chat]).toEqual(["button", "button"]);
});

it("takes the words that code gives, and what nobody sees", () => {
  const Rows = drawing({
    Home: screen({ Trip: row.many({ Name: text.rest, More: button("⋯"), Buy: button("Buy") }) }),
  });
  const page = (more: object, buy: object = {}): Readonly<Record<string, string>> =>
    heard(
      fill(Rows, "Home", {
        Trip: each([1], () => ({
          Name: "Passport",
          More: { onPress: nothing, ...more },
          Buy: { onPress: nothing, ...buy },
        })),
      }),
    );
  expect(page({})["More"]).toBe('button aria-label="More"');
  expect(page({ says: "Options" })["More"]).toBe("button");
  expect(page({ called: "Options for Passport" })["More"]).toBe(
    'button aria-label="Options for Passport"',
  );
  expect(page({}, { called: "Buy the Passport" })["Buy"]).toBe(
    'button aria-label="Buy the Passport"',
  );
  // Nobody hears a sign there either.
  expect(page({ called: "…" })["More"]).toBe('button aria-label="More"');
});

it("says nothing of a sign that stands there alone", () => {
  const Signs = drawing({
    Home: screen({
      Party: title("🎉"),
      Cup: text("🏆"),
      Heading: title("High scores"),
      Points: text("🏆 12"),
    }),
  });
  expect(heard(fill(Signs, "Home", {}))).toMatchObject({
    // Nor is it the main title of a page.
    ...{ Party: 'h2 aria-hidden="true"', Cup: 'p aria-hidden="true"' },
    ...{ Heading: "h1", Points: "p" },
  });
});

it("says a unit beside a number, and only there", () => {
  const Bill = drawing({
    Home: screen({
      Total: row({ Sum: text, Euro: text("€") }),
      Pages: row({ Page: text("3"), Of: text("/"), All: column({ Count: text("5") }) }),
      Way: row({ Harbour: text("Harbour"), Next: text("/"), Pier: text("Pier") }),
      More: row({ Rest: text("12 more"), Go: text("›") }),
    }),
  });
  const page = (Sum: string): Readonly<Record<string, string>> =>
    heard(fill(Bill, "Home", { Sum }));
  expect(page("42")).toMatchObject({ Euro: "p", Of: "p" });
  // There, it only parts one word from another. And an arrow says nothing about a number.
  expect(page("42")).toMatchObject({ Next: 'p aria-hidden="true"', Go: 'p aria-hidden="true"' });
  expect(page("?")).toMatchObject({ Euro: 'p aria-hidden="true"' });
});

it("says nothing of a face right beside the name that it belongs to", () => {
  const Rows = drawing({
    Home: screen({
      Score: row.many({
        Rank: text,
        Face: picture.wide(32).high(32),
        Side: column.rest({ Name: text, When: text }),
      }),
    }),
  });
  const faceOf = (says: string, name: string, src?: string): string | undefined => {
    const page = fill(Rows, "Home", {
      Score: each([1], () => ({
        Rank: "1",
        Face: { src, says, letter: name },
        Name: name,
        When: "now",
      })),
    });
    return heard(page)["Face"];
  };
  expect(faceOf("Ada Moss", "Ada Moss")).toBe('div aria-hidden="true"');
  expect(faceOf("Ada Moss", "Ada Moss", "/ada.png")).toBe('div aria-hidden="true"');
  // It says something else, so one hears both.
  expect(faceOf("Ada Moss, online", "Ada Moss")).toBe(
    'div aria-label="Ada Moss, online" role="img"',
  );
  // The rank stands beside it as well, and is no name.
  expect(faceOf("Ada Moss", "somebody")).toBe('div aria-label="Ada Moss" role="img"');
});

it("says nothing of small boxes that only show how much there is of something", () => {
  const Bar = drawing({
    Home: screen({
      Bar: row({ Full: box.many.wide(10), Left: box.many.wide(10) }),
      Star: row.many({ Sign: text }),
    }),
  });
  const page = (onPress?: () => void): Readonly<Record<string, string>> =>
    heard(
      fill(Bar, "Home", {
        Full: each([1, 2], () => ({ onPress })),
        Left: each([1], () => ({})),
        Star: each([1], () => ({ Sign: "★" })),
      } as never),
    );
  expect(page()).toMatchObject({
    "Full, all": 'div role="list" aria-label="Full" aria-hidden="true"',
    "Left, all": 'div role="list" aria-label="Left" aria-hidden="true"',
    // Here, words can come at any moment. And this one, code has given: it can also be all that somebody has written.
    "Star, all": 'div role="list" aria-label="Star"',
    Sign: "span",
  });
  // Whatever somebody can press, they have to hear.
  expect(page(nothing)).toMatchObject({
    "Full, all": 'div role="list" aria-label="Full"',
    Full: 'div aria-label="Full" role="button"',
  });
});

it("says a list without words in which somebody can press something, however deep", () => {
  const Year = drawing({ Home: screen({ Week: row.many({ Day: box.many.wide(10) }) }) });
  const page = (onPress?: () => void): Readonly<Record<string, string>> =>
    heard(
      fill(Year, "Home", {
        Week: each([1, 2], (week) => ({
          Day: each([1, 2], (day) => (week === 2 && day === 2 ? { onPress } : {})),
        })),
      } as never),
    );
  expect(page()["Week, all"]).toBe('div role="list" aria-label="Week" aria-hidden="true"');
  expect(page(nothing)["Week, all"]).toBe('div role="list" aria-label="Week"');
});

it("says a list of sliders, although none of them shows a word", () => {
  const Sound = drawing({ Home: screen({ Band: column.many({ Gain: slider }) }) });
  const gain = (band: number): object => ({ value: 0, says: `Band ${band}`, onChoose: nothing });
  const page = heard(
    fill(Sound, "Home", { Band: each([1, 2], (band) => ({ Gain: gain(band) })) } as never),
  );
  expect(page["Band, all"]).toBe('div role="list" aria-label="Band"');
});

it("always says what somebody can use in what code draws, also right beside the same words", () => {
  const Home = drawing({ Home: screen({ Power: title, Chart: picture, Level: picture }) });
  const { Chart, Level } = heard(
    fill(Home, "Home", {
      Power: "Power",
      Chart: chart({ says: "Power", most: 1, from: 0, step: 60, lanes: [] }),
      Level: sketch("", () => undefined),
    }),
  );
  expect(Chart).toBe('div aria-label="Power" role="group"');
  // This one says itself that nobody has to hear of it.
  expect(Level).toBe("div");
});

it("says nothing of a name that only says what a box is", () => {
  const Plain = drawing({
    Home: screen({
      ...{ Picture: picture, Cup: picture },
      "Column 2": column.high(100).scrolls({ Low: text("13:20") }),
      Tides: column.high(100).scrolls({ High: text("19:05") }),
    }),
  });
  expect(heard(fill(Plain, "Home", {}))).toMatchObject({
    Picture: 'div aria-hidden="true"',
    Cup: 'div aria-label="Cup" role="img"',
  });
  const { body } = write(fill(Plain, "Home", {}), skin);
  expect([...body.matchAll(/ role="group" aria-label="([^"]+)"/g)].map(([, name]) => name)).toEqual(
    ["Tides"],
  );
});

it("calls a card that one can press by what stands in it", () => {
  const Cards = drawing({
    Home: screen({
      Card: button.many.column({ Icon: picture, Name: title, About: text }),
      Close: button.row({ Cross: picture }),
      Open: row.many({ Icon: picture, Says: text, Online: picture }),
    }),
  });
  const page = (name: string): Readonly<Record<string, string>> =>
    heard(
      fill(Cards, "Home", {
        Card: each([1], () => ({ onPress: nothing, Name: name, About: name })),
        Close: nothing,
        Open: each([1], () => ({ onPress: nothing, Says: name })),
      } as never),
    );
  expect(page("Users")).toMatchObject({
    ...{ Card: "button", Name: "h2", Open: 'div role="button"' },
    // This one is only to look at. But the other one says that somebody is there.
    ...{ Icon: 'div aria-hidden="true"', Online: 'div aria-label="Online" role="img"' },
    // And where nothing else says it, its box does.
    ...{ Close: 'button aria-label="Close"', Cross: 'div aria-label="Cross" role="img"' },
  });
  expect(page("★")).toMatchObject({
    Card: 'button aria-label="Card"',
    Open: 'div aria-label="Open" role="button"',
  });
});

it("calls a dialog by its first title that says something", () => {
  const Ask = drawing({
    Home: screen({
      Go: button("Go"),
      Sure: column.over("Home").at("middle")({ Sign: title("⚠"), What: title, No: button("No") }),
    }),
  });
  const labelIn = (What: string): string | undefined => {
    const values = { Go: nothing, Sure: { No: nothing, What } };
    return /<dialog[^>]* aria-label="([^"]*)"/.exec(
      write(fill(Ask, "Home", values), skin).body,
    )?.[1];
  };
  expect([labelIn("Delete it?"), labelIn("")]).toEqual(["Delete it?", "Sure"]);
});

it("hears words of which some stand out as it hears all others", () => {
  const Plans = drawing({
    Home: screen({
      Go: button("Go"),
      Plan: button.many.column({ Name: title, About: text }),
      Sure: column.over("Home").at("middle")({ What: title, No: button("No") }),
    }),
  });
  const page = fill(Plans, "Home", {
    ...{ Go: nothing, Sure: { No: nothing, What: words("Delete ", bold("plan 7"), "?") } },
    Plan: each([1], () => ({
      onPress: nothing,
      ...{ Name: words("Plan ", bold("7")), About: words("Run ", code("bun dev")) },
    })),
  } as never);
  // A card is called by what stands in it, and there's nothing to say about that. A dialog has a name of its own.
  expect(heard(page)).toMatchObject({ Plan: "button", Name: "h2", About: "span" });
  const { body } = write(page, skin);
  expect(body).toContain('aria-label="Delete plan 7?"');
  expect(body).toContain(">Delete <b>plan 7</b>?</h2>");
  // A sign that code gives is what somebody has written, also when it stands out.
  const Sign = drawing({ Home: screen({ Says: text, Plus: text("+") }) });
  expect(heard(fill(Sign, "Home", { Says: bold("👍") }))).toMatchObject({
    ...{ Says: "p", Plus: 'p aria-hidden="true"' },
  });
});
