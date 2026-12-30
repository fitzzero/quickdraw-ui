// What words look like that stand out: without a word about them, and with what a look says.
import { expect, it } from "vitest";
import {
  bold,
  code,
  type Drawing,
  drawing,
  each,
  fill,
  row,
  screen,
  text,
  title,
  words,
} from "#draw/index";
import type { OwnWords, Stretch } from "#engine/marks";
import { type Cell, prepare } from "#engine/page";
import { asLook, dress } from "#flesh/dress";
import { KIT } from "#marks/kit";
import { bones } from "#skin/bones";
import { faded } from "#skin/mix";
import {
  type Full,
  inDark,
  inLight,
  larger,
  type Marks,
  type Skin,
  withoutNames,
} from "#skin/skin";
import { nightOf } from "#twin/sheets";
import { write } from "#twin/write";
import Office from "../../garden/office";

const Plan = drawing({
  Plan: screen({ Heading: title, Intro: text, Quiet: text, Line: row.many({ Says: text }) }),
});
const MARKS: Marks = {
  bold: { weight: 800, ink: 0x9a3412ff },
  code: { font: "Mono", size: 13, fill: 0x2155c414, round: 5, pad: 4 },
  link: { ink: 0x2155c4ff, under: true, hover: { ink: 0x1b47a6ff, under: false } },
};
const plain = withoutNames(inLight(bones));
const [BOLD, CODE, BOTH] = [{ isBold: true }, { isCode: true }, { isBold: true, isCode: true }].map(
  (one) => ({ says: "x", ...one }),
) as [Stretch, Stretch, Stretch];
const lookOf = (skin: Skin, name: string): Full =>
  (prepare(Plan, "Plan", skin).cells.find(({ box }) => box.name === name) as Cell).look;
/** The rules for all sizes, and then the colors for each side. */
function rulesOf(skin: Skin, drawn: Drawing = Plan): readonly string[] {
  const page = prepare(drawn, drawn.boxes[0]?.name ?? "", skin);
  return KIT.sheets(page, nightOf(page, drawn), (rules) => rules);
}

it("makes bold words bold, and code a bit smaller on a quiet ground, when no look says more", () => {
  const look = lookOf(plain, "Intro");
  const { words: letters, ink } = look;
  expect(KIT.lettersOf(look, { says: "x" }, ink)).toEqual([letters, ink]);
  expect(KIT.lettersOf(look, BOLD, ink)).toEqual([{ ...letters, weight: 700 }, ink]);
  const [own] = KIT.lettersOf(look, CODE, ink);
  expect(own).toMatchObject({ size: letters.size * 0.9, weight: letters.weight, caps: false });
  expect(own.font).toMatch(/monospace$/);
  expect(KIT.patchOf(look, CODE, "code", ink)).toEqual({ fill: faded(ink, 0.08), round: 4 });
  expect(KIT.patchOf(look, BOLD, "b", ink)).toEqual({ fill: 0, round: 0 });
  // In both, each of them has its say.
  expect(KIT.lettersOf(look, BOTH, ink)[0]).toEqual({ ...own, weight: 700 });
});

it("puts a line below a link, in whole pixels, and lets a look say otherwise", () => {
  const look = lookOf(plain, "Intro");
  const { words: letters, ink } = look;
  const link: Stretch = { says: "x", to: "/x" };
  // It has the letters and the color of the words around it.
  expect(KIT.lettersOf(look, link, ink)).toEqual([letters, ink]);
  expect(KIT.patchOf(look, link, "a", ink)).toEqual({ fill: 0, round: 3 });
  expect(KIT.underOf(look, link, ink)).toEqual({ ink, thick: 1, far: 2 });
  expect(KIT.underOf(look, { says: "x" }, ink)).toBeUndefined();
  expect(KIT.underOf(look, { ...BOLD, to: "/x" }, ink)).toEqual({ ink, thick: 1, far: 2 });
  // In a title, and in larger letters, it's as much thicker and further away.
  const Heading = { words: { size: 30, line: 40 } };
  const heading = lookOf({ ...plain, boxes: { "Plan.Heading": Heading } }, "Heading");
  expect(KIT.underOf(heading, link, 0xff)).toEqual({ ink: 0xff, thick: 2, far: 4 });

  const [blue, red, white] = [0x2155c4ff, 0xc42121ff, 0xffffffff];
  const hover = { ink: red, fill: 0xc4212126 };
  const Intro = { marks: { link: { ink: white, hover: { under: false } } } };
  const marks = { link: { ink: blue, hover }, bold: { ink: 0x9a3412ff } };
  const skin: Skin = { ...plain, marks, boxes: { "Plan.Intro": Intro } };
  const [quiet, intro] = [lookOf(skin, "Quiet"), lookOf(skin, "Intro")];
  expect(KIT.lettersOf(quiet, link, ink)[1]).toBe(blue);
  expect(KIT.lettersOf(quiet, link, ink, true)[1]).toBe(red);
  expect(KIT.patchOf(quiet, link, "a", ink, true).fill).toBe(hover.fill);
  // Its line has its own color, also below some bold words in it. And code in it has a ground of that color.
  const both: Stretch = { ...BOTH, to: "/x" };
  expect(KIT.lettersOf(quiet, both, ink)[1]).toBe(0x9a3412ff);
  expect(KIT.underOf(quiet, both, ink)?.ink).toBe(blue);
  expect(KIT.patchOf(quiet, { ...CODE, to: "/x" }, "code", ink).fill).toBe(faded(blue, 0.08));
  // What a box says counts more, and all else is as on the page.
  expect(KIT.lettersOf(intro, link, ink)[1]).toBe(white);
  expect(KIT.underOf(intro, link, ink)?.ink).toBe(white);
  expect(KIT.lettersOf(intro, link, ink, true)[1]).toBe(red);
  expect(KIT.underOf(intro, link, ink, true)).toBeUndefined();
});

