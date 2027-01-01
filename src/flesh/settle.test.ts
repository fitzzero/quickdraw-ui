import { expect, it } from "vitest";
import { drawing, screen, text } from "#draw/index";
import { asLook, dress } from "#flesh/dress";
import { bones } from "#skin/bones";
import {
  type Full,
  inLight,
  lookOf,
  type Seen,
  type Skin,
  type States,
  type WholeLook,
} from "#skin/skin";

const Page = drawing({ Home: screen({ Hint: text("Hi") }) });
const PAPER = { ...asLook(inLight(bones)).paper, shadow: 0x101010ff, depths: [] };
const LETTERS = { font: "x", size: 10, weight: 400, line: 12 };
const skinOf = (look: Partial<WholeLook>): Skin =>
  dress(Page, {
    name: "x",
    words: LETTERS,
    paper: PAPER,
    behind: { fill: 0xff },
    kinds: {},
    ...look,
  });
const seen = (box: Partial<Seen["box"]>, more: Partial<Seen> = {}): Seen => ({
  ...{ box: { name: "Any", ...box }, addresses: ["Any"], holds: false, isBare: false, depth: 1 },
  ...{ isInLow: false, isInOver: false, ...more },
});
const NOTHING = { far: 0, soft: 0, ink: 0 };

it("leaves nothing open, and what isn't said is nothing", () => {
  const { states } = lookOf(
    skinOf({ kinds: { button: { fill: 0x10ff } } }),
    seen({ kind: "button" }),
  );
  const rest = { fill: 0x10ff, edge: 0, ink: PAPER.ink, shadow: NOTHING, glow: NOTHING };
  const wrong = { ...rest, edge: PAPER.ink, line: 2 };
  expect(states).toEqual({ rest, off: rest, on: rest, wrong, wrongOn: wrong, ms: [140, 70] });
});

it("gives what is wrong a thicker edge, whatever the look says, and a switch that is on stays that", () => {
  const field = { fill: 0x10ff, edge: 0x11ff, line: 1 };
  const wrongOf = (look: object, paper: object = {}): States =>
    lookOf(
      skinOf({ paper: { ...PAPER, ...paper }, kinds: { field: { ...field, ...look } } }),
      seen({ kind: "field" }),
    ).states as States;
  // The color of an alarm, if there is one, and else that of the words.
  expect(wrongOf({}).wrong).toMatchObject({ fill: 0x10ff, edge: PAPER.ink, line: 2 });
  expect(wrongOf({}, { alarm: 0xa0ff }).wrong).toMatchObject({ edge: 0xa0ff, line: 2 });
  // A look can say more, but never that nobody sees it.
  const own = wrongOf({ wrong: { fill: 0xb0ff, edge: 0xb1ff, ink: 0xb2ff } }, { alarm: 0xa0ff });
  expect(own.wrong).toMatchObject({ fill: 0xb0ff, edge: 0xb1ff, ink: 0xb2ff, line: 2 });
  const on = wrongOf({ on: { fill: 0xc0ff, rises: 3 }, wrong: { fill: 0xb0ff, edge: 0xb1ff } });
  expect(on.wrongOn).toMatchObject({ fill: 0xc0ff, edge: 0xb1ff, line: 2 });
  expect(on.wrongOn).not.toHaveProperty("rises");
});

it("lets the same words count more when they fit the box better", () => {
  const skin = skinOf({
    kinds: { button: { fill: 0x10ff, shadow: { soft: 4, strong: 1 }, hover: { fill: 0x20ff } } },
    boxes: { Hint: { fill: { from: 0x30ff, to: 0x50ff }, hover: { ink: 0x40ff, ms: 90 } } },
  });
  const own = seen({ kind: "button" }, { addresses: ["Home.Hint"] });
  const { states, fill } = lookOf(skin, own);
  // One color for whoever can't draw more.
  expect([states?.rest.fill, fill]).toEqual([{ from: 0x30ff, to: 0x50ff }, 0x40ff]);
  expect(states?.hover).toMatchObject({ fill: 0x20ff, ink: 0x40ff, shadow: { soft: 4 } });
  expect(states?.ms).toEqual([90, 70]);
});

it("gives a shadow the color of the paper, and light that of the edge", () => {
  const glow = { far: 1, soft: 8, strong: 0.5 };
  const light = (look: object): number | undefined =>
    lookOf(skinOf({ kinds: { button: { glow, ...look } } }), seen({ kind: "button" })).states?.rest
      .glow.ink;
  expect(light({ fill: 0x111111ff, edge: 0x222222ff, line: 1 })).toBe(0x22222280);
  // An edge that one can't see gives no light.
  expect(light({ fill: 0x111111ff, edge: 0x222222ff })).toBe(0x11111180);
  expect(light({ fill: 0x111111ff, light: 0x33333380 })).toBe(0x33333340);
  const shadow = { far: 2, soft: 6, strong: 0.25 };
  const { states } = lookOf(skinOf({ kinds: { button: { shadow } } }), seen({ kind: "button" }));
  expect(states?.rest.shadow).toEqual({ far: 2, soft: 6, ink: 0x10101040 });
});

