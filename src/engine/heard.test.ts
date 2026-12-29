import { expect, it } from "vitest";
import { isSpoken } from "#engine/heard";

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
