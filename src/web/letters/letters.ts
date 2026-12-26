// How words on a board become single-letter runs, and a pen that lays out boxes and names without
// asking an HTML twin.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Rect, Shapes } from "#engine/shape";
import type { Color, Letters as FontLetters, Skin } from "#skin/skin";
import { inContext } from "#web/context";
import { type Glyph, RUNGS } from "#web/letters/atlas";
import {
  fontOf,
  type FontStyle,
  inferLang,
  isDarkInk,
  isRtlText,
  Measurer,
} from "#web/letters/units";
import type { Spot, Words } from "#web/pictures";

/** Marks a `Shapes.picture` entry that points to a letter run in `Letters`. */
export const LETTERS_TAG = 0x4c545253;

export interface BoardWords extends Words {
  readonly lang?: string | undefined;
}

export interface RunGlyph {
  readonly glyph: Glyph;
  readonly dx: number;
}

export interface LineRun {
  readonly baseOffset: number;
  readonly wide: number;
  readonly size: number;
  readonly units: readonly RunGlyph[];
}

/** One line in a box: which letters stand in it, and optionally how wide it is or where it starts. */
export interface PlacedLine {
  readonly from: number;
  readonly to: number;
  readonly wide?: number | undefined;
  readonly x?: number | undefined;
}

/** Where a board pen gets the lines of a box, without HTML. `BoardRuler` satisfies this directly. */
export interface LineSource {
  readonly linesOf: (part: Part, at: number) => readonly PlacedLine[];
}

/** Anything that measures and writes lines of words (`Letters` or `Pictures`). */
export interface LetterWriter {
  oldest: number;
  readonly next: number;
  readonly gone: number;
  readonly wideOf: (words: string, letters: FontLetters) => number;
  readonly put: (line: BoardWords, spot: Spot, shapes: Shapes) => void;
}

export class Letters implements LetterWriter {
  oldest = 1;
  readonly glyphs: Glyph[] = [];
  readonly runs: LineRun[] = [];
  readonly canvas = document.createElement("canvas");
  readonly context: CanvasRenderingContext2D;
  readonly density: number;

  private readonly host = document.createElement("div");
  private readonly root: HTMLElement;
  private readonly measurer: Measurer;
  private readonly byStyle = new Map<FontStyle, Map<string, Glyph>>();
  private readonly runIds = new Map<string, number>();
  private readonly bases = new Map<string, number>();
  private isMounted = false;
  private rootLang = "";
  private evictedCount = 0;

  constructor(root: HTMLElement, density: number) {
    this.root = root;
    this.density = density;
    this.canvas.width = 2048;
    this.canvas.height = 704;
    this.host.hidden = true;
    this.host.attachShadow({ mode: "closed" }).append(this.canvas);
    this.context = this.canvas.getContext("2d", {
      willReadFrequently: true,
    }) as CanvasRenderingContext2D;
    this.measurer = new Measurer(this.context, density, (cssFont, lang, text) =>
      this.measureDomWidth(cssFont, lang, text),
    );
  }

  get next(): number {
    return this.evictedCount + 1;
  }

  get gone(): number {
    return this.evictedCount + 1;
  }

  noteEviction(count: number): void {
    this.evictedCount = count;
  }

  resetFonts(): void {
    this.measurer.reset();
    this.runIds.clear();
    this.bases.clear();
  }

  close(): void {
    this.host.remove();
    this.isMounted = false;
  }

  wideOf(words: string, letters: FontLetters): number {
    this.mount();
    const style = this.measurer.styleOf(letters, inferLang(words, this.rootLang));
    return this.measurer.lineWidthOf(style, words, isRtlText(words));
  }

  put(line: BoardWords, { x, y, place, room }: Spot, shapes: Shapes): void {
    if (line.words === "" || (line.ink & 255) === 0 || (room !== undefined && room <= 0)) {
      return;
    }
    this.mount();
    const lang = line.lang ?? inferLang(line.words, this.rootLang);
    const style = this.measurer.styleOf(line.letters, lang);
    const isRtl = line.isRtl ?? isRtlText(line.words);
    const isOnWhite = isDarkInk(line.ink);
    const runId = this.resolveRun(line, style, lang, isRtl, isOnWhite);
    if (runId < 0) {
      return;
    }
    const run = this.runs[runId] as LineRun;
    if (room !== undefined && !hasUnitBefore(run.units, room)) {
      return;
    }
    const wide = room === undefined ? run.wide : Math.min(run.wide, room);
    this.oldest = Math.min(this.oldest, this.next);
    const rect = { x, y, wide: Math.max(1, wide), high: line.letters.line };
    const hasRoom = room === undefined ? 0 : 1;
    shapes.picture(rect, { u: runId & 0xffff, v: runId >>> 16, wide: hasRoom, high: 0 }, place, {
      ink: line.ink,
      isOnWhite,
    });
    shapes.words[(shapes.count - 1) * 9 + 8] = LETTERS_TAG;
  }

