// What comes out of `dress` is a skin like any other, and the engine reads it like one.
import { expect, it } from "vitest";
import { isSwitch } from "#bones/tree";
import {
  button,
  choice,
  column,
  drawing,
  row,
  same,
  screen,
  text,
  tick,
  toggle,
} from "#draw/index";
import { type Cell, prepare } from "#engine/page";
import { asLook, dress, withFar } from "#flesh/dress";
import { bones } from "#skin/bones";
import {
  type Full,
  inDark,
  inLight,
  type Off,
  type Skin,
  skinWantsOptions,
  type WholeLook,
} from "#skin/skin";
import Settings from "../../drawings/settings";
import Office from "../../garden/office";

const Page = drawing({
  Home: screen({
    Head: row({ Save: button("Save") }),
    Card: column.many({ Name: text }),
  }),
  Phone: screen({ Again: same("Home.Head") }),
});
const { paper, words } = asLook(inLight(bones));
const PLAIN = { name: "x", words, paper: { ...paper, depths: [0] }, behind: { fill: 0x111111ff } };

/** Flat colors and sizes, as the engine asks for them. */
const flatOf = ({ states: _states, reach: _reach, off, on, ...flat }: Full): object => ({
  ...{ ...flat, off: colorsOf(off), on: colorsOf(on) },
});
const colorsOf = ({ fill, edge, ink }: Off): Off => ({ fill, edge, ink });
const looksOf = (skin: Skin): readonly object[] =>
  // For a switch, a look has another word for what is pressed in a skin: see below.
  prepare(Settings, "Settings", skin).cells.map(({ box, look }) =>
    flatOf(isSwitch(box.kind) ? { ...look, pressed: 0 } : look),
  );
/** The boxes of a page, those in its rows too. */
const allOf = (skin: Skin, address = "Home"): readonly Cell[] =>
  prepare(Page, address, skin).cells.flatMap((cell) => [cell, ...(cell.rows?.cells ?? [])]);
const find = (cells: readonly Cell[], name: string): Full =>
  (cells.filter(({ box, rows }) => box.name === name && !rows)[0] as Cell).look;

it("keeps the bones as they are when somebody makes a look of them", () => {
  const again = dress(Settings, asLook(bones));
  for (const side of [inLight, inDark]) {
    const [before, after] = [side(bones), side(again)];
    // Only the page itself is another one: it's see-through, because something lies behind it.
    expect(looksOf(after).slice(1)).toEqual(looksOf(before).slice(1));
    expect(after.paper).toMatchObject({ ground: before.paper.ground, ink: before.paper.ink });
  }
});
it("keeps what a skin says about words that stand out, by day and at night", () => {
  const marks = { bold: { weight: 800 }, code: { size: 13, fill: 0x11111111 } };
  const dark = { bold: { weight: 800, ink: 0x222222ff }, code: { size: 13, fill: 0x33333333 } };
  const own = { bold: { ink: 0x444444ff } };
  const skin: Skin = {
    ...{ ...bones, marks, boxes: { Settings: { marks: own } } },
    dark: { ...(bones.dark as NonNullable<Skin["dark"]>), marks: dark },
  };
  const again = dress(Settings, asLook(skin));
  expect([again.marks, again.dark?.marks]).toEqual([marks, dark]);
  expect(inDark(again).boxes?.["Settings"]?.marks).toEqual(own);
});
it("knows that what a skin calls pressed is on for a switch, and not held down", () => {
  const Switch = drawing({ Home: screen({ Mute: toggle("Mute"), Packed: tick("Packed") }) });
  const look = dress(Switch, asLook(bones));
  for (const own of [inLight, inDark]) {
    for (const at of [1, 2]) {
      const [was, now] = [own(bones), own(look)].map(
        (skin) => prepare(Switch, "Home", skin).cells[at]?.look,
      );
      expect(now?.on).toMatchObject({ fill: was?.pressed, edge: was?.edge });
      expect(now?.states?.press).toBeUndefined();
    }
  }
});
it("finds a box by as much of its address as it takes, wherever it's used again", () => {
  const boxes = { Save: { round: 9 }, "Home.Card": { gap: 3 } };
  const skin = dress(Page, { ...PLAIN, kinds: {}, boxes });
  expect(find(allOf(skin), "Save").round).toBe(9);
  expect(find(allOf(skin, "Phone"), "Save").round).toBe(9);
  expect(find(allOf(skin), "Card").gap).toBe(3);
});

it("says where a box isn't, also for whoever has no compiler", () => {
  const boxes: Readonly<Record<string, object>> = { Basket: {} };
  const look: WholeLook = { ...PLAIN, kinds: {}, boxes };
  expect(() => dress(Page, look)).toThrow(/Basket/);
});

it("adds only colors in the dark, and keeps the shadow and the time of the light", () => {
  const skin = dress(Page, {
    ...PLAIN,
    kinds: {
      button: {
        ...{ pad: 7, fill: 0x222222ff, shadow: { far: 2, soft: 6, strong: 1 } },
        hover: { fill: 0x333333ff, glow: { soft: 8, strong: 1 }, ms: 90 },
      },
    },
    boxes: { Card: { fill: 0x444444ff } },
    dark: {
      paper: { ...PLAIN.paper, shadow: 0x0a0a0aff },
      behind: { fill: 0x000001ff },
      kinds: { button: { fill: 0x555555ff, hover: { fill: 0x666666ff } } },
      boxes: { Card: { fill: { from: 0x000000ff, to: 0xffffffff } } },
    },
  });
  const cells = allOf(inDark(skin));
  const [save, card] = [find(cells, "Save"), find(cells, "Card")];
  expect([save.padX, save.fill, card.fill]).toEqual([7, 0x555555ff, 0x808080ff]);
  expect(save.states?.rest.shadow).toEqual({ far: 2, soft: 6, ink: 0x0a0a0aff });
  expect(save.states?.hover).toMatchObject({ fill: 0x666666ff, glow: { soft: 8 } });
  expect(save.states?.ms[0]).toBe(90);
  expect(inDark(skin).paper.ground).toBe(0x000001ff);
});

