import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import type { Tree } from "#bones/tree";
import {
  button,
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
  text,
  title,
  toggle,
} from "#draw/index";
import { type Cells, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { asLook, dress } from "#flesh/dress";
import { inDark, inLight, type Skin } from "#skin/skin";
import { css } from "#twin/color";
import { choices, type Picked, sample } from "#twin/sample";
import { sketch } from "#sketch/sketch";
import { write } from "#twin/write";

const bodyOf = (filled: Filled): string => write(filled, bones).body;
/** What one box became: its element, up to the end of its first tag. */
const tagOf = (body: string, says: string): string =>
  body.split("<").find((tag) => tag.includes(says)) ?? "";

const files = await Promise.all(
  readdirSync("drawings").map(async (file) => {
    const { default: found } = (await import(`../../drawings/${file.replace(".ts", "")}.ts`)) as {
      default: Drawing;
    };
    return [file, found] as const;
  }),
);
/** Every screen of the drawings: at first sight, and with all that can be on it. */
const pages = files.flatMap(([file, found]) =>
  found.boxes
    .filter(({ kind }) => kind === "screen")
    .flatMap(({ name }) => {
      const all = choices(found, name);
      const picked: Picked = Object.fromEntries(
        all.map(({ key, states }) => [key, states ?? true]),
      );
      return [
        [`${file}, ${name}`, found, name, {}],
        [`${file}, ${name} with everything`, found, name, picked],
      ] as const;
    }),
);
const countOf = ({ cells }: Cells): number =>
  cells.reduce((count, { rows }) => count + 1 + (rows ? countOf(rows) : 0), 0);

it.each(pages)("writes a sound page without any script: %s", (_, found, name, picked) => {
  const { head, body } = write(
    { drawing: found, screen: name, values: sample(found, name, picked) },
    bones,
  );
  expect(`${head}${body}`).not.toMatch(/<script|\son\w+=|javascript:/i);
  // Every element that opens also closes, in the right order.
  const open: string[] = [];
  for (const [, slash, tag = ""] of body.matchAll(/<(\/?)([a-z][a-z0-9]*)/g)) {
    if (slash) {
      expect(open.pop()).toBe(tag);
    } else if (tag !== "input") {
      open.push(tag);
    }
  }
  expect(open).toEqual([]);
  // Every box has its element. With everything on the page, that's true for the rows as well.
  const classes = new Set([...body.matchAll(/class="(b\d+)"/g)].map(([, one]) => one));
  const page = prepare(found as Tree, name, bones);
  expect(classes.size).toBeGreaterThanOrEqual(page.cells.length);
  expect(classes.size).toBeLessThanOrEqual(countOf(page));
});

const chats = drawing({
  Chats: screen({
    Title: title("Your chats"),
    Path: link,
    List: column.rest.scrolls({
      Chat: row.many.high(72)({ Name: text.rest, Online: picture.onlyIn("online") }),
      Hint: text("No chats yet.").at("middle").onlyIn("empty"),
    }),
    Draft: field("Write a message"),
    Dark: toggle("Dark"),
    Ask: column.over("Chats").at("middle")({
      Question: title,
      Yes: button("Yes"),
    }),
  }),
});
const nothing = (): void => undefined;
const said = (more: object = {}): Filled =>
  fill(chats, "Chats", {
    Path: { to: "/chats", says: "Chats" },
    List: null,
    Chat: each([1], () => ({ is: null, Name: "Ada" })),
    Draft: { value: "", onType: nothing },
    Dark: { on: true, onToggle: nothing },
    Ask: null,
    ...more,
  });

it("uses the elements that a browser and a screen reader know", () => {
  const body = bodyOf(said());
  expect(tagOf(body, "Your chats")).toMatch(/^h1 /);
  expect(tagOf(body, "/chats")).toMatch(/^a .*href="\/chats"/);
  expect(tagOf(body, "Dark")).toMatch(/^button .*role="switch" aria-checked="true"/);
  expect(tagOf(body, "Write a message")).toMatch(
    /^input .*placeholder="Write a message" aria-label="Write a message"/,
  );
  expect(tagOf(body, 'role="list"')).toContain('aria-label="Chat"');
  const called = { ...each([1], () => ({ is: null, Name: "Ada" })), says: "Unterhaltungen" };
  expect(tagOf(bodyOf(said({ Chat: called })), 'role="list"')).toContain(
    'aria-label="Unterhaltungen"',
  );
  expect(tagOf(body, 'class="r"')).toContain('role="listitem"');
  // Whether it can take the focus depends on what one can use in it right now, so the player says that.
  expect(tagOf(body, 'class="v"')).toBe('div class="v" role="group" aria-label="List">');
  expect(tagOf(body, "Online")).toMatch(/hidden .*role="img"/);
});

it("says of a switch how it is, also while nobody can turn it", () => {
  const body = bodyOf(said({ Dark: { on: true, onToggle: null } }));
  expect(tagOf(body, "Dark")).toMatch(/^button .*role="switch" aria-checked="true" disabled/);
});

it("hides what isn't there, and opens a dialog only when it is", () => {
  expect(tagOf(bodyOf(said()), "No chats yet.")).toContain(" hidden");
  expect(tagOf(bodyOf(said({ List: "empty" })), "No chats yet.")).not.toContain(" hidden");
  const dialog = 'dialog class="o" tabindex="-1" aria-modal="true"';
  expect(tagOf(bodyOf(said()), 'class="o"')).toBe(`${dialog} aria-label="Ask">`);
  const asked = bodyOf(said({ Ask: { Question: "Sure?", Yes: null } }));
  // Its first title is its name. The page's own title stays the only one of its rank.
  expect(tagOf(asked, 'class="o"')).toBe(`${dialog} aria-label="Sure?" open>`);
  expect(tagOf(asked, ">Sure?")).toMatch(/^h2 /);
  expect(tagOf(asked, ">Yes")).toContain(" disabled");
});

it("makes a button of whatever can be pressed, for whoever can't see it", () => {
  const Press = drawing({
    Home: screen({
      Row: row.many({ Name: text }),
      Card: row.many({ Title: text, Drop: button("Drop") }),
      Logo: picture.to("Menu", "opens"),
      Menu: text("Menu"),
    }),
  });
  const page = (onPress: (() => void) | null): string =>
    bodyOf(
      fill(Press, "Home", {
        Row: each(["Ada"], (Name) => ({ Name, onPress })),
        Card: each([1], () => ({ Title: "One", Drop: nothing, onPress })),
        Logo: onPress,
      }),
    );
  const body = page(nothing);
  const tagOfBox = (name: string): string => {
    const { cells } = prepare(Press, "Home", bones);
    const cell = cells.find((one) => one.box.name === name);
    return tagOf(body, `"b${cell?.rows?.cells[0]?.id ?? cell?.id}"`);
  };
  // Tab goes to one row of a list, and the player says which.
  expect(tagOfBox("Row")).toMatch(/ role="button" tabindex="-1" data-press>$/);
  // Nobody would find the button in it if the card were one, too.
  expect(tagOfBox("Card")).toMatch(/ tabindex="-1" data-press>$/);
  expect(tagOfBox("Card")).not.toContain("role=");
  expect(tagOfBox("Logo")).toMatch(/ aria-label="Logo" role="button" tabindex="0" data-press>$/);
  // When nothing can be pressed right now, there is nothing to find.
  expect(page(null)).not.toMatch(/data-press|role="button"|tabindex="-?\d" data/);
});

it("gives a name to whatever has no words, because not everybody can see it", () => {
  const body = bodyOf(said({ Path: { to: "/", says: "" }, Dark: { on: true, onToggle: nothing } }));
  expect(tagOf(body, 'href="/"')).toContain('aria-label="Path"');
  expect(tagOf(body, 'role="switch"')).not.toContain("aria-label");
});

it("writes the picture that code gives, with its words for whoever can't see it", () => {
  const Team = drawing({
    Team: screen({
      Face: picture.wide(40).high(40),
      Way: picture.wide(40).high(40).to("Team"),
      Hall: picture.wide(400).high(40),
      Person: row.many({ Photo: picture }),
    }),
  });
  const Person = each([1], () => ({ onPress: nothing, Photo: { src: "/ben.png", says: "Ben" } }));
  const boxesOf = (values: object): readonly string[] =>
    [
      ...bodyOf({
        drawing: Team,
        screen: "Team",
        values: { Way: nothing, Person, ...values },
      }).matchAll(/<div class="b\d+"[^>]*>(?:<img[^>]*>)?(?:<\/div>)?/g),
    ].map(([box]) => box.replace(/ class="b\d+"/, ""));
  const src = "/ada.png?a&b";
  const says = 'Ada "Countess"';
  const image = 'crossorigin="anonymous"';
  expect(boxesOf({ Face: { src, says } }).slice(0, 2)).toEqual([
    `<div data-letter="A"><img alt="Ada &quot;Countess&quot;" ${image} src="/ada.png?a&amp;b"></div>`,
    '<div data-middle="Way" aria-label="Way" role="button" tabindex="0" data-press></div>',
  ]);
  // Nobody hears of one that says nothing.
  expect(boxesOf({ Face: { src, says: "", fit: "whole" } })[0]).toBe(
    `<div><img alt ${image} data-fit="whole" src="/ada.png?a&amp;b"></div>`,
  );
  expect(boxesOf({ Face: { src: null, says: "" } })[0]).toBe("<div></div>");
  // Its letter is only there for the eye, as beside a name. And one with words can also have none.
  expect(boxesOf({ Face: { src, letter: "Ada" } })[0]).toBe(
    `<div data-letter="A"><img alt ${image} src="/ada.png?a&amp;b"></div>`,
  );
  expect(boxesOf({ Face: { src: null, letter: "Ada" } })[0]).toBe('<div data-letter="A"></div>');
  expect(boxesOf({ Face: { src, says: "Lamps", letter: "" } })[0]).toBe(
    `<div><img alt="Lamps" ${image} src="/ada.png?a&amp;b"></div>`,
  );
  // Without an address, the letter is the picture.
  expect(boxesOf({ Face: { src: null, says } })[0]).toBe(
    '<div data-letter="A" aria-label="Ada &quot;Countess&quot;" role="img"></div>',
  );
  expect(boxesOf({})[0]).toBe('<div data-middle="Face" aria-label="Face" role="img"></div>');
  // One that can be pressed is a button, and that always has a name.
  const press = { onPress: nothing, src };
  expect(boxesOf({ Way: { ...press, says } })[1]).toMatch(
    /^<div data-letter="A" aria-label="Ada &quot;Countess&quot;" role="button" tabindex="0" data-press><img /,
  );
  expect(boxesOf({ Way: { ...press, says: "" } })[1]).toMatch(
    /^<div aria-label="Way" role="button" /,
  );
  // This one is too large, so it's its letter.
  expect(boxesOf({ Hall: { src, says: "Hall" } })[2]).toBe(
    '<div data-letter="H" aria-label="Hall" role="img"></div>',
  );
  expect(boxesOf({}).at(-1)).toBe(
    `<div data-letter="B"><img alt="Ben" ${image} src="/ben.png"></div>`,
  );
});

it("says at a face whether the menu that it opens is open, as at any other button", () => {
  const Home = drawing({
    Home: screen({
      Me: picture.wide(36).high(36).to("Menu", "opens"),
      Menu: column.over("Home").below("Me")({ Out: button("Sign out") }),
    }),
  });
  const Me = { onPress: nothing, src: "/ada.png", says: "Ada" };
  const tagWith = (Menu: object | null): string =>
    tagOf(bodyOf({ drawing: Home, screen: "Home", values: { Me, Menu } }), "data-letter");
  expect(tagWith(null)).toMatch(/aria-label="Ada" role="button" aria-expanded="false"/);
  expect(tagWith({ Out: nothing })).toMatch(/aria-expanded="true" aria-controls="qd-\d+"/);
});

it("tells the keyboard of a phone when Enter does something", () => {
  const Draft = { value: "", onType: nothing };
  expect(tagOf(bodyOf(said({ Draft })), "Write")).not.toContain("enterkeyhint");
  const body = bodyOf(said({ Draft: { ...Draft, onEnter: nothing } }));
  expect(tagOf(body, "Write")).toContain('enterkeyhint="go"');
});

it("writes a text in a row so that two copied rows are two lines", () => {
  // Between two paragraphs, a browser leaves an empty line.
  expect(tagOf(bodyOf(said()), ">Ada")).toMatch(/^span /);
  expect(tagOf(bodyOf(said({ List: "empty" })), "No chats yet.")).toMatch(/^p /);
});

it("lets nobody write HTML through words", () => {
  const evil = `"><img src=x onerror=alert(1)>`;
  const body = bodyOf(
    said({
      Chat: each([1], () => ({ is: null, Name: evil })),
      Draft: { value: evil, onType: nothing, says: evil },
    }),
  );
  expect(body).not.toContain("<img");
  expect(body).toContain("&quot;&gt;&lt;img src=x onerror=alert(1)&gt;");
});

it.each([
  ["/chats", true],
  ["https://example.com/a?b=1&c=2", true],
  ["mailto:ada@example.com", true],
  ["#top", true],
  ["/a:b", true],
  ["javascript:alert(1)", false],
  [" JavaScript:alert(1)", false],
  ["java\nscript:alert(1)", false],
  ["data:text/html,<b>", false],
])("knows where a link may lead: %s", (to, isFine) => {
  expect(tagOf(bodyOf(said({ Path: { to, says: "Go" } })), ">Go").includes("href=")).toBe(isFine);
});

it("keeps what sits in the middle in its place, also while it isn't there", () => {
  const spacer = '<i class="s"></i>';
  for (const List of [null, "empty"]) {
    const hint = bodyOf(said({ List })).split(spacer);
    expect(hint).toHaveLength(3);
    expect(hint[1]).toContain("No chats yet.");
  }
});

it("writes no more rows than a screen can show", () => {
  const items = Array.from({ length: 500 }, (_, id) => id);
  const body = bodyOf(
    said({ Chat: each(items, (id: number) => ({ is: null, Name: `No. ${id}` })) }),
  );
  expect(body.match(/role="listitem"/g)).toHaveLength(24);
  // The others are room, 72 high and with a gap of 10 before each. So a scroll bar is right at once.
  expect(tagOf(body, 'role="list"')).toContain(`style="padding-bottom:${476 * 82}px"`);
  expect(tagOf(body, 'aria-posinset="24"')).toContain(
    'role="listitem" aria-posinset="24" aria-setsize="500"',
  );
  // A list of 200 has all of its rows as soon as the page runs. Then a browser counts them by itself.
  const short = bodyOf(
    said({ Chat: each(items.slice(300), (id: number) => ({ is: null, Name: `No. ${id}` })) }),
  );
  expect(short.match(/role="listitem"/g)).toHaveLength(24);
  expect(short).not.toMatch(/aria-(posinset|setsize)|style=/);
});

it("writes the last rows where a page opens at the end of its list", () => {
  const log = drawing({
    Log: screen.high(400)({
      Even: column.rest.scrollsFromTheEnd({ Line: row.many.high(20)({ Says: text }) }),
      Odd: column.rest.scrollsFromTheEnd({ Note: text.many }),
    }),
  });
  const pageWith = (count: number): string => {
    const items = Array.from({ length: count }, (_, id) => id);
    const Line = each(items, (id: number) => ({ Says: `Line ${id}` }));
    return bodyOf(fill(log, "Log", { Line, Note: each(items, (id: number) => `Note ${id}`) }));
  };
  const all = pageWith(500);
  expect(all.match(/(Line|Note) \d+/g)).toEqual(
    ["Line", "Note"].flatMap((name) => Array.from({ length: 24 }, (_, k) => `${name} ${476 + k}`)),
  );
  // Where all are equally high, the others are room before those. All the player has to know is which ones they are.
  expect(tagOf(all, 'aria-posinset="477"')).toContain(`style="margin-top:${476 * 30}px"`);
  expect(all).not.toContain("padding-bottom");
  // A few are all there.
  expect(pageWith(3).match(/Note \d/g)).toEqual(["Note 0", "Note 1", "Note 2"]);
});

it("follows the device when the skin knows the dark", () => {
  const { head: both, sheets } = write(said(), bones);
  expect(both.match(/<style[^>]*>/g)).toEqual([
    "<style data-qd>",
    '<style data-qd media="not all and (prefers-color-scheme:dark)">',
    '<style data-qd media="(prefers-color-scheme:dark)">',
    '<style data-qd data-colors media="not all and (prefers-color-scheme:dark)">',
    '<style data-qd data-colors media="(prefers-color-scheme:dark)">',
  ]);
  // As data, they're the same ones in the same order.
  expect(sheets.map(({ rules: _rules, ...about }) => about)).toEqual([
    ...[{}, { when: "day" }, { when: "night" }],
    ...[
      { when: "day", isColors: true },
      { when: "night", isColors: true },
    ],
  ]);
  const inside = [...both.matchAll(/<style[^>]*>\n([^]*?)\n<\/style>/g)].map(([, rules]) => rules);
  expect(sheets.map(({ rules }) => rules)).toEqual(inside);
  const light = write(said(), inLight(bones));
  expect(light.head.match(/<style[^>]*>/g)).toEqual([
    "<style data-qd>",
    "<style data-qd>",
    "<style data-qd data-colors>",
  ]);
  expect(light.sheets.map(({ when }) => when)).toEqual([undefined, undefined, undefined]);
});

it("shows what code draws before any code of the page has come, by day and by night", () => {
  const Meters = drawing({
    Home: screen({
      Barrel: row.many({ Name: text, Level: picture.wide(80).high(10) }),
      Sky: picture,
    }),
  });
  const meter = (says: string) =>
    sketch(says, (pen, { wide, high, paper }) =>
      pen.beam([0, high / 2], [wide, high / 2], { ink: paper.ink }),
    );
  const values = {
    Barrel: each(["Gate", "Shed"], (id) => ({ Name: id, Level: meter(`${id}, 40 % full`) })),
    Sky: meter(""),
  };
  const behind = sketch("", (pen, { wide, high }) =>
    pen.beam([wide / 2, high / 2], [wide / 2, high / 2], { ink: 0xff0000ff, thick: 0, glow: 90 }),
  );
  const page = fill(Meters, "Home", values, { behind });
  const { head, body } = write(page, bones);
  // A screen reader hears its words, and nothing at all when it has none.
  expect(tagOf(body, "Gate, 40 % full")).toContain('role="img"');
  expect(body.match(/data-picture="there"/g)).toHaveLength(3);
  expect(body.match(/role="img"/g)).toHaveLength(2);
  // It's as large as the drawing says, or else it stretches.
  expect(body.match(/viewBox="0 0 80 10"/g)).toHaveLength(4);
  expect(body.match(/viewBox="0 0 100 100"/g)).toHaveLength(2);
  const inks = [inLight(bones), inDark(bones)].map(({ paper }) => css(paper.ink));
  const [day, night] = [body.split("by-day").length - 1, body.split("by-night").length - 1];
  expect([day, night]).toEqual([4, 4]);
  expect(inks.map((ink) => body.split(`stroke="${ink}"`).length - 1)).toEqual([3, 3]);
  expect(head).toContain(".by-night{display:none}");
  expect(head).toContain(".by-day{display:none}");
  // Behind the page means below all of its boxes, and above the ground. In the bones, that belongs to the page itself.
  expect(body.match(/--qd-deep:-1/g)).toHaveLength(2);
  expect(tagOf(body, "isolation:isolate")).toContain("main");
  const { screen: own } = bones.kinds;
  const clear: Skin = { ...bones, kinds: { ...bones.kinds, screen: { ...own, fill: 0 } } };
  expect(write(page, clear).body).not.toContain("isolation");
});

it("says of what code draws whether a finger is for it, or goes through it to what is below", () => {
  const Sky = drawing({
    Home: screen({
      ...{ Sun: picture, Moon: picture },
      ...{ Rain: picture.over("Home"), Hail: picture.over("Home"), Fog: picture.over("Home") },
    }),
  });
  const values = {
    Sun: sketch("The sun", () => undefined, { onPoint: () => undefined }),
    Moon: sketch("The moon", () => undefined),
    Rain: sketch("The rain", () => undefined),
    Hail: sketch("The hail", () => undefined, { onPoint: () => undefined }),
    Fog: { says: "The fog", src: "/fog.png" },
  };
  const { body, head } = write(fill(Sky, "Home", values), bones);
  expect(tagOf(body, "The sun")).toContain("data-pointed");
  expect(tagOf(body, "The moon")).not.toContain("data-pointed");
  expect(head).toContain("[data-pointed]){touch-action:pan-y}");
  // All hands go through what lies on top, unless it's an image, or somebody can use it.
  const through = body.match(/<[^>]*data-through[^>]*>/g) ?? [];
  expect([through.length, through[0]]).toEqual([1, expect.stringContaining("The rain")]);
  expect(head).toContain(".o>:not([data-through])");
});

it("carries the files of a look's letters through dress and asLook, and writes @font-face rules ahead of sizes", () => {
  const fonts = { Inter: "/assets/inter-1.woff2", Serif: "/assets/serif-1.otf?v=1" };
  const look = dress(chats, {
    ...asLook(bones),
    words: { ...bones.words, font: "Inter, sans-serif" },
    fonts,
  });
  expect(look.fonts).toEqual(fonts);
  expect(asLook(look).fonts).toEqual(fonts);
  const { head, sheets } = write(said(), look);
  const expectedInter =
    '@font-face{font-family:"Inter";src:url("/assets/inter-1.woff2") format("woff2");font-weight:1 1000;font-display:block}';
  const expectedSerif =
    '@font-face{font-family:"Serif";src:url("/assets/serif-1.otf?v=1") format("opentype");font-weight:1 1000;font-display:block}';
  expect(sheets[0]?.rules.startsWith(`${expectedInter}\n${expectedSerif}\n`)).toBe(true);
  expect(sheets.slice(1).some(({ rules }) => rules.includes("@font-face"))).toBe(false);
  expect(head).toContain(expectedInter);
});