it("knows how the mouse and a press go together, and takes a shadow away", () => {
  const button = {
    ...{ fill: 0x10ff, shadow: { soft: 4, strong: 1 } },
    hover: { fill: 0x20ff, edge: 0x21ff, ms: 40 },
    press: { fill: 0x30ff, shadow: "none" },
    off: { ink: 0x50ff },
  } as const;
  const { states, pressed, off, on } = lookOf(
    skinOf({ kinds: { button } }),
    seen({ kind: "button" }),
  );
  expect(states?.both).toMatchObject({ fill: 0x30ff, edge: 0x21ff, shadow: NOTHING });
  expect(states?.press).toMatchObject({ fill: 0x30ff, edge: 0 });
  // Nobody should wait for a press longer than for the mouse.
  expect(states?.ms).toEqual([40, 40]);
  expect([pressed, off.ink, off.fill]).toEqual([0x30ff, 0x50ff, 0x10ff]);
  // What somebody has chosen looks held down, unless the look says more.
  expect([on.fill, states?.on.shadow]).toEqual([0x30ff, NOTHING]);
});

it("keeps what a button says about the mouse also when it holds other boxes", () => {
  const skin = skinOf({ kinds: { button: { pad: 4, hover: { fill: 0x20ff } }, row: { pad: 9 } } });
  const card = lookOf(skin, seen({ kind: "button", row: true }, { holds: true }));
  expect([card.padX, card.states?.hover?.fill]).toEqual([9, 0x20ff]);
});

it("lets what nobody can use lie lower, and never higher", () => {
  const offOf = (off: object): number | undefined =>
    lookOf(skinOf({ kinds: { button: { off } } }), seen({ kind: "button" })).states?.off.rises;
  expect([offOf({ rises: -3 }), offOf({ rises: 4 }), offOf({ ink: 0xff })]).toEqual([
    -3,
    0,
    undefined,
  ]);
  // A single box can take that back.
  const skin = skinOf({
    kinds: { button: { off: { ink: 0x50ff, rises: -3 } } },
    boxes: { Hint: { off: { rises: 0 } } },
  });
  const { states } = lookOf(skin, seen({ kind: "button" }, { addresses: ["Home.Hint"] }));
  expect(states?.off).toMatchObject({ ink: 0x50ff, rises: 0 });
});

it("gives a row that somebody has chosen the color of marked words, unless the look says how it looks", () => {
  const MARK = 0x5599ff40;
  const onIn = (look: Partial<WholeLook>, box: Partial<Seen["box"]>): unknown =>
    lookOf(skinOf({ paper: { ...PAPER, mark: MARK }, ...look }), seen(box)).on.fill;
  expect(onIn({}, { row: true, many: true })).toBe(MARK);
  // Nobody can choose one that isn't one of many.
  expect(onIn({}, { row: true })).not.toBe(MARK);
  // Without words of its own, it looks as if somebody held it down, like everything else.
  expect(onIn({ many: { press: { fill: 0x20ff } } }, { row: true, many: true })).toBe(0x20ff);
  expect(onIn({ many: { on: { fill: 0x30ff } } }, { row: true, many: true })).toBe(0x30ff);
  // A button or a link is something that every look speaks about.
  expect(onIn({ kinds: { button: { fill: 0x10ff } } }, { kind: "button" })).toBe(0x10ff);
});

it("says how far one can see something of a box", () => {
  const reach = (look: object): Full["reach"] =>
    lookOf(skinOf({ kinds: { button: look } }), seen({ kind: "button" })).reach;
  expect(reach({ fill: 0xff })).toBe(0);
  expect(reach({ shadow: { far: 6, soft: 14, strong: 0.5 } })).toBe(28);
  expect(reach({ shadow: { far: 6, soft: 14, strong: 0 } })).toBe(0);
  const hover = { glow: { far: 2, soft: 20, strong: 1 }, light: 0xff };
  expect(reach({ shadow: { far: 6, soft: 14, strong: 1 }, hover })).toBe(33);
  // All of that goes around its side as well, and along when it comes toward the hand.
  const comes = { shadow: { far: 6, soft: 14, strong: 0.5 }, thick: 5, hover: { rises: 4 } };
  expect(reach(comes)).toBe(37);
  expect(reach({ fill: 0xff, press: { rises: -3 } })).toBe(0);
});
