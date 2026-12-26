// How a line of words splits into the smallest pieces that can be drawn alone without changing how
// they look, and where each piece stands at its CSS font size.
import type { Color, Letters as FontLetters } from "#skin/skin";
import { isRtlText, RTL, visualOrder } from "#web/letters/bidi";
import type { Cut } from "#web/ruler";

export { isRtlText };

export const fontOf = ({ font, size, weight }: FontLetters): string =>
  `${weight} ${size}px ${font}`;

export function isDarkInk(ink: Color): boolean {
  const red = (ink >>> 24) & 255;
  const green = (ink >>> 16) & 255;
  const blue = (ink >>> 8) & 255;
  return red * 2126 + green * 7152 + blue * 722 < 1_280_000;
}

/** 0: letter or ligature, 1: joined word, 2: color emoji, 3: space. */
export type UnitKind = 0 | 1 | 2 | 3;

export interface PlacedUnit {
  readonly text: string;
  readonly kind: UnitKind;
  readonly x: number;
}

interface FontJoin {
  readonly joinsF: boolean;
  readonly joinsSigns: boolean;
}

export interface FontStyle {
  readonly id: number;
  readonly font: string;
  readonly cssFont: string;
  readonly measureCssFont: string;
  readonly textDivisor: number;
  readonly emojiCssFont: string;
  readonly emojiDivisor: number;
  readonly scalesWithSize: boolean;
  readonly familyKey: string;
  readonly weight: number;
  readonly size: number;
  readonly lang: string;
  readonly join: FontJoin;
  readonly widths: Map<string, number>;
  readonly emojiWidths: Map<string, number>;
  readonly pairs: Map<string, Map<string, number>>;
}

// Scripts whose letters join or reorder within a word.
const RTL_JOIN_CHAR = ["Arab", "Syrc", "Nkoo"].map((s) => `\\p{scx=${s}}`).join("");
const LTR_JOIN_CHAR = "Mong Deva Beng Guru Gujr Orya Taml Telu Knda Mlym Sinh Khmr Mymr Tibt"
  .split(" ")
  .map((s) => `\\p{scx=${s}}`)
  .join("");
const RTL_WORD = `[()\\[\\]«»"']*[${RTL_JOIN_CHAR}](?:[${RTL_JOIN_CHAR}]|\\p{M}|[\\u200c\\u200d])*[()\\[\\]«».,،؛:!?…"']*`;
const LTR_JOIN_WORD = `[${LTR_JOIN_CHAR}](?:[${LTR_JOIN_CHAR}]|\\p{M}|[\\u200c\\u200d])*`;
const JOIN_WORD = `(?:${RTL_WORD}|${LTR_JOIN_WORD})`;
const EMOJI_CORE =
  "(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\ufe0f)\\p{Emoji_Modifier}?";
const EMOJI_TAIL =
  "(?:\\p{Extended_Pictographic}|\\p{Emoji_Presentation})(?:\\ufe0f|\\p{Emoji_Modifier})?";
const EMOJI = `(?:\\p{Regional_Indicator}{2}|[0-9#*]\\ufe0f?\\u20e3|${EMOJI_CORE}(?:\\u200d${EMOJI_TAIL})*)`;
const TOKEN_JOIN_F = new RegExp(
  `(${EMOJI})|(${JOIN_WORD})|(\\s+)|f[bfhijklt]+|\\P{M}\\p{M}*`,
  "gu",
);
const TOKEN_PLAIN_F = new RegExp(`(${EMOJI})|(${JOIN_WORD})|(\\s+)|\\P{M}\\p{M}*`, "gu");
const HAS_EMOJI = new RegExp(EMOJI, "u");

const KANA = /[\u3040-\u30ff]/;
const SIMPLE_LATIN = /^[\x20-\u024f]*$/;
const WIDE_CJK = /^[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}]$/u;
const ALONE_CJK = /^[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\u3000-\u303f\uff00-\uffef]/u;
const INNER_SIGN = /[^\p{L}\p{M}\p{N}]/u;
const STRIP_SIGNS = /[\s,.;!?…]+/g;
const TAIL_SIGNS = /[,.;!?…]+$/;

const fix = (value: number): number => Math.round(value * 65_536) / 65_536;

export function inferLang(text: string, fallback: string): string {
  if (fallback !== "") {
    return fallback;
  }
  return KANA.test(text) ? "ja" : "";
}

