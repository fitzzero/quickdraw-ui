import { expect, it } from "vitest";
import { isPlainName, isSpoken } from "#engine/heard";

it("knows a sign from a word in any language", () => {
  for (const word of ["Save", "💬 3", "Größe", "雨", "صباح", "½ cup", "№ 5", "x", "7"]) {
    expect(isSpoken(word), word).toBe(true);
  }
  for (const sign of [
    "☰",
    "⌄",
    "+",
    "✕",
    "➤",
    "›",
    "🏆",
    "🧑‍🚀",
    "🇩🇪",
    "ⓘ",
    "ℹ️",
    "…",
    "—",
    " ",
    "",
  ]) {
    expect(isSpoken(sign), sign).toBe(false);
  }
  expect(isSpoken(undefined)).toBe(false);
});

it("knows a name that only says what a box is", () => {
  for (const name of ["Button", "Button 2", "Picture", "column 12", "Box"]) {
    expect(isPlainName(name), name).toBe(true);
  }
  for (const name of ["Send", "Picture of Ada", "Boxes", "List", "Button bar", "2"]) {
    expect(isPlainName(name), name).toBe(false);
  }
});
