import { describe, expect, it } from "vitest";
import { newRuler } from "#board/letters";
import { readText } from "#bones/text";
import { newPart, take } from "#engine/given";
import { layOut } from "#engine/layout";
import { prepare } from "#engine/page";
import { drawPart, newDrawn } from "#engine/part";
import { Shapes } from "#engine/shape";
import { bones } from "#skin/bones";
import { inDark, inLight, type Letters as FontLetters } from "#skin/skin";
import { rungOf } from "#web/letters/atlas";
import { LETTERS_TAG, type LetterWriter, newBoardPen } from "#web/letters/letters";
import { inferLang, isDarkInk, isRtlText, Measurer } from "#web/letters/units";
import type { Spot } from "#web/pictures";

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
  it("detects RTL direction, kana language fallback, dark ink polarity, and size-step rungs", () => {
    expect(isRtlText("ساعة المكتبة 7 دقائق")).toBe(true);
    expect(isRtlText("Hello ساعة")).toBe(false);
    expect(isRtlText("123")).toBe(false);

    expect(inferLang("雨がやんだら、猫が戻る。", "")).toBe("ja");
    expect(inferLang("明天早上八点", "")).toBe("");
    expect(inferLang("雨がやんだら", "zh")).toBe("zh");

    expect(isDarkInk(0x1a1a22ff)).toBe(true);
    expect(isDarkInk(0xefeae0ff)).toBe(false);

    expect(rungOf(2)).toBe(0);
    expect(rungOf(16)).toBe(3);
    expect(rungOf(32)).toBe(4);
    expect(rungOf(600)).toBe(8);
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

  it("uses device-scaled FreeType metrics when the DOM probe matches size * density, and CSS metrics for optical fonts", () => {
    const makeHintedCtx = (optical: boolean): CanvasRenderingContext2D => {
      const base = stubContext({ joinsF: false, joinsSigns: false });
      let currentPx = 14;
      Object.defineProperty(base, "font", {
        get: () => `${currentPx}px sans-serif`,
        set: (value: string) => {
          const m = /(\d+(?:\.\d+)?)px/.exec(value);
          currentPx = m ? Number(m[1]) : 14;
        },
      });
      base.measureText = (text: string) => {
        const len = [...text].length;
        // Optical font widens by +10% at 2x size; hinted FreeType rounds 1.025*px per glyph.
        const perChar = optical
          ? currentPx * (currentPx > 20 ? 1.1 : 1)
          : Math.round(currentPx * 1.025);
        const width = len * perChar;
        return {
          width,
          actualBoundingBoxLeft: 0,
          actualBoundingBoxRight: width,
          actualBoundingBoxAscent: currentPx * 0.8,
          actualBoundingBoxDescent: currentPx * 0.2,
        } as TextMetrics;
      };
      return base;
    };

    const freetype = new Measurer(makeHintedCtx(false), 2, (_css, _lang, sample) => {
      // HTML on 2x FreeType hints at 28px and divides by 2 (round(28 * 1.025) / 2 = 14.5).
      return ([...sample].length * Math.round(28 * 1.025)) / 2;
    });
    const jaStyle = freetype.styleOf(FONT, "ja");
    expect(jaStyle.scalesWithSize).toBe(true);
    expect(jaStyle.textDivisor).toBe(2);
    expect(freetype.widthOf(jaStyle, "が")).toBe(14.5);

    const optical = new Measurer(makeHintedCtx(true), 2, (_css, _lang, sample) => {
      // HTML on 2x optical font keeps CSS 14px tracking (14.0 per char).
      return [...sample].length * 14;
    });
    const enStyle = optical.styleOf(FONT, "en");
    expect(enStyle.scalesWithSize).toBe(false);
    expect(enStyle.textDivisor).toBe(1);
    expect(optical.widthOf(enStyle, "A")).toBe(14);
  });
});

describe("newBoardPen with BoardRuler", () => {
  it("writes titles, centered buttons, RTL text, fields, and box names without an HTML twin", () => {
    const calls: { words: string; spot: Spot; ink: number; isRtl: boolean | undefined }[] = [];
    const writer: LetterWriter = {
      oldest: 1,
      next: 3,
      gone: 1,
      wideOf: (text) => [...text].length * 7,
      put: (line, spot, shapes) => {
        calls.push({ words: line.words, spot, ink: line.ink, isRtl: line.isRtl });
        shapes.picture(
          { x: spot.x, y: spot.y, wide: 20, high: line.letters.line },
          { u: calls.length - 1, v: 0, wide: 0, high: 0 },
          spot.place,
          { ink: line.ink },
        );
        shapes.words[(shapes.count - 1) * 9 + 8] = LETTERS_TAG;
      },
    };

    const parsed = readText(
      [
        "Chats: screen",
        '  Heading: title "Inbox"',
        '  Arabic: text "مرحبا بكم"',
        "  Draft: field",
        '  Send: button "Go"',
        "  Preview: 120x60",
      ].join("\n"),
    );
    const light = inLight(bones);
    const dark = inDark(bones);
    const page = prepare(parsed.tree, "Chats", light, null);
    const part = newPart(page);
    take(part, {});

    const ruler = newRuler((text, font) => {
      void font;
      return [...text].length * 7;
    });
    layOut(part, ruler, { wide: 360, high: 640 });

    const pen = newBoardPen(ruler, writer, light);
    const drawn = newDrawn();
    drawPart(part, light.paper, pen, drawn, -1);

    expect(drawn.since).toBe(3);
    expect(calls.some((c) => c.words === "Inbox")).toBe(true);
    // Empty field shows its box name as placeholder in `skin.paper.hint` with a room clip.
    const draft = calls.find((c) => c.words === "Draft");
    expect(draft?.ink).toBe(light.paper.hint);
    expect(draft?.spot.room).toBeGreaterThan(0);
    // Button text is centered horizontally (`x > padX`).
    const sendAt = page.cells.findIndex((c) => c.box.name === "Send");
    const sendCall = calls.find((c) => c.words === "Go");
    expect(sendCall?.spot.x).toBeGreaterThan((part.x[sendAt] ?? 0) + 12);
    // RTL text is right-aligned and marked `isRtl: true`.
    const arabicCall = calls.find((c) => c.words.includes("مرحبا"));
    expect(arabicCall?.isRtl).toBe(true);
    // Named empty box ("Preview") gets its name patch and label.
    expect(calls.some((c) => c.words === "Preview" && c.ink === light.paper.names)).toBe(true);

    // Copying shapes into a board buffer preserves LETTERS_TAG and offsets `place`.
    const boardShapes = new Shapes();
    boardShapes.copy(drawn.shapes, 0, drawn.shapes.count, 5);
    let tagged = 0;
    for (let i = 0; i < boardShapes.count; i++) {
      const at = i * 9;
      expect((boardShapes.words[at + 5] ?? 0) & 0xffff).toBe(5);
      if (boardShapes.words[at + 8] === LETTERS_TAG) {
        tagged++;
      }
    }
    expect(tagged).toBe(calls.length);
    expect(isDarkInk(dark.paper.ink)).toBe(false);
    expect(isDarkInk(light.paper.ink)).toBe(true);
  });
});