export function setContextFont(
  context: CanvasRenderingContext2D,
  cssFont: string,
  lang: string,
): void {
  const withLang = context as CanvasRenderingContext2D & { lang?: string };
  if ("lang" in withLang && withLang.lang !== lang) {
    withLang.lang = lang;
  }
  if (context.canvas && context.canvas.lang !== lang) {
    context.canvas.lang = lang;
  }
  context.font = cssFont;
}

export type DomWidthProbe = (cssFont: string, lang: string, text: string) => number | undefined;

export class Measurer {
  private readonly styles = new Map<string, FontStyle>();
  private readonly joins = new Map<string, FontJoin>();
  private readonly context: CanvasRenderingContext2D;
  private readonly density: number;
  private readonly domProbe: DomWidthProbe | undefined;
  private activeCss = "";
  private activeLang = "";
  private nextId = 0;

  constructor(context: CanvasRenderingContext2D, density = 1, domProbe?: DomWidthProbe) {
    this.context = context;
    this.density = density;
    this.domProbe = domProbe;
  }

  reset(): void {
    this.styles.clear();
    this.joins.clear();
    this.activeCss = "";
    this.activeLang = "";
  }

  styleOf(letters: FontLetters, lang: string): FontStyle {
    const cssFont = fontOf(letters);
    const key = `${cssFont}|${lang}`;
    const existing = this.styles.get(key);
    if (existing) {
      return existing;
    }
    const familyKey = `${letters.weight} ${letters.font}|${lang}`;
    let join = this.joins.get(familyKey);
    if (!join) {
      join = this.probeFont(letters, lang);
      this.joins.set(familyKey, join);
    }
    const scaledFont =
      this.density > 1 ? fontOf({ ...letters, size: letters.size * this.density }) : cssFont;
    const useScaledText = this.usesScaledText(cssFont, scaledFont, lang);
    const useScaledEmoji = useScaledText || this.usesScaledEmoji(cssFont, scaledFont, lang);
    const textDivisor = useScaledText ? this.density : 1;
    const emojiDivisor = useScaledEmoji ? this.density : 1;
    const created: FontStyle = {
      id: this.nextId++,
      font: letters.font,
      cssFont,
      measureCssFont: useScaledText ? scaledFont : cssFont,
      textDivisor,
      emojiCssFont: useScaledEmoji ? scaledFont : cssFont,
      emojiDivisor,
      scalesWithSize: useScaledText,
      familyKey,
      weight: letters.weight,
      size: letters.size,
      lang,
      join,
      widths: new Map(),
      emojiWidths: new Map(),
      pairs: new Map(),
    };
    this.styles.set(key, created);
    return created;
  }

  lineWidthOf(style: FontStyle, text: string, isRtl: boolean): number {
    if (style.emojiDivisor === style.textDivisor || !HAS_EMOJI.test(text)) {
      return this.widthOf(style, text);
    }
    const units = this.placeUnits(text, style, isRtl);
    const last = units.at(-1);
    if (!last) {
      return 0;
    }
    return last.x + this.unitWidth(style, last);
  }

  widthOf(style: FontStyle, text: string): number {
    const cached = style.widths.get(text);
    if (cached !== undefined) {
      return cached;
    }
    const measured = this.rawWidth(style.measureCssFont, style.lang, text) / style.textDivisor;
    style.widths.set(text, measured);
    return measured;
  }

  unitWidth(style: FontStyle, unit: PlacedUnit): number {
    if (unit.kind !== 2 || style.emojiDivisor === style.textDivisor) {
      return this.widthOf(style, unit.text);
    }
    const cached = style.emojiWidths.get(unit.text);
    if (cached !== undefined) {
      return cached;
    }
    const measured = this.rawWidth(style.emojiCssFont, style.lang, unit.text) / style.emojiDivisor;
    style.emojiWidths.set(unit.text, measured);
    return measured;
  }

  pairAdvance(style: FontStyle, left: string, right: string): number {
    let byRight = style.pairs.get(left);
    if (!byRight) {
      byRight = new Map();
      style.pairs.set(left, byRight);
    }
    const cached = byRight.get(right);
    if (cached !== undefined) {
      return cached;
    }
    const joint = this.rawWidth(style.measureCssFont, style.lang, left + right) / style.textDivisor;
    const advance = fix(joint - this.widthOf(style, right));
    byRight.set(right, advance);
    return advance;
  }

