import { expect, it } from "vitest";
import { type Box, KINDS } from "#bones/tree";
import { bones } from "#skin/bones";
import {
  type Color,
  type Full,
  inDark,
  inLight,
  larger,
  lookOf,
  type Seen,
  type Skin,
  withoutNames,
} from "#skin/skin";

const seen = (box: Omit<Box, "name">, more: Partial<Seen> = {}): Seen => ({
  box: { name: "Box", ...box },
  addresses: ["Home.Box"],
  holds: false,
  isBare: false,
  depth: 1,
  isInLow: false,
  isInOver: false,
  ...more,
});
const plain: Skin = { ...bones, kinds: {}, many: {}, low: {}, over: {}, inOver: {} };

it("puts together what fits a box, and the most exact word wins", () => {
  const skin: Skin = {
    ...plain,
    kinds: { column: { pad: [1, 2], gap: 3, fill: 0x111111ff }, text: { round: 4 } },
    many: { pad: 5 },
    boxes: { "Home.Part": { gap: 6, round: 6 }, "Home.Box": { gap: 7 } },
  };
  const column = lookOf(skin, seen({}, { holds: true }));
  expect([column.padY, column.padX, column.gap, column.fill]).toEqual([1, 2, 7, 0x111111ff]);
  const row = lookOf(skin, seen({ many: true }, { holds: true, addresses: ["Home.Part"] }));
  expect([row.padY, row.padX, row.gap, row.round]).toEqual([5, 5, 6, 6]);
  expect(lookOf(skin, seen({ kind: "text" })).round).toBe(4);
});

it("fills a box by how deep it lies, when nothing else says it", () => {
  const { depths } = bones.paper;
  const fills = [0, 1, 2, 3, 9].map((depth) => lookOf(plain, seen({}, { depth })).fill);
  expect(fills).toEqual([depths[0], depths[1], depths[2], depths[3], depths[3]]);
});

it("gives a button that holds boxes the room of a column and its own colors", () => {
  const card = lookOf(bones, seen({ kind: "button" }, { holds: true }));
  const { column, button } = bones.kinds;
  expect([card.padY, card.padX]).toEqual(column?.pad);
  expect([card.fill, card.edge, card.ink]).toEqual([button?.fill, button?.edge, button?.ink]);
});

it("lets whatever can be pressed keep its colors on top of something", () => {
  const onTop = seen({ kind: "button", over: "Home" }, { isInOver: true });
  expect(lookOf(bones, onTop)).toEqual(lookOf(bones, seen({ kind: "button" })));
  expect(lookOf(bones, seen({ over: "Home" })).fill).toBe(bones.over?.fill);
});

/** Every box that the bones know, in all the places that count. */
const boxes = [...KINDS, undefined].flatMap((kind) =>
  [true, false].flatMap((holds) =>
    [0, 1, 2, 3].flatMap((depth) =>
      [{}, { many: true as const }, { over: "Home" }].flatMap((more) =>
        [true, false].map((isIn) =>
          seen({ ...(kind && { kind }), ...more }, { holds, depth, isInLow: isIn, isInOver: isIn }),
        ),
      ),
    ),
  ),
);
const sizesOf = ({ fill: _f, edge: _e, ink: _i, pressed: _p, off: _o, on: _c, ...sizes }: Full) =>
  sizes;

it("moves nothing in the dark, and leaves no color of the light", () => {
  const [light, dark] = [inLight(bones), inDark(bones)];
  for (const box of boxes) {
    const [day, night] = [lookOf(light, box), lookOf(dark, box)];
    expect(sizesOf(night)).toEqual(sizesOf(day));
    for (const color of ["fill", "edge", "ink", "pressed"] as const) {
      const isNothing = day[color] === 0;
      expect(night[color] === day[color], `${box.box.kind} ${color}`).toBe(isNothing);
    }
  }
  expect(inDark(dark)).toBe(dark);
});

/** How far apart two colors are for the eye, as WCAG counts it. */
function contrast(a: Color, b: Color): number {
  const both = [brightness(a), brightness(b)];
  return (Math.max(...both) + 0.05) / (Math.min(...both) + 0.05);
}
function brightness(color: Color): number {
  const parts = [24, 16, 8].map((by) => ((color >>> by) & 0xff) / 255);
  const [red = 0, green = 0, blue = 0] = parts.map((part) =>
    part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

it.each([inLight(bones), inDark(bones)])("can be read, light and dark", (skin) => {
  const { depths, hint, names, ground } = skin.paper;
  for (const box of boxes) {
    const { fill, ink, pressed } = lookOf(skin, box);
    const isField = box.box.kind === "field" && !box.holds;
    // A see-through box lies on one of the others.
    const below = fill === 0 ? [ground, ...depths, skin.over?.fill ?? ground] : [fill];
    for (const color of below) {
      expect(contrast(ink, color), `words of ${box.box.kind}`).toBeGreaterThan(4.5);
      expect(contrast(isField ? hint : names, color), "names").toBeGreaterThan(4.5);
    }
    if (box.box.kind === "button" || box.box.kind === "link") {
      const { on } = lookOf(skin, box);
      expect(contrast(on.ink, on.fill), `a chosen ${box.box.kind}`).toBeGreaterThan(4.5);
    }
    if (pressed !== 0) {
      expect(contrast(ink, pressed), `${box.box.kind} held down`).toBeGreaterThan(4.5);
    }
  }
});

it("is big enough for a finger", () => {
  const high = (kind: "button" | "field" | "toggle" | "link"): number =>
    lookOf(bones, seen({ kind })).high;
  expect([high("button"), high("field"), high("toggle")]).toEqual([44, 44, 44]);
  expect(high("link")).toBeGreaterThanOrEqual(24);
});

it("has room for two lines of text in a row of 72", () => {
  const row = lookOf(bones, seen({ row: true, many: true }, { holds: true }));
  const column = lookOf(bones, seen({}, { holds: true, isInLow: true }));
  const { line } = bones.words;
  expect(2 * row.padY + 2 * column.padY + column.gap + 2 * line).toBeLessThanOrEqual(72);
  const alone = lookOf(bones, seen({ many: true }, { holds: true }));
  expect(2 * alone.padY + alone.gap + 2 * line).toBeLessThanOrEqual(72);
});

it("can leave the names out", () => {
  expect(withoutNames(bones)).toEqual({ ...bones, names: undefined });
});

it("grows with the words of whoever needs them larger, and nothing else does", () => {
  const twice = larger(bones, 2);
  for (const box of boxes) {
    const [before, after] = [lookOf(bones, box), lookOf(twice, box)];
    expect(sizesOf({ ...after, words: before.words })).toEqual(sizesOf(before));
    expect([after.fill, after.ink, after.edge]).toEqual([before.fill, before.ink, before.edge]);
    const { size, line } = before.words;
    expect(after.words).toEqual({ ...before.words, size: size * 2, line: line * 2 });
  }
  expect([twice.names?.size, twice.names?.line, twice.larger]).toEqual([22, 24, 2]);
  expect(larger(twice, 1.5).larger).toBe(3);
  // The dark side has only colors, and still fits.
  expect(inDark(twice).words).toEqual(twice.words);
  const spaced = larger({ ...bones, words: { ...bones.words, track: 0.5, line: 21 } }, 1.5).words;
  expect([spaced.track, spaced.line]).toEqual([0.75, 32]);
});
