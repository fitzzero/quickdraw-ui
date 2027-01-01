// A color out of a palette is another one by day and at night, and `dress` takes the right one everywhere.
import { expect, it } from "vitest";
import { button, column, drawing, field, row, screen, text } from "#draw/index";
import { type Cell, prepare } from "#engine/page";
import { asLook, dress, withFar } from "#flesh/dress";
import { palette } from "#flesh/palette";
import { bones } from "#skin/bones";
import { contrast } from "#skin/fixture";
import { inked } from "#skin/ink";
import { INKS } from "#skin/inks";
import { type Full, inDark, inLight, type Paper, type Skin, withoutNames } from "#skin/skin";

const Page = drawing({
  Home: screen({
    Head: row({ Save: button("Save") }),
    Card: column.many({ Name: text }),
    Note: text("Hello"),
    Find: field("Find a chat"),
  }),
});
const { page, ink, brand, one, dusk } = palette({
  page: [0xfafafaff, 0x101010ff],
  ink: [0x222222ff, 0xeeeeeeff],
  brand: [0x2155c4ff, 0x3a6fe0ff],
  one: 0x123456ff,
  dusk: [0x11111180, 0x22222280],
});
const PLAIN = {
  ...{ name: "x", words: { font: "none", size: 15, weight: 400, line: 22 }, kinds: {} },
  behind: { fill: page },
  paper: { ink, hint: ink, ring: brand, mark: brand.at(25), shadow: 0x000000ff },
};
const ONE_SIDE = {
  ...{ ...PLAIN, behind: { fill: one } },
  paper: { ink: one, hint: one, ring: one, mark: one, shadow: one },
};
const find = (skin: Skin, name: string): Full => {
  const all = prepare(Page, "Home", skin).cells.flatMap((cell) => [
    cell,
    ...(cell.rows?.cells ?? []),
  ]);
  return (all.find(({ box, rows }) => box.name === name && !rows) as Cell).look;
};

it("makes other colors out of one, on both sides", () => {
  expect([brand.day, brand.night]).toEqual([0x2155c4ff, 0x3a6fe0ff]);
  expect([one.day, one.night]).toEqual([0x123456ff, 0x123456ff]);
  expect(brand.at(25).day).toBe(0x2155c440);
  expect(page.mix(ink, 50).night).toBe(0x7f7f7fff);
  expect(page.mix(0xffffffff, 50).night).toBe(0x888888ff);
  expect([brand.darker(100).day, brand.lighter(100).day]).toEqual([0x000000ff, 0xffffffff]);
  // A quarter of a half.
  expect(dusk.at(25).night).toBe(0x22222220);
});
it("has no share beyond all of a color, or below nothing", () => {
  expect([brand.at(140).day, brand.at(-20).day]).toEqual([0x2155c4ff, 0x2155c400]);
  expect([page.mix(ink, 140).night, page.mix(ink, -20).night]).toEqual([ink.night, page.night]);
});
it("has an ink for each color that one can read on it", () => {
  const inks = new Set<number>();
  for (let color = 0x000000ff; color < 0xffffffff; color += 0x01070d00) {
    const { on } = palette({ color }).color;
    inks.add(on.day);
    expect(contrast(on.day, color)).toBeGreaterThanOrEqual(4.5);
  }
  expect([...inks].sort((a, b) => a - b)).toEqual([0x000000ff, 0xffffffff]);
});
it("shows nothing but its two numbers to whoever goes through a look", () => {
  // What one can read on a color is a color as well, and so on. With that in it, this would never end.
  expect(JSON.stringify({ brand })).toBe('{"brand":{"day":559269119,"night":980410623}}');
  expect({ brand }).toEqual({ brand: palette({ again: [0x2155c4ff, 0x3a6fe0ff] }).again });
});