  placeUnits(
    text: string,
    style: FontStyle,
    isRtl: boolean,
    cuts?: readonly Cut[],
  ): readonly PlacedUnit[] {
    if (cuts && cuts.length > 0) {
      return this.placeCuts(text, style, isRtl, cuts);
    }
    const isEasy = SIMPLE_LATIN.test(text);
    const units = this.prepareUnits(text, style, isRtl, isEasy);
    let x = 0;
    const placed: PlacedUnit[] = [];
    for (let at = 0; at < units.length; at++) {
      const current = units[at] as PlacedUnit;
      const next = units[at + 1];
      placed.push({ ...current, x });
      if (!next) {
        break;
      }
      x += isSeparatePair(isEasy, current, next)
        ? fix(this.unitWidth(style, current))
        : this.pairAdvance(style, current.text, next.text);
    }
    return placed;
  }

  private prepareUnits(
    text: string,
    style: FontStyle,
    isRtl: boolean,
    isEasy: boolean,
  ): PlacedUnit[] {
    const units = isEasy
      ? splitAscii(text, style.join.joinsF)
      : splitUnicode(text, style.join.joinsF);
    if (!isEasy && RTL.test(text)) {
      return visualOrder(units, isRtl).map((unit) =>
        isRtl && unit.kind === 1 && RTL.test(unit.text)
          ? { ...unit, text: `\u200f${unit.text}\u200f` }
          : unit,
      );
    }
    if (style.join.joinsSigns && INNER_SIGN.test(text.replace(STRIP_SIGNS, ""))) {
      return keepInnerSigns(units);
    }
    return units;
  }

  private placeCuts(
    text: string,
    style: FontStyle,
    isRtl: boolean,
    cuts: readonly Cut[],
  ): readonly PlacedUnit[] {
    const out: PlacedUnit[] = [];
    for (const [from, to, startX] of cuts) {
      const slice = text.slice(from, to);
      for (const unit of this.placeUnits(slice, style, isRtl)) {
        out.push({ ...unit, x: startX + unit.x });
      }
    }
    return out;
  }

  private rawWidth(cssFont: string, lang: string, text: string): number {
    if (this.activeCss !== cssFont || this.activeLang !== lang) {
      this.context.setTransform(1, 0, 0, 1, 0, 0);
      setContextFont(this.context, cssFont, lang);
      this.activeCss = cssFont;
      this.activeLang = lang;
    }
    const dir = RTL.test(text) ? "rtl" : "ltr";
    if (this.context.direction !== dir) {
      this.context.direction = dir;
    }
    return this.context.measureText(text).width;
  }

  private usesScaledText(cssFont: string, scaledFont: string, lang: string): boolean {
    if (this.density <= 1 || !this.domProbe) {
      return false;
    }
    const sample = probeSampleFor(lang);
    const domWide = this.domProbe(cssFont, lang, sample);
    if (domWide === undefined || domWide <= 0) {
      return false;
    }
    const cssWide = this.rawWidth(cssFont, lang, sample);
    const scaledWide = this.rawWidth(scaledFont, lang, sample) / this.density;
    return Math.abs(scaledWide - domWide) <= Math.abs(cssWide - domWide) + 0.05;
  }

  private usesScaledEmoji(cssFont: string, scaledFont: string, lang: string): boolean {
    if (this.density <= 1 || !this.domProbe) {
      return false;
    }
    const domWide = this.domProbe(cssFont, lang, "\u{1f34e}");
    if (domWide === undefined || domWide <= 0) {
      return false;
    }
    const cssWide = this.rawWidth(cssFont, lang, "\u{1f34e}");
    const scaledWide = this.rawWidth(scaledFont, lang, "\u{1f34e}") / this.density;
    return Math.abs(scaledWide - domWide) + 0.1 < Math.abs(cssWide - domWide);
  }

  private probeFont(letters: FontLetters, lang: string): FontJoin {
    this.activeCss = "";
    this.activeLang = "";
    const probeCss = `${letters.weight} 20px ${letters.font}`;
    return {
      joinsF: differsByPieces(this.context, probeCss, lang, ["fi", "fl", "ff", "ft"]),
      joinsSigns: differsByPieces(this.context, probeCss, lang, ["11:45", "=>", "e-mail", "A-Z"]),
    };
  }
}

