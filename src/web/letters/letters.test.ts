import { describe, expect, it } from "vitest";
import { AWAY, BOX, CLIP, FRAGMENT } from "#engine/shader";
import { Shapes } from "#engine/shape";
import type { Letters as FontLetters } from "#skin/skin";
import { rungOf } from "#web/letters/atlas";
import { LETTERS_TAG } from "#web/letters/letters";
import { BOARD_FRAGMENT } from "#web/letters/shader";
import { isDarkInk, isRtlText, Measurer } from "#web/letters/units";

const FONT: FontLetters = { font: "sans-serif", size: 14, weight: 400, line: 20 };

function stubContext(
  options: { joinsF?: boolean; joinsSigns?: boolean } = {},
): CanvasRenderingContext2D {
  const { joinsF = true, joinsSigns = true } = options;
  let lastText = "";
  const ctx = {
    font: "",
    lang: "",
    fillStyle: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    direction: "ltr",
    setTransform: () => {},
    fillRect: () => {},
    clearRect: () => {},
    fillText: (text: string) => {
      lastText = text;
    },
    measureText: (text: string) => {
      const kerning = text.includes("AV") ? -0.5 : 0;
      return {
        width: [...text].length * 7 + kerning,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: [...text].length * 7,
        actualBoundingBoxAscent: 11,
        actualBoundingBoxDescent: 3,
      };
    },
    getImageData: (_x: number, _y: number, wide: number, high: number) => {
      const data = new Uint8ClampedArray(wide * high * 4);
      const shouldDiffer = (joinsF && lastText === "t") || (joinsSigns && lastText === "5");
      if (shouldDiffer) {
        data[0] = 200;
      }
      return { data };
    },
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

describe("units and font probes", () => {
  it("detects RTL direction, dark ink polarity, size-step rungs, and shared box shader text", () => {
    expect(isRtlText("ساعة المكتبة 7 دقائق")).toBe(true);
    expect(isRtlText("Hello ساعة")).toBe(false);
    expect(isRtlText("123")).toBe(false);

    expect(isDarkInk(0x1a1a22ff)).toBe(true);
    expect(isDarkInk(0xefeae0ff)).toBe(false);

    expect(rungOf(2)).toBe(0);
    expect(rungOf(16)).toBe(3);
    expect(rungOf(32)).toBe(4);
    expect(rungOf(600)).toBe(8);

    // Both fragment programs get box SDF, stroke, cross, and round-clip math from one place.
    for (const shared of [AWAY, BOX, CLIP]) {
      expect(FRAGMENT.includes(shared)).toBe(true);
      expect(BOARD_FRAGMENT.includes(shared)).toBe(true);
    }
  });

  it("keeps f-ligatures, inner-sign words, joined scripts, and multi-codepoint emoji intact", () => {
    const measurer = new Measurer(stubContext({ joinsF: true, joinsSigns: true }));
    const style = measurer.styleOf(FONT, "en");

    const english = measurer.placeUnits("waffle at 11:45, e-mail => AV", style, false);
    const texts = english.filter((u) => u.kind !== 3).map((u) => u.text);
    expect(texts).toContain("ffl");
    expect(texts).toContain("11:45,");
    expect(texts).toContain("e-mail");
    expect(texts).toContain("=>");
    // Pairwise kerning on "AV" reduces A's advance from 7 to 6.5.
    const indexA = english.findIndex((u) => u.text === "A");
    const indexV = english.findIndex((u) => u.text === "V");
    expect((english[indexV]?.x ?? 0) - (english[indexA]?.x ?? 0)).toBe(6.5);

    const hindi = measurer.placeUnits("पुस्तकालय की घड़ी 7 मिनट", style, false);
    expect(hindi.filter((u) => u.kind === 1).map((u) => u.text)).toEqual([
      "पुस्तकालय",
      "की",
      "घड़ी",
      "मिनट",
    ]);

    const emoji = measurer.placeUnits("Hi 👩‍🚀 👨‍👩‍👧‍👦 🙏🏽 🇯🇵 ❤️ ✅!", style, false);
    expect(emoji.filter((u) => u.kind === 2).map((u) => u.text)).toEqual([
      "👩‍🚀",
      "👨‍👩‍👧‍👦",
      "🙏🏽",
      "🇯🇵",
      "❤️",
      "✅",
    ]);
  });

  it("splits f-pairs and timestamps into single reusable glyphs when the font probe finds no joins", () => {
    const measurer = new Measurer(stubContext({ joinsF: false, joinsSigns: false }));
    const style = measurer.styleOf(FONT, "en");
    const units = measurer.placeUnits("office 11:45", style, false);
    expect(units.filter((u) => u.kind !== 3).map((u) => u.text)).toEqual([
      "o",
      "f",
      "f",
      "i",
      "c",
      "e",
      "1",
      "1",
      ":",
      "4",
      "5",
    ]);
  });

  it("reorders RTL runs visually, attaches Arabic punctuation in RLM context, and mirrors standalone brackets", () => {
    const measurer = new Measurer(stubContext());
    const style = measurer.styleOf(FONT, "ar");
    const arabic = measurer.placeUnits("ساعة ( 7 ) (تقريبًا).", style, true);
    const nonSpace = arabic.filter((u) => u.kind !== 3).map((u) => u.text);
    expect(nonSpace).toEqual(["\u200f(تقريبًا).\u200f", "(", "7", ")", "\u200fساعة\u200f"]);
  });

  it("preserves LETTERS_TAG and offsets place indices when Shapes.copy composes board pages", () => {
    const page = new Shapes();
    page.box({ x: 0, y: 0, wide: 100, high: 40 }, { place: 0, fill: 0xffffffff, round: 6 });
    page.picture({ x: 8, y: 10, wide: 60, high: 20 }, { u: 7, v: 0, wide: 1, high: 0 }, 0, {
      ink: 0x1a1a22ff,
      isOnWhite: true,
    });
    page.words[(page.count - 1) * 9 + 8] = LETTERS_TAG;

    const board = new Shapes();
    board.copy(page, 0, page.count, 4);
    expect(board.count).toBe(2);
    expect((board.words[5] ?? 0) & 0xffff).toBe(4);
    expect((board.words[9 + 5] ?? 0) & 0xffff).toBe(4);
    expect(board.words[9 + 4]).toBe(7);
    expect(board.words[9 + 8]).toBe(LETTERS_TAG);
  });
});
