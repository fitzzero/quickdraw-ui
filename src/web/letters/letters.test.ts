import { describe, expect, it } from "vitest";
import { Places } from "#engine/places";
import { AWAY, BOX, CLIP, FRAGMENT } from "#engine/shader";
import { Shapes } from "#engine/shape";
import type { Letters as FontLetters } from "#skin/skin";
import { rungOf } from "#web/letters/atlas";
import { type Chunk, newShapeSnapshot } from "#web/letters/compile";
import { inspectPlaces } from "#web/letters/gl";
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

  it("matches re-composed Shapes word-for-word and ignores box-only moving places for sharpness", () => {
    const snap = newShapeSnapshot();
    const a = new Shapes();
    a.box({ x: 10, y: 20, wide: 80, high: 30 }, { place: 1, fill: 0xffffffff, round: 4 });
    expect(snap.matches(a)).toBe(false);
    snap.save(a);
    const b = new Shapes();
    b.box({ x: 10, y: 20, wide: 80, high: 30 }, { place: 1, fill: 0xffffffff, round: 4 });
    expect(snap.matches(b)).toBe(true);
    b.box({ x: 0, y: 0, wide: 10, high: 10 }, { place: 0, fill: 0x000000ff });
    expect(snap.matches(b)).toBe(false);

    const clip = { left: 0, top: 0, right: 800, bottom: 600, round: 0 };
    const places = new Places();
    places.add(3.5, 4.25, 2, clip, true); // moving background dots (no lines)
    places.add(100, 120, 1.5, clip, false); // page at rest
    places.add(0, 0, 2, clip, false); // window overlay titles at rest
    const emptyGlyphs = new Uint32Array(0);
    const line = { id: 0, start: 0, count: 4, place: 1, x: 0, y: 0, wide: 40, high: 20, size: 15 };
    const chunks: readonly Chunk[] = [
      {
        place: 0,
        start: 0,
        count: 10,
        x0: 0,
        y0: 0,
        x1: 800,
        y1: 600,
        lines: [],
        glyphs: emptyGlyphs,
      },
      {
        place: 1,
        start: 10,
        count: 4,
        x0: 0,
        y0: 0,
        x1: 40,
        y1: 20,
        lines: [line],
        glyphs: emptyGlyphs,
      },
      {
        place: 2,
        start: 14,
        count: 4,
        x0: 0,
        y0: 0,
        x1: 40,
        y1: 20,
        lines: [{ ...line, place: 2 }],
        glyphs: emptyGlyphs,
      },
    ];
    expect(inspectPlaces(places, chunks)).toEqual({
      isMoving: false,
      primaryScale: 1.5,
      scales: [15_000, 20_000],
    });
  });

  it("restores font and textRendering before measuring when GlyphStore shares the 2D context", () => {
    const baseCtx = stubContext() as CanvasRenderingContext2D & { textRendering?: string };
    baseCtx.textRendering = "auto";
    baseCtx.measureText = (text: string) => {
      const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(baseCtx.font);
      const px = Number(sizeMatch?.[1] ?? 14);
      const extra = baseCtx.textRendering === "geometricPrecision" ? 2 : 0;
      return {
        width: [...text].length * (px * 0.5 + extra),
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: [...text].length * (px * 0.5 + extra),
        actualBoundingBoxAscent: 11,
        actualBoundingBoxDescent: 3,
      } as TextMetrics;
    };
    const measurer = new Measurer(baseCtx);
    const style = measurer.styleOf(FONT, "en");
    expect(measurer.widthOf(style, "Save")).toBe(28);
    // Simulate GlyphStore drawing a 22px rung in geometricPrecision on the same 2D context.
    baseCtx.font = "600 22px sans-serif";
    baseCtx.textRendering = "geometricPrecision";
    expect(measurer.widthOf(style, "Due today")).toBe(63);
    expect(baseCtx.textRendering).toBe("auto");
  });
});