  private resolveRun(
    line: BoardWords,
    style: FontStyle,
    lang: string,
    isRtl: boolean,
    isOnWhite: boolean,
  ): number {
    const cutsKey =
      line.cuts && line.cuts.length > 0 ? `|${line.cuts.map((c) => c.join(",")).join(";")}` : "";
    const key = `${style.id}|${line.letters.line}|${isOnWhite ? 1 : 0}|${isRtl ? 1 : 0}|${line.words}${cutsKey}`;
    const cached = this.runIds.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const placed = this.measurer.placeUnits(line.words, style, isRtl, line.cuts);
    const units: RunGlyph[] = [];
    let rightEdge = 0;
    for (const unit of placed) {
      if (unit.kind !== 3) {
        const glyph = this.glyphOf(
          style,
          unit.text,
          unit.kind === 2,
          isOnWhite,
          isRtl && unit.kind === 1,
        );
        units.push({ glyph, dx: unit.x });
      }
      rightEdge = Math.max(rightEdge, unit.x + this.measurer.unitWidth(style, unit));
    }
    if (units.length === 0) {
      this.runIds.set(key, -1);
      return -1;
    }
    const runId = this.runs.length;
    this.runs.push({
      baseOffset: this.baseOf(line.letters, lang, line.words),
      wide: rightEdge,
      size: line.letters.size,
      units,
    });
    this.runIds.set(key, runId);
    return runId;
  }

  private glyphOf(
    style: FontStyle,
    text: string,
    isColor: boolean,
    isOnWhite: boolean,
    isRtl: boolean,
  ): Glyph {
    let map = this.byStyle.get(style);
    if (!map) {
      map = new Map();
      this.byStyle.set(style, map);
    }
    const polarity = isColor ? "c" : isOnWhite ? "w" : "b";
    const key = `${polarity}|${isRtl ? "r" : "l"}|${text}`;
    const existing = map.get(key);
    if (existing) {
      return existing;
    }
    const created: Glyph = {
      id: this.glyphs.length,
      style,
      text,
      isColor,
      isOnWhite,
      isRtl,
      bounds: undefined,
      rungs: Array.from<undefined>({ length: RUNGS }),
      lastExact: undefined,
    };
    map.set(key, created);
    this.glyphs.push(created);
    return created;
  }

  private mount(): void {
    if (this.isMounted) {
      return;
    }
    this.isMounted = true;
    const { root, canvas, host } = this;
    const smooth = getComputedStyle(root).getPropertyValue("-webkit-font-smoothing").trim();
    const value = smooth === "" ? "antialiased" : smooth;
    canvas.style.cssText = `-webkit-font-smoothing:${value};-moz-osx-font-smoothing:grayscale`;
    this.rootLang = root.closest("[lang]")?.getAttribute("lang") ?? "";
    canvas.lang = this.rootLang;
    (root.ownerDocument.head ?? root).append(host);
  }

  private baseOf(letters: FontLetters, lang: string, words: string): number {
    const [bucket, sample] = scriptSampleOf(words);
    const key = `${fontOf(letters)}/${letters.line}/${this.density}/${lang}/${bucket}`;
    const cached = this.bases.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const probe = document.createElement("div");
    if (lang !== "") {
      probe.lang = lang;
    }
    const { size, weight, line, font } = letters;
    probe.style.cssText = `position:absolute;visibility:hidden;top:0;left:0;white-space:pre;font:${weight} ${size}px/${line}px ${font}`;
    const mark = document.createElement("i");
    mark.style.display = "inline-block";
    if (sample === "") {
      probe.append(mark);
    } else {
      probe.append(sample, mark);
    }
    this.root.append(probe);
    const below = mark.getBoundingClientRect().bottom - probe.getBoundingClientRect().top;
    probe.remove();
    const snapped = Math.round(below * this.density) / this.density;
    this.bases.set(key, snapped);
    return snapped;
  }

