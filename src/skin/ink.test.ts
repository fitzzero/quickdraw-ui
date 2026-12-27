import { describe, expect, it } from "vitest";
import { bones } from "#skin/bones";
import { boxes, contrast, seen, sizesOf } from "#skin/fixture";
import { type Ink, inked } from "#skin/ink";
import { ink, type InkName, INKS } from "#skin/inks";
import { inDark, inLight, lookOf, type Skin } from "#skin/skin";

const NOTHING = 0;
const bothOf = (one: Ink, skin: Skin = bones): readonly [day: Skin, night: Skin] => [
  inLight(inked(one, skin)),
  inDark(inked(one, skin)),
];
const SIDES = INKS.flatMap((one) =>
  bothOf(one).map((skin, k) => ({ name: one.name, when: ["by day", "at night"][k], skin })),
);

describe.each(SIDES)("$name $when", ({ name, skin }) => {
  const { depths, hint, names, ground, board } = skin.paper;
  const hand = board?.hand ?? NOTHING;
  /** Everything that a box can lie on. */
  const below = [ground, ...depths, skin.over?.fill ?? ground];

  it("can be read on whatever lies below", () => {
    for (const box of boxes) {
      const { fill, ink: words, pressed, on } = lookOf(skin, box);
      const { kind } = box.box;
      const isField = kind === "field" && !box.holds;
      for (const color of fill === NOTHING ? below : [fill]) {
        expect(contrast(words, color), `words of ${kind}`).toBeGreaterThan(4.5);
        expect(contrast(isField ? hint : names, color), `name of ${kind}`).toBeGreaterThan(4.5);
      }
      if (kind === "button" || kind === "link") {
        expect(contrast(on.ink, on.fill), `a chosen ${kind}`).toBeGreaterThan(4.5);
      }
      if (pressed !== NOTHING) {
        expect(contrast(words, pressed), `${kind} held down`).toBeGreaterThan(4.5);
      }
    }
  });

  it("can be read beside the pages of a board, and one's own hand too", () => {
    for (const color of [skin.paper.ink, names, hand]) {
      for (const around of [board?.fill ?? NOTHING, ...below]) {
        expect(contrast(color, around)).toBeGreaterThan(4.5);
      }
    }
  });

  // In violet, the color says that. There, a field has a plain edge, and a link has none.
  it.skipIf(name === "violet")("has a bright edge around whatever somebody can press", () => {
    for (const color of below) {
      const line = contrast(lookOf(skin, seen({})).edge, color);
      for (const kind of ["button", "link", "field", "toggle"] as const) {
        const { edge, line: thick } = lookOf(skin, seen({ kind }));
        expect(thick, kind).toBeGreaterThan(0);
        expect(contrast(edge, color), kind).toBeGreaterThan(Math.max(4, line * 2));
      }
    }
  });

  it("shows which tab one is on, and what nobody can use", () => {
    const { on, off, fill, edge } = lookOf(skin, seen({ kind: "button" }));
    expect(contrast(on.fill, fill)).toBeGreaterThan(4);
    for (const color of below) {
      expect(contrast(off.edge, color)).toBeLessThan(contrast(edge, color) / 2);
      expect(contrast(off.ink, off.fill || color)).toBeLessThan(contrast(names, color));
      // It needn't be easy to read, but one still sees what it says.
      expect(contrast(off.ink, off.fill || color)).toBeGreaterThan(2.5);
    }
  });
});

it("is a few numbers, and no size", () => {
  for (const one of INKS) {
    const [day, night] = bothOf(one);
    for (const box of boxes) {
      const sizes = sizesOf(lookOf(inLight(bones), box));
      expect(sizesOf(lookOf(day, box)), one.name).toEqual(sizes);
      expect(sizesOf(lookOf(night, box)), one.name).toEqual(sizes);
    }
  }
});

it("leaves nothing of the ink before it", () => {
  for (const before of INKS) {
    for (const one of INKS) {
      expect(inked(one, inked(before)), `${one.name} over ${before.name}`).toEqual(inked(one));
    }
  }
});

it("leaves alone what a skin says about single boxes", () => {
  const boxesOf = (fill: number): NonNullable<Skin["boxes"]> => ({ "Home.Dot": { fill } });
  const own: Skin = {
    ...bones,
    boxes: { "Home.Dot": { round: 7, fill: 0x2f8f56ff } },
    ...(bones.dark && { dark: { ...bones.dark, boxes: boxesOf(0x5fcf8cff) } }),
  };
  const dot = seen({}, { addresses: ["Home.Dot"] });
  const [day, night] = bothOf(ink("violet"), own);
  expect(lookOf(day, dot)).toMatchObject({ round: 7, fill: 0x2f8f56ff });
  expect(lookOf(night, dot)).toMatchObject({ round: 7, fill: 0x5fcf8cff });
  // A skin can also have no dark side of its own. In an ink, it has one.
  expect(inDark(inked(ink("violet"), inLight(own))).paper).toEqual(night.paper);
});

it("is found again by its name", () => {
  expect(INKS.map(({ name }) => ink(name as InkName))).toEqual(INKS);
  expect(new Set(INKS.map(({ name }) => name)).size).toBe(INKS.length);
  expect(inked(ink("bone"))).toEqual(bones);
});