it("writes the same about links for a browser, and what is different below a hand", () => {
  const Intro = { marks: { link: { hover: { under: false } } } };
  const link = { ink: 0x2155c4ff, under: true, hover: { ink: 0xc42121ff } };
  const Quiet = { marks: { link: { under: false } } };
  const boxes = { "Plan.Intro": Intro, "Plan.Quiet": Quiet };
  const skin: Skin = { ...plain, marks: { link }, boxes };
  const { cells } = prepare(Plan, "Plan", skin);
  const [, , intro = "", quiet = ""] = cells.map(({ id }) => `.b${id} a`);
  const [sizes = "", colors = ""] = rulesOf(skin);
  const LINE = "text-decoration-line:underline";
  const lines =
    "text-decoration-thickness:1px;text-underline-offset:2px;text-decoration-skip-ink:none";
  expect(sizes).toContain(`{border-radius:3px;${LINE};${lines}}`);
  expect(sizes).toContain(`${quiet}{border-radius:3px;${lines}}`);
  // On paper, nobody sees which grey is a color.
  expect(sizes).toContain(`@media print{${quiet}{${LINE}!important}}`);
  expect(colors).toMatch(/^(\.b\d+ a,?)+\{color:#2155c4ff\}/);
  const lit = "{color:#c42121ff;text-decoration-line:none}";
  expect(colors).toMatch(/@media \(hover:hover\)\{[^@]*:hover\{color:#c42121ff\}/);
  expect(colors).toContain(`${intro}:hover${lit}`);
  expect(colors).toContain(`${intro}:active${lit}`);
  expect(colors).toMatch(/forced-colors:active\)\{[^@]* a\{color:LinkText!important;/);
  // Without a word about them, there is nothing to say about a hand.
  expect(rulesOf(plain).join("\n")).not.toMatch(/:hover|:active\{|print/);
});

it("never makes bold words thinner than those around them", () => {
  const skin: Skin = { ...plain, kinds: { ...plain.kinds, title: { words: { weight: 900 } } } };
  const look = lookOf(skin, "Heading");
  expect(KIT.lettersOf(look, BOLD, look.ink)[0].weight).toBe(900);
});

it("follows a look, and what a box says about itself counts more", () => {
  const Intro = { ink: 0xffffffff, marks: { bold: { ink: 0xffd9a0ff }, code: { pad: 2 } } };
  const skin: Skin = { ...plain, marks: MARKS, boxes: { "Plan.Intro": Intro } };
  const [quiet, intro] = [lookOf(skin, "Quiet"), lookOf(skin, "Intro")];
  expect(KIT.lettersOf(quiet, BOLD, quiet.ink)[1]).toBe(0x9a3412ff);
  expect(KIT.lettersOf(intro, BOLD, intro.ink)).toEqual([
    { ...intro.words, weight: 800 },
    0xffd9a0ff,
  ]);
  expect(KIT.patchOf(intro, BOTH, "code", intro.ink)).toEqual({ fill: 0x2155c414, round: 5 });
  // Without a fill, what lies behind code follows the color of its words.
  const bare: Skin = { ...skin, marks: { bold: { ink: 0x9a3412ff } } };
  const look = lookOf(bare, "Quiet");
  expect(KIT.patchOf(look, BOTH, "code", look.ink).fill).toBe(faded(0x9a3412ff, 0.08));
});

it("counts a size beside the letters of the page, so code is as much larger in a title", () => {
  const Heading = { words: { size: 30, line: 40 } };
  const skin: Skin = { ...plain, marks: MARKS, boxes: { "Plan.Heading": Heading } };
  const [intro, heading] = [lookOf(skin, "Intro"), lookOf(skin, "Heading")];
  expect(KIT.lettersOf(intro, CODE, 0)[0].size).toBeCloseTo(13, 9);
  expect(KIT.lettersOf(heading, CODE, 0)[0].size).toBeCloseTo((13 / intro.words.size) * 30, 9);
  // And when somebody has set larger letters, it grows with all others.
  const twice = larger(skin, 2);
  expect(KIT.lettersOf(lookOf(twice, "Intro"), CODE, 0)[0].size).toBeCloseTo(26, 9);
  for (const [sizes = ""] of [rulesOf(skin), rulesOf(twice)]) {
    expect(sizes.match(/font-size:[^;}]+/g)).toEqual(["font-size:0.866667em"]);
  }
});

it("writes each rule once, only for boxes whose words one reads", () => {
  const Mixed = drawing({
    Mixed: screen({ One: text, Two: text, Name: title, Open: text.many, Bar: row({ End: text }) }),
  });
  const skin = { ...plain, marks: MARKS };
  const [sheet = "", colors, ...others] = rulesOf(skin, Mixed);
  const { cells } = prepare(Mixed, "Mixed", skin);
  // Only the title has other letters around them, and its bold words are no bolder than those.
  expect(sheet.match(/font-weight:800/g)).toHaveLength(1);
  expect(sheet.match(/font-family:Mono/g)).toHaveLength(1);
  const [page, one] = [cells[0], cells[1]] as [Cell, Cell];
  expect(sheet).toContain(`.b${one.id} code`);
  expect(sheet).not.toContain(`.b${page.id} `);
  expect(others).toEqual([]);
  expect(colors).toMatch(/ b\{color:#9a3412ff\}\n.* code\{background:#2155c414\}/);
  // In a theme of somebody's own, there is an outline around what lies on something.
  const [, edges = ""] = colors?.split("@media (forced-colors:active)") ?? [];
  expect([edges.includes(" code"), edges.includes(" b")]).toEqual([true, false]);
});

const page = (more: object): ReturnType<typeof fill> =>
  fill(Plan, "Plan", {
    ...{ Heading: "Plan 7", Intro: "Nothing stands out", Quiet: "" },
    ...{ Line: each([1], () => ({ Says: "Here neither" })), ...more },
  });
it("writes rules for them only when some of the words stand out, on the page or in a row", () => {
  const without = write(page({}), bones);
  const inRow = write(page({ Line: each([1], () => ({ Says: code("bun dev") })) }), bones);
  const inText = write(page({ Intro: words("It's ", bold("ready")) }), bones);
  expect(without.head).not.toMatch(/ (b|code)[{,]/);
  for (const { head, body, sheets } of [inRow, inText]) {
    expect(head.startsWith(without.head)).toBe(true);
    // Their sizes, and their colors by day and at night.
    expect(sheets.slice(without.sheets.length).map(({ when }) => when)).toEqual([
      undefined,
      "day",
      "night",
    ]);
    // Each `a` of a page ends its lines by itself. In a text, that would be one opinion too many.
    expect(head).toContain(".qd :is(b,code,a:not([class^=b])){line-height:0;white-space:inherit;");
    expect(body).toMatch(/<code translate="no">bun dev<\/code>|It's <b>ready<\/b>/);
  }
});

it("goes through a look by day and at night, where only its colors are others", () => {
  const night = {
    ...{ bold: { ink: 0xffb48aff }, code: { fill: 0x5b8bf433 } },
    link: { ink: 0x9ec3ffff, hover: { ink: 0xffffffff } },
  };
  const own = { bold: { ink: 0x111111ff } };
  const { paper } = asLook(bones);
  const look = dress(Plan, {
    ...{ name: "Loud", words: bones.words, marks: MARKS, kinds: {}, behind: { fill: 0xffffffff } },
    paper,
    boxes: { Intro: { marks: own } },
    dark: {
      ...{ paper, behind: { fill: 0x000000ff }, marks: night },
      boxes: { Heading: { marks: { code: { ink: 0x222222ff } } } },
    },
  });
  const [day, dark] = [inLight(look), inDark(look)];
  expect(lookOf(day, "Quiet").marks?.all).toEqual([MARKS]);
  expect(lookOf(dark, "Quiet").marks?.all).toEqual([
    {
      ...{ bold: { ...MARKS.bold, ...night.bold }, code: { ...MARKS.code, ...night.code } },
      // What the light says about a hand on it that is no color stays as it is.
      link: { ...night.link, under: true, hover: { under: false, ink: 0xffffffff } },
    },
  ]);
  // What a box says by day also counts at night, as all of its other colors do.
  expect(lookOf(day, "Intro").marks?.all.at(-1)).toEqual(own);
  expect(lookOf(dark, "Intro").marks?.all.at(-1)).toEqual(own);
  expect(lookOf(dark, "Heading").marks?.all.at(-1)).toEqual({ code: { ink: 0x222222ff } });
  // Nothing moves when the light changes.
  expect(rulesOf(dark)[0]).toBe(rulesOf(day)[0]);
  expect(rulesOf(look).slice(1)).toEqual([rulesOf(day)[1], rulesOf(dark)[1]]);
});

it("has a look that says nothing about them, and words stand out all the same", () => {
  const { marks } = Office;
  const { stretches } = bold("x") as OwnWords;
  expect(marks).toBeUndefined();
  expect(stretches).toHaveLength(1);
});