it("gives a look both sides, without a word about the dark", () => {
  const hover = { fill: brand.darker(12) };
  const marks = { bold: { ink: brand }, link: { ink: page, hover: { ink: brand } } };
  const skin = dress(Page, {
    ...{ ...PLAIN, marks },
    kinds: { button: { fill: { from: brand, to: page }, ink: brand.on, hover, marks } },
    many: { fill: brand },
    boxes: { Note: { ink: brand } },
  });
  const [day, night] = [inLight(skin), inDark(skin)];
  expect(find(day, "Save").states?.rest.fill).toEqual({ from: 0x2155c4ff, to: 0xfafafaff });
  expect(find(night, "Save").states?.rest.fill).toEqual({ from: 0x3a6fe0ff, to: 0x101010ff });
  expect(find(night, "Save").states?.hover?.fill).toBe(0x3362c5ff);
  const link = { ink: 0x101010ff, hover: { ink: 0x3a6fe0ff } };
  expect(find(night, "Save").marks?.all.at(-1)).toEqual({ bold: { ink: 0x3a6fe0ff }, link });
  expect([day.marks?.bold?.ink, night.marks?.bold?.ink]).toEqual([0x2155c4ff, 0x3a6fe0ff]);
  expect([find(day, "Card").fill, find(night, "Card").fill]).toEqual([0x2155c4ff, 0x3a6fe0ff]);
  expect([find(day, "Note").ink, find(night, "Note").ink]).toEqual([0x2155c4ff, 0x3a6fe0ff]);
  expect([night.paper.ground, night.paper.mark]).toEqual([0x101010ff, 0x3a6fe040]);
});
it("has both sides of each state that a box can be in", () => {
  const all = { edge: brand, fill: { from: page, to: brand }, ink };
  const states = { hover: all, press: all, off: all, on: all, wrong: all };
  const skin = dress(Page, { ...PLAIN, kinds: { field: { line: 1, ...states } } });
  for (const side of ["day", "night"] as const) {
    const look = find((side === "day" ? inLight : inDark)(skin), "Find").states;
    const seen = { edge: brand[side], fill: { from: page[side], to: brand[side] }, ink: ink[side] };
    for (const state of ["hover", "press", "off", "on", "wrong"] as const) {
      expect(look?.[state], `${state} by ${side}`).toMatchObject(seen);
    }
  }
});
it("has one side when no color is another one at night", () => {
  expect(dress(Page, ONE_SIDE).dark).toBeUndefined();
  expect(dress(Page, { ...ONE_SIDE, many: { edge: brand } }).dark).toBeDefined();
});
it("knows what a look leaves out about its paper, on each side", () => {
  const shadow = palette({ shadow: [0x22222280, 0x000000ff] }).shadow;
  const look = { ...PLAIN, paper: { ...PLAIN.paper, hint: brand, shadow } };
  const { paper, dark } = dress(Page, look);
  // Below a dialog, it's 40 hundredths of its shadow.
  expect(paper).toMatchObject({ names: 0x2155c4ff, shade: 0x22222233, depths: [0] });
  expect(dark?.paper).toMatchObject({ names: 0x3a6fe0ff, shade: 0x00000066, depths: [0] });
  const { paper: own } = dress(Page, { ...PLAIN, paper: { ...PLAIN.paper, shade: 1, names: 2 } });
  expect(own).toMatchObject({ names: 2, shade: 1 });
});