function probeSampleFor(lang: string): string {
  const base = "Hamburgefonstiv 0123 ";
  if (lang.startsWith("ja")) {
    return `${base}\u96e8\u304c\u3084\u3093\u3060\u3089\u5c4b\u6839\u306e\u4e0a`;
  }
  if (lang.startsWith("hi")) {
    return `${base}\u092a\u0941\u0938\u094d\u0924\u0915\u093e\u0932\u092f \u0915\u0940 \u0918\u0921\u093c\u0940`;
  }
  if (lang.startsWith("zh")) {
    return `${base}\u660e\u5929\u65e9\u4e0a\u516b\u70b9`;
  }
  if (lang.startsWith("ar")) {
    return `${base}\u0633\u0627\u0639\u0629 \u0627\u0644\u0645\u0643\u062a\u0628\u0629`;
  }
  return base;
}

function isSeparatePair(isEasy: boolean, current: PlacedUnit, next: PlacedUnit): boolean {
  if (isEasy) {
    return false;
  }
  if (current.kind === 1 || current.kind === 2 || next.kind === 1 || next.kind === 2) {
    return true;
  }
  return WIDE_CJK.test(current.text) && WIDE_CJK.test(next.text);
}

function differsByPieces(
  context: CanvasRenderingContext2D,
  cssFont: string,
  lang: string,
  samples: readonly string[],
): boolean {
  const [wide, high] = [220, 36];
  context.setTransform(1, 0, 0, 1, 0, 0);
  setContextFont(context, cssFont, lang);
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.direction = "ltr";
  for (const sample of samples) {
    context.fillStyle = "#000";
    context.fillRect(0, 0, wide, high * 2);
    context.fillStyle = "#fff";
    context.fillText(sample, 4, 26);
    let x = 4;
    const chars = [...sample];
    for (let at = 0; at < chars.length; at++) {
      const ch = chars[at] as string;
      context.fillText(ch, x, high + 26);
      const next = chars[at + 1];
      if (next !== undefined) {
        x += context.measureText(ch + next).width - context.measureText(next).width;
      }
    }
    const pixels = context.getImageData(0, 0, wide, high * 2).data;
    const halfBytes = high * wide * 4;
    for (let idx = 0; idx < halfBytes; idx += 4) {
      if (Math.abs((pixels[idx] ?? 0) - (pixels[idx + halfBytes] ?? 0)) > 8) {
        return true;
      }
    }
  }
  return false;
}

function splitAscii(text: string, joinsF: boolean): PlacedUnit[] {
  const units: PlacedUnit[] = [];
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    let end = at + 1;
    if (joinsF && code === 102) {
      while (end < text.length && "bfhijklt".includes(text[end] ?? "")) {
        end++;
      }
    }
    const piece = end === at + 1 ? (text[at] as string) : text.slice(at, end);
    units.push({ text: piece, kind: code === 32 ? 3 : 0, x: 0 });
    at = end - 1;
  }
  return units;
}

function splitUnicode(text: string, joinsF: boolean): PlacedUnit[] {
  const units: PlacedUnit[] = [];
  const pattern = joinsF ? TOKEN_JOIN_F : TOKEN_PLAIN_F;
  pattern.lastIndex = 0;
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    const kind: UnitKind = match[1] ? 2 : match[2] ? 1 : match[3] ? 3 : 0;
    units.push({ text: match[0], kind, x: 0 });
  }
  return units;
}

function keepInnerSigns(units: readonly PlacedUnit[]): PlacedUnit[] {
  const out: PlacedUnit[] = [];
  for (let at = 0; at < units.length; ) {
    const unit = units[at] as PlacedUnit;
    if (unit.kind !== 0 || ALONE_CJK.test(unit.text)) {
      out.push(unit);
      at++;
      continue;
    }
    let end = at;
    let joined = "";
    while (end < units.length) {
      const candidate = units[end] as PlacedUnit;
      if (candidate.kind !== 0 || ALONE_CJK.test(candidate.text)) {
        break;
      }
      joined += candidate.text;
      end++;
    }
    const trimmed = joined.replace(TAIL_SIGNS, "");
    if (end - at > 1 && INNER_SIGN.test(trimmed === "" ? joined : trimmed)) {
      out.push({ text: joined, kind: 0, x: 0 });
    } else {
      for (let copy = at; copy < end; copy++) {
        out.push(units[copy] as PlacedUnit);
      }
    }
    at = end;
  }
  return out;
}