  private measureDomWidth(cssFont: string, lang: string, text: string): number {
    const probe = document.createElement("span");
    if (lang !== "") {
      probe.lang = lang;
    }
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cssFont}`;
    probe.textContent = text;
    this.root.append(probe);
    const wide = probe.getBoundingClientRect().width;
    probe.remove();
    return wide;
  }
}

const ASCII_LATIN = /^[\x20-\u024f]*$/;
const INDIC = /[\u0900-\u0d7f]/;
const RTL_SCRIPT = /[\u0590-\u08ff\ufb1d-\ufefc]/;
const KANA_SCRIPT = /[\u3040-\u30ff]/;
const HAN_SCRIPT = /[\u3400-\u9fff]/;

function scriptSampleOf(words: string): readonly [bucket: string, sample: string] {
  if (ASCII_LATIN.test(words)) {
    return ["lat", ""];
  }
  if (INDIC.test(words)) {
    return ["ind", "\u092a\u0941\u0915\u0940"];
  }
  if (RTL_SCRIPT.test(words)) {
    return ["rtl", "\u0633\u064a"];
  }
  if (KANA_SCRIPT.test(words)) {
    return ["ja", "\u96e8\u304c"];
  }
  if (HAN_SCRIPT.test(words)) {
    return ["han", "\u660e\u5929"];
  }
  return ["sym", ""];
}

function hasUnitBefore(units: readonly RunGlyph[], room: number): boolean {
  for (const unit of units) {
    if (unit.dx < room) {
      return true;
    }
  }
  return false;
}

/** A `Pen` for boards and views without an HTML twin. Accepts `BoardRuler` directly. */
export function newBoardPen(source: LineSource, writer: LetterWriter, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };

  const writeField = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { padX, words: letters } = cell.look;
    const { x, y, wide, high } = rectOf(part, cell);
    const value = fieldValueOf(part.given[cell.at]);
    const says = part.words[cell.at] ?? "";
    const fallback = says.trim() === "" ? cell.box.name : says;
    const isEmpty = value === "";
    const text = (isEmpty ? fallback : value).replaceAll(/[\r\n]/g, "");
    const spot = {
      x: x + padX,
      y: y + (high - letters.line) / 2,
      place: cell.place,
      room: wide - padX * 2,
    };
    writer.put({ words: text, letters, ink: isEmpty ? skin.paper.hint : ink }, spot, shapes);
  };

  const writeWords = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const words = part.words[cell.at] ?? "";
    if (words === "") {
      return;
    }
    const { padX, padY, lead, middle, words: letters } = cell.look;
    const lines = source.linesOf(part, cell.at);
    const { x, y, wide, high } = rectOf(part, cell);
    const room = Math.max(0, wide - padX * 2 - lead);
    const spare = high - padY * 2 - lines.length * letters.line;
    const top = y + padY + Math.max(0, spare) / 2;
    const isRtl = isRtlText(words);
    for (const [k, line] of lines.entries()) {
      const { from, to } = line;
      const lineWide = line.wide ?? writer.wideOf(words.slice(from, to), letters);
      const offsetX = line.x ?? alignOffset(room, lineWide, middle, isRtl);
      const spot = { x: x + padX + lead + offsetX, y: top + k * letters.line, place: cell.place };
      const said = inContext(words, from, to, isRtl);
      writer.put({ words: said, letters, ink, isRtl }, spot, shapes);
    }
  };

  return {
    begin: () => {
      writer.oldest = writer.next;
    },
    oldest: () => writer.oldest,
    gone: () => writer.gone,
    write: (part, cell, ink, shapes) => {
      const { kind } = cell.box;
      if (kind === "field") {
        writeField(part, cell, ink, shapes);
      } else if (kind !== "picture" && kind !== "model" && part.words[cell.at] !== "") {
        writeWords(part, cell, ink, shapes);
      }
    },
    name: (part, cell, shapes) => {
      const { place, look, named, box } = cell;
      const rect = rectOf(part, cell);
      const wide = writer.wideOf(box.name, names) + 6;
      const left = named === "middle" ? (rect.wide - wide) / 2 : 8;
      const top = { edge: -names.line / 2, top: 2, middle: (rect.high - names.line) / 2 };
      const patch = { x: rect.x + left, y: rect.y + top[named ?? "edge"], wide, high: names.line };
      shapes.box(patch, { place, fill: look.fill, round: 3 });
      const line = { words: box.name, letters: names, ink: skin.paper.names };
      writer.put(line, { x: patch.x + 3, y: patch.y, place }, shapes);
    },
  };
}

const alignOffset = (room: number, wide: number, middle: boolean, isRtl: boolean): number =>
  middle ? Math.max(0, (room - wide) / 2) : isRtl ? Math.max(0, room - wide) : 0;

const fieldValueOf = (given: unknown): string =>
  typeof given === "object" && given !== null && "value" in given && typeof given.value === "string"
    ? given.value
    : "";

const rectOf = ({ x, y, w, h }: Part, { at }: Cell): Rect => ({
  x: x[at] ?? 0,
  y: y[at] ?? 0,
  wide: w[at] ?? 0,
  high: h[at] ?? 0,
});
