import { describe, expect, it } from "vitest";
import { bones } from "#skin/bones";
import { inDark } from "#skin/skin";
import { isDarkInk } from "#web/pictures";

describe("isDarkInk", () => {
  it("treats the light inks of bones as dark, and its dark-mode inks and white words on violet as light", () => {
    const lightButton = bones.kinds.button;
    expect(isDarkInk(bones.paper.ink)).toBe(true);
    expect(isDarkInk(bones.paper.hint)).toBe(true);
    expect(isDarkInk(bones.paper.names)).toBe(true);
    expect(isDarkInk(lightButton?.ink ?? 0)).toBe(true);
    expect(isDarkInk(lightButton?.off?.ink ?? 0)).toBe(true);

    const dark = inDark(bones);
    const darkButton = dark.kinds.button;
    expect(isDarkInk(dark.paper.ink)).toBe(false);
    expect(isDarkInk(dark.paper.hint)).toBe(false);
    expect(isDarkInk(dark.paper.names)).toBe(false);
    expect(isDarkInk(darkButton?.ink ?? 0)).toBe(false);
    expect(isDarkInk(darkButton?.off?.ink ?? 0)).toBe(false);
    expect(isDarkInk(0xffffffff)).toBe(false);
  });
});