it("is the same by day and by night when a look says nothing about the dark", () => {
  const skin = dress(Page, { ...PLAIN, kinds: {} });
  expect(inDark(skin)).toBe(skin);
});

it("fits any other drawing, too: only the boxes that it names are from its own", () => {
  expect(find(allOf(inLight(Office)), "Save").states?.hover).toBeDefined();
});

it("has two lights far behind the page, of which each side has its own, and others can take their place", () => {
  const [day, night] = [
    { from: 0x11223344, to: 0x55667788 },
    { from: 0x01020304, to: 0x05060708 },
  ] as const;
  const look = dress(Page, {
    ...{ ...PLAIN, kinds: {}, behind: { fill: 0x111111ff, far: day } },
    dark: { paper: PLAIN.paper, behind: { fill: 0x000001ff, far: night } },
  });
  expect([look.paper.behind?.far, look.dark?.paper.behind?.far]).toEqual([day, night]);
  const dusk = { from: 0xf08fb040, to: 0x7f9cff40 };
  const other = withFar(look, dusk);
  expect([other.paper.behind, other.dark?.paper.behind]).toEqual([
    { fill: 0x111111ff, far: dusk },
    { fill: 0x000001ff, far: dusk },
  ]);
  // All else is as it was, so nothing has to be laid out anew.
  expect({ ...other, paper: look.paper, dark: look.dark }).toEqual(look);
});

it("dresses the implicit Option box of an open choice as a bar or with a sign, and ticks inherit toggle", () => {
  const Booking = drawing({
    Booking: screen({
      Size: choice("S", "M", "L").row,
      Extras: choice("Bag", "Tag").column.several,
      Packed: tick("Packed"),
    }),
  });
  const bar = dress(Booking, {
    ...PLAIN,
    kinds: { toggle: { fill: 0xeeeeeeff, edge: 0x333333ff, on: { fill: 0x1155ccff } } },
    boxes: {
      Size: { pad: 3, round: 10, fill: 0xf1f3f7ff, gap: 2 },
      "Size.Option": { round: 8, middle: true, on: { fill: 0xffffffff } },
    },
  });
  const prepared = prepare(Booking, "Booking", bar);
  const [sizeCell, extrasCell, packedCell] = prepared.cells.slice(1);
  expect(sizeCell?.rows?.cells[0]?.sign).toBeUndefined();
  expect(sizeCell?.rows?.cells[0]?.look.middle).toBe(true);
  expect(sizeCell?.rows?.cells[0]?.look.lead).toBe(0);
  expect(extrasCell?.rows?.cells[0]?.sign).toBe("tick");
  expect(packedCell?.sign).toBe("tick");
  expect(packedCell?.look.fill).toBe(0xeeeeeeff);
});

it("lets Option alone dress a single choice, while a real Option box wins", () => {
  const One = drawing({ Home: screen({ Size: choice("S", "M").row }) });
  const oneSkin = dress(One, {
    ...PLAIN,
    kinds: {},
    boxes: { Option: { round: 9, middle: true } },
  });
  expect(prepare(One, "Home", oneSkin).cells[1]?.rows?.cells[0]?.look.round).toBe(9);

  const Both = drawing({
    Home: screen({ Size: choice("S", "M").row }),
    Other: screen({ Option: tick("Real") }),
  });
  const bothSkin = dress(Both, {
    ...PLAIN,
    kinds: {},
    boxes: { Option: { round: 4 }, "Size.Option": { round: 11, middle: true } },
  });
  expect(prepare(Both, "Home", bothSkin).cells[1]?.rows?.cells[0]?.look.round).toBe(11);
  expect(prepare(Both, "Other", bothSkin).cells[1]?.look.round).toBe(4);
});

it("passes options and <Choice>.Options through dress by day and at night without enabling it on plain looks", () => {
  const Invite = drawing({
    Invite: screen({ Who: choice("A name").takes("search"), Plain: choice("Pick") }),
  });
  expect(skinWantsOptions(Office, ["Invite.Plain"])).toBe(false);
  const withOptions = dress(Invite, {
    ...PLAIN,
    kinds: {},
    options: { pad: 8, round: 12, fill: 0xfefefecc },
    boxes: { "Who.Options": { gap: 4 }, "Plain.Option": { high: 40 } },
    dark: {
      paper: { ...PLAIN.paper, shadow: 0x000000ff },
      options: { fill: 0x222222cc },
    },
  });
  expect(skinWantsOptions(withOptions, ["Invite.Plain"])).toBe(true);
  expect(withOptions.options?.fill).toBe(0xfefefecc);
  expect(inDark(withOptions).options?.fill).toBe(0x222222cc);
  expect(withOptions.boxes?.["Invite.Who.Options"]?.gap).toBe(4);
  expect(withOptions.boxes?.["Invite.Plain.Option"]?.high).toBe(40);
});