it("lets the dark have the last word, and say as little as it likes", () => {
  const far = { from: brand, to: brand };
  const skin = dress(Page, {
    ...{ ...PLAIN, behind: { fill: page, dots: { every: 32, size: 1, ink: brand }, far } },
    kinds: { button: { fill: brand, edge: brand, hover: { fill: page, ink: brand } } },
    boxes: { Note: { ink: brand } },
    dark: {
      kinds: { button: { fill: 0xff0000ff, hover: { ink: 0x0000ffff } }, text: { ink: 0xff } },
      paper: { ring: 0x00ff00ff },
    },
  });
  const night = inDark(skin);
  expect(find(night, "Save")).toMatchObject({ fill: 0xff0000ff, edge: 0x3a6fe0ff });
  expect(find(night, "Save").states?.hover).toMatchObject({ fill: 0x101010ff, ink: 0x0000ffff });
  expect(night.paper).toMatchObject({ ring: 0x00ff00ff, ink: 0xeeeeeeff });
  // It says nothing about what the page lies on. So that stays as the pairs say it.
  const lights = { from: 0x3a6fe0ff, to: 0x3a6fe0ff };
  const dots = { every: 32, size: 1, ink: 0x3a6fe0ff };
  expect(night.paper.behind).toEqual({ fill: 0x101010ff, dots, far: lights });
  // What a look says about a single box counts more than what it says about a kind, whoever of the two is the dark.
  expect(find(night, "Note").ink).toBe(0x3a6fe0ff);
  const none = dress(Page, {
    ...{ ...PLAIN, behind: { fill: page, dots: { every: 32, size: 1, ink: brand } } },
    dark: { behind: { dots: 0 } },
  });
  expect(none.dark?.paper.behind?.dots).toEqual({ every: 32, size: 1, ink: 0 });
});
it("begins with both sides of the bones, and whoever says a color says it for both", () => {
  const start = asLook(withoutNames(bones));
  expect("dark" in start).toBe(false);
  // What is no color is as it was, also for whoever reads it.
  expect([start.words, start.kinds.button?.pad]).toEqual([bones.words, bones.kinds.button?.pad]);
  expect(start.kinds.button?.round).toBe(bones.kinds.button?.round);
  const kinds = { ...start.kinds, button: { ...start.kinds.button, fill: brand } };
  const night = inDark(dress(Page, { ...start, kinds }));
  expect(find(night, "Save").fill).toBe(0x3a6fe0ff);
  expect(find(night, "Save").ink).toBe(find(inDark(bones), "Save").ink);
  // As a number, it's the same on both sides.
  const white = dress(Page, { ...start, over: { fill: 0xffffffff } });
  expect([white.over?.fill, white.dark?.over?.fill]).toEqual([0xffffffff, 0xffffffff]);
});
it("has two sides far behind the page, too, also when the look itself has one", () => {
  const far = { from: dusk, to: 1 };
  const [day, night] = [
    { from: 0x11111180, to: 1 },
    { from: 0x22222280, to: 1 },
  ];
  for (const look of [PLAIN, ONE_SIDE]) {
    const { paper, dark } = withFar(dress(Page, look), far);
    expect([paper.behind?.far, dark?.paper.behind?.far]).toEqual([day, night]);
  }
  const still = withFar(dress(Page, ONE_SIDE), { from: 1, to: 2 });
  expect(still.dark).toBeUndefined();
  const all = withFar(dress(Page, { ...ONE_SIDE, many: { pad: 7, fill: one } }), far);
  expect(find(inDark(all), "Card")).toMatchObject({ padY: 7, fill: 0x123456ff });
});
it("takes no box or thing for a color, whatever it's called", () => {
  const things = { day: 1, night: brand, mix: 3 };
  const { paper } = dress(Page, { ...PLAIN, paper: { ...PLAIN.paper, things } });
  expect(paper.things).toEqual({ day: 1, night: 0x2155c4ff, mix: 3 });
});

/** All colors of a box, and those of a page that a look takes over from a skin. */
const colorsOf = (skin: Skin): readonly unknown[] => {
  const { shade, ink: words, hint, ring, mark, names, things, order, sum, alarm } = skin.paper;
  const boxes = ["Save", "Card", "Name", "Note", "Find"].map((name) => {
    const { fill, edge, ink: own, off, on, wrong } = find(skin, name);
    const states = [off, on, wrong].map((state) => [state.fill, state.edge, state.ink]);
    return [fill, edge, own, ...states];
  });
  return [...boxes, shade, words, hint, ring, mark, names, things, order, sum, alarm, skin.marks];
};
const { dark, paper } = bones as Required<Pick<Skin, "dark" | "paper">>;
const more: Partial<Paper> = { order: [1, 2], things: { cat: 3 }, sum: 4, alarm: 5 };
const loud = { fill: 0x111111ff, edge: 0x222222ff, ink: 0x333333ff };
it.each<readonly [name: string, skin: Skin]>([
  ...INKS.map((own) => [`the bones in ${own.name}`, inked(own)] as const),
  [
    "a skin with colors for charts at night",
    { ...bones, dark: { ...dark, paper: { ...paper, ...more } } },
  ],
  ["a skin with colors for charts by day", { ...bones, paper: { ...paper, ...more } }],
  [
    "a skin with loud words at night",
    { ...bones, dark: { ...dark, marks: { bold: { weight: 800 } } } },
  ],
  [
    "a skin that says only at night what is on",
    {
      ...bones,
      dark: { ...dark, kinds: { ...dark.kinds, text: { on: loud }, button: { on: loud } } },
    },
  ],
])("keeps %s as it is, color by color, and what only one side says stays there", (_, skin) => {
  const again = dress(Page, asLook(skin));
  for (const side of [inLight, inDark]) {
    expect(colorsOf(side(again))).toEqual(colorsOf(side(skin)));
  }
});
