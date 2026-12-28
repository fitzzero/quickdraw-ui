// How words on a board become single-letter runs, with the same `wideOf` / `put` / `oldest` /
// `next` / `gone` surface as `Pictures`, made once for a board instead of once per zoom.
import { SHAPE, type Shapes } from "#engine/shape";
import type { Letters as FontLetters } from "#skin/skin";
import { type Glyph, RUNGS } from "#web/letters/atlas";
import { fontOf, type FontStyle, isDarkInk, isRtlText, Measurer } from "#web/letters/units";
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

export class Letters {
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
    this.measurer = new Measurer(this.context);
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
    this.canvas.width = 0;
    this.isMounted = false;
  }

  wideOf(words: string, letters: FontLetters): number {
    this.mount();
    const style = this.measurer.styleOf(letters, this.rootLang);
    return this.measurer.widthOf(style, words);
  }

  put(line: BoardWords, { x, y, place, room }: Spot, shapes: Shapes): void {
    if (line.words === "" || (line.ink & 255) === 0 || (room !== undefined && room <= 0)) {
      return;
    }
    this.mount();
    const lang = line.lang ?? this.rootLang;
    const style = this.measurer.styleOf(line.letters, lang);
    const isRtl = line.isRtl ?? isRtlText(line.words);
    const isOnWhite = isDarkInk(line.ink);
    const runId = this.resolveRun(line, style, isRtl, isOnWhite);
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
    shapes.words[(shapes.count - 1) * SHAPE + 8] = LETTERS_TAG;
  }

  private resolveRun(
    line: BoardWords,
    style: FontStyle,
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
      rightEdge = Math.max(rightEdge, unit.x + this.measurer.widthOf(style, unit.text));
    }
    if (units.length === 0) {
      this.runIds.set(key, -1);
      return -1;
    }
    const runId = this.runs.length;
    this.runs.push({
      baseOffset: this.baseOf(line.letters),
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
    if (canvas.width === 0) {
      canvas.width = 2048;
      canvas.height = 704;
    }
    const smooth = getComputedStyle(root).getPropertyValue("-webkit-font-smoothing").trim();
    const value = smooth === "" ? "antialiased" : smooth;
    canvas.style.cssText = `-webkit-font-smoothing:${value};-moz-osx-font-smoothing:grayscale`;
    this.rootLang = root.closest("[lang]")?.getAttribute("lang") ?? "";
    canvas.lang = this.rootLang;
    (root.ownerDocument.head ?? root).append(host);
  }

  private baseOf(letters: FontLetters): number {
    const key = `${fontOf(letters)}/${letters.line}/${this.density}`;
    const cached = this.bases.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const probe = document.createElement("div");
    const { size, weight, line, font } = letters;
    probe.style.cssText = `position:absolute;visibility:hidden;top:0;left:0;font:${weight} ${size}px/${line}px ${font}`;
    const mark = document.createElement("i");
    mark.style.display = "inline-block";
    probe.append(mark);
    this.root.append(probe);
    const below = mark.getBoundingClientRect().bottom - probe.getBoundingClientRect().top;
    probe.remove();
    const snapped = Math.round(below * this.density) / this.density;
    this.bases.set(key, snapped);
    return snapped;
  }
}

function hasUnitBefore(units: readonly RunGlyph[], room: number): boolean {
  for (const unit of units) {
    if (unit.dx < room) {
      return true;
    }
  }
  return false;
}
