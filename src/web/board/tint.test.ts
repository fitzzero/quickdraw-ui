// The colors of a board: everything of one's own is in the ink, and each of the others has a color.
import { describe, expect, it } from "vitest";
import { bones } from "#skin/bones";
import { contrast } from "#skin/fixture";
import { inked } from "#skin/ink";
import { ink, INKS } from "#skin/inks";
import { type Color, inDark, inLight, type Skin } from "#skin/skin";
import { colorsIn, type Tint, tintOf } from "#web/board/tint";

const tintIn = (skin: Skin, isDark: boolean): Tint =>
  tintOf(isDark ? inDark(skin) : inLight(skin), isDark);
const colorsWith = (hand: Color, isDark: boolean): readonly Color[] =>
  colorsIn(isDark, hand).filter((color) => color !== 0);
const SIDES = INKS.flatMap((one) =>
  [false, true].map((isDark) => ({ name: one.name, isDark, tint: tintIn(inked(one), isDark) })),
);

describe.each(SIDES)("$name, dark: $isDark", ({ name, isDark, tint }) => {
  it("leaves enough colors for the others, and none that looks like one's own hand", () => {
    const [all, others] = [colorsWith(0x808080ff, isDark), colorsWith(tint.hand, isDark)];
    expect(all.length).toBe(8);
    // Black and white look like nobody.
    expect(others.length === 8).toBe(name === "bone");
    expect(others.length).toBeGreaterThanOrEqual(6);
    // Whoever has one of the others keeps it when somebody only changes the ink.
    const now = colorsIn(isDark, tint.hand);
    expect(now.map((color, k) => color || all[k])).toEqual(all);
  });

  it("lets one read the name of somebody in their color, and on it", () => {
    for (const color of colorsWith(tint.hand, isDark)) {
      expect(contrast(color, tint.raised)).toBeGreaterThan(4.5);
      // Around a box, it's a line.
      expect(contrast(color, tint.ground)).toBeGreaterThan(3);
    }
  });
});

it("is quiet but for one's own hand", () => {
  for (const isDark of [false, true]) {
    const { ground, hand, arrows, soft, edge, dots } = tintIn(bones, isDark);
    const [strong, middle, thin, least] = [hand, arrows, edge, dots].map((color) =>
      contrast(color, ground),
    ) as [number, number, number, number];
    expect(arrows).toBe(soft);
    expect(strong).toBeGreaterThan(middle * 2);
    expect(middle).toBeGreaterThan(thin * 2);
    expect(thin).toBeGreaterThan(least);
  }
  // In violet, arrows are as they always were.
  const violet = tintIn(inked(ink("violet")), false);
  expect(violet.arrows).toBe(violet.hand);
});

it("takes the colors of its pages when a skin says nothing about a board", () => {
  const { board: _board, ...paper } = inLight(bones).paper;
  const tint = tintOf({ ...inLight(bones), paper }, false);
  expect(tint).toMatchObject({ ground: paper.ground, hand: paper.ring, arrows: paper.names });
  expect(Object.values(tint)).not.toContain(undefined);
});
