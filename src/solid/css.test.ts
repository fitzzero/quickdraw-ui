// What a browser knows of the sides of things. The page that it draws by itself has none.
import { expect, it } from "vitest";
import {
  button,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  screen,
  text,
  toggle,
} from "#draw/index";
import { prepare } from "#engine/page";
import { asLook, dress as dressFlat } from "#flesh/dress";
import { bones } from "#skin/bones";
import type { Skin, WholeLook } from "#skin/skin";
import { dress } from "#solid/dress";
import { colors, hands, sizes } from "#twin/css";

const Page = drawing({
  Home: screen({
    Save: button("Save"),
    Trips: link("Trips"),
    Loud: toggle("Loud"),
    Find: field("Find"),
    Face: picture.wide(40).high(40).to("Home"),
    Card: column({ Name: text("Ada") }),
    Shelf: row.to("Home").scrolls({ Book: text("A book") }),
    List: column.scrolls({ Chat: row.many({ About: text }) }),
  }),
});
const { paper, words } = asLook(bones);
const THICK = { thick: 5, hover: { rises: 4, leans: 3 } } as const;
const LOOK = {
  ...{ name: "x", words, paper: { ...paper, ring: 0x112233ff, depths: [0] } },
  behind: { fill: 0xff },
  kinds: {
    ...{ button: THICK, link: { hover: { rises: 2 } }, toggle: THICK, field: THICK },
    picture: THICK,
  },
  many: { thick: 6 },
  boxes: { Card: THICK, List: THICK, Shelf: THICK },
} as const satisfies WholeLook;
const pageOf = (skin: Skin): ReturnType<typeof prepare> => prepare(Page, "Home", skin);
const page = pageOf(dress(Page, LOOK));
/** A row has the name of its list, and comes after that. */
const idOf = (name: string): number =>
  [...page.cells, ...page.cells.flatMap(({ rows }) => rows?.cells ?? [])]
    .filter(({ box }) => box.name === name)
    .at(-1)?.id ?? -1;
/** All rules about the side of this box. They only hold while there's a picture below the page. */
const sidesOf = (sheet: string, name: string): readonly string[] => {
  const isIts = new RegExp(`canvas.* \\.b${idOf(name)}\\b`);
  return sheet.split("}").filter((rule) => isIts.test(rule));
};

it("makes the side a part of whatever can be pressed, and lets the ring go around both", () => {
  const always = hands(page);
  const save = sidesOf(always, "Save").join("\n");
  expect(save).toContain(`.qd>canvas:not([hidden])~.b0 .b${idOf("Save")}{contain:layout`);
  expect(save).toMatch(/::after\{content:"";[^}]*inset:0 0 -5px/);
  expect(save).toMatch(/:focus-visible::after\{outline:inherit;outline-color:#112233/);
  // The place that it has at rest belongs to it as well, wherever it is. That counts from the middle of its face.
  expect(save).toMatch(/::before\{content:"";[^}]*inset:0 0 -5px;[^}]*transform:var\(--qd-back\)/);
  expect(save).toContain("transform-origin:50% calc(50% - 2.5px)");
  // One without a side keeps its own ring.
  const trips = sidesOf(always, "Trips");
  expect(trips).toHaveLength(2);
  expect(trips[1]).toContain("inset:0 0 0px");
  // A row only is a thing when code lets somebody press it. And this one never comes.
  const chat = sidesOf(always, "Chat");
  expect(chat).toHaveLength(4);
  expect(chat.every((rule) => rule.includes("[data-press]"))).toBe(true);
  const { id: list } = page.cells.find(({ rows }) => rows !== undefined) ?? {};
  expect(always).not.toContain(` .b${list}[`);
});

it("takes the place of what a picture or a box that scrolls has there, because one doesn't see that now", () => {
  for (const name of ["Face", "Shelf"]) {
    const its = sidesOf(hands(page), name).join("\n");
    expect(its, name).toMatch(/\[data-press\]::after\{content:"";[^}]*pointer-events:inherit/);
    expect(its, name).toMatch(/\[data-press\]::before\{content:"";[^}]*align-self:auto/);
  }
});

it("says nothing about what can't be pressed as a whole", () => {
  for (const name of ["Loud", "Find", "Card", "List", "Home"]) {
    expect(sidesOf(hands(page), name), name).toEqual([]);
  }
});

it("changes neither the sizes nor the colors of a page, and a flat look has nothing of it", () => {
  const flat = pageOf(dressFlat(Page, { ...LOOK, kinds: {}, many: {}, boxes: {} }));
  expect(sizes(page)).toBe(sizes(flat));
  expect(hands(flat)).not.toContain("canvas");
  expect(colors(page)).not.toContain("canvas");
});
