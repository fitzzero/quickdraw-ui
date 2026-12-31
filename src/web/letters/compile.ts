// Turns a list of boxes and single-letter runs into 16-byte GPU tables and contiguous single-place spatial
// chunks.
import { GAPS } from "#engine/shader";
import { DOTS, DOTTED, LABEL, PICTURE, SHAPE, type Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";
import { LETTERS_TAG, type Letters, type LineRun } from "#web/letters/letters";
import type { Table } from "#web/letters/table";

const CHUNK_LIMIT = 512;
/** Where the tag of a shape begins in `heights`. */
export const TAG = 17;
/** An entry has twelve bits for how its letter looks. */
export const STYLE_LIMIT = 4096;

export interface CompiledLine {
  readonly start: number;
  readonly count: number;
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
  readonly size: number;
  /** For which size and which store its exact pictures were all there the last time. */
  seen: number;
}

export interface Chunk {
  /** Counted from where the places of its list begin. */
  readonly place: number;
  readonly start: number;
  readonly count: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** The size of its largest letters. */
  readonly size: number;
  readonly lines: readonly CompiledLine[];
  readonly glyphs: Uint32Array;
}

/** A piece of the tables. */
export interface Room {
  readonly start: number;
  readonly entries: number;
  readonly boxStart: number;
  readonly boxes: number;
}
/** What a list of shapes became there. */
export interface Block {
  /** Which shapes that were, as they count themselves. */
  readonly turn: number;
  readonly count: number;
  readonly room: Room;
  readonly chunks: readonly Chunk[];
  readonly letterCount: number;
  readonly boxCount: number;
}

export class BlockBuilder {
  styleCount = 0;
  /**
   * How high each entry stands above the board, in pixels of the page. The last bit says whether it's only a label, and those
   * from `TAG` on have the tag of its shape. Only whoever looks from the side asks.
   */
  heights: Uint32Array;

  private readonly letters: Letters;
  private readonly instances: Table;
  private readonly styles: Table;
  private readonly boxes: Table;
  private readonly styleMap = new Map<string, number>();
  private chunkSeen = new Int32Array(1024);

  private chunks: Chunk[] = [];
  private instAt = 0;
  private boxAt = 0;
  private letterCount = 0;

  private chunkId = 1;
  private chunkPlace = -1;
  private chunkStart = 0;
  private x0 = 1e9;
  private y0 = 1e9;
  private x1 = -1e9;
  private y1 = -1e9;
  private chunkSize = 0;
  private chunkLines: CompiledLine[] = [];
  private chunkList: number[] = [];

  constructor(letters: Letters, instances: Table, styles: Table, boxes: Table) {
    this.letters = letters;
    this.instances = instances;
    this.styles = styles;
    this.boxes = boxes;
    this.heights = new Uint32Array(instances.size);
  }

  reset(): void {
    this.styleMap.clear();
    this.styleCount = 0;
  }

  build(shapes: Shapes, { start, boxStart }: Room): Omit<Block, "room"> {
    const { floats, words, count, turn } = shapes;
    if (this.letters.glyphs.length > this.chunkSeen.length) {
      this.chunkSeen = new Int32Array(this.letters.glyphs.length * 2);
    }
    if (this.instances.size > this.heights.length) {
      const before = this.heights;
      this.heights = new Uint32Array(this.instances.size);
      this.heights.set(before);
    }
    [this.chunks, this.letterCount, this.chunkPlace] = [[], 0, -1];
    [this.instAt, this.chunkStart, this.boxAt] = [start, start, boxStart];
    for (let i = 0; i < count; i++) {
      const at = i * SHAPE;
      const placeAndKind = words[at + 5] ?? 0;
      const place = placeAndKind & 0xffff;
      const kind = (placeAndKind >>> 16) & 15;
      const stands = words[at + 9] ?? 0;
      const first = this.instAt;
      if (words[at + 8] === LETTERS_TAG) {
        const run = this.letters.runs[words[at + 4] ?? 0];
        if (run && run.units.length > 0) {
          this.addRunShape(run, floats, words, at, place);
        }
      } else if (kind !== PICTURE) {
        this.addBox(floats, words, at, place, kind);
      }
      const height = ((stands & 0xffff) << 1) | (stands >>> 31);
      this.heights.fill(((placeAndKind >>> 20) << TAG) | height, first, this.instAt);
    }
    this.flushChunk();
    this.instances.touch(start, this.instAt - start);
    this.boxes.touch(boxStart * 2, (this.boxAt - boxStart) * 2);
    return {
      ...{ turn, count, chunks: this.chunks, letterCount: this.letterCount },
      boxCount: this.boxAt - boxStart,
    };
  }

  private ensureChunk(place: number, more: number): void {
    if (this.chunkPlace !== place || this.instAt - this.chunkStart + more > CHUNK_LIMIT) {
      this.flushChunk();
      this.chunkPlace = place;
    }
  }

  private flushChunk(): void {
    if (this.instAt <= this.chunkStart) {
      return;
    }
    this.chunks.push({
      place: this.chunkPlace,
      start: this.chunkStart,
      count: this.instAt - this.chunkStart,
      x0: this.x0,
      y0: this.y0,
      x1: this.x1,
      y1: this.y1,
      size: this.chunkSize,
      lines: this.chunkLines,
      glyphs: new Uint32Array(this.chunkList),
    });
    this.chunkStart = this.instAt;
    [this.x0, this.y0, this.x1, this.y1, this.chunkSize] = [1e9, 1e9, -1e9, -1e9, 0];
    this.chunkLines = [];
    this.chunkList = [];
    this.chunkId++;
  }

  private styleOf(ink: Color, size: number, roomRight: number, barMid: number): number {
    const key = `${ink}|${size}|${roomRight}|${barMid}`;
    const existing = this.styleMap.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const id = this.styleCount++ % STYLE_LIMIT;
    this.styleMap.set(key, id);
    const sAt = id * 4;
    this.styles.u32[sAt] = ink >>> 0;
    this.styles.f32[sAt + 1] = size;
    this.styles.f32[sAt + 2] = roomRight;
    this.styles.f32[sAt + 3] = barMid;
    this.styles.touch(id, 1);
    return id;
  }

  private addRunShape(
    run: LineRun,
    floats: Float32Array,
    words: Uint32Array,
    at: number,
    place: number,
  ): void {
    const x = floats[at] ?? 0;
    const top = floats[at + 1] ?? 0;
    const shownWide = floats[at + 2] ?? run.wide;
    const high = floats[at + 3] ?? run.size;
    const hasRoom = ((words[at + 6] ?? 0) & 1) !== 0;
    const ink = (words[at + 7] ?? 0) >>> 0;
    this.ensureChunk(place, run.units.length);
    const baseline = top + run.baseOffset;
    const roomRight = hasRoom ? x + shownWide : 1e9;
    const barMid = high * 0.5 - run.baseOffset;
    const stId = this.styleOf(ink, run.size, roomRight, barMid) << 20;
    const lineStart = this.instAt;
    const barUnits = 1 + Math.min(16_382, Math.round((shownWide / Math.max(1, run.size)) * 16));
    let emitted = 0;

    for (const unit of run.units) {
      if (hasRoom && unit.dx >= shownWide) {
        continue;
      }
      const gid = unit.glyph.id;
      const dst = this.instAt * 4;
      this.instances.f32[dst] = x + unit.dx;
      this.instances.f32[dst + 1] = baseline;
      this.instances.u32[dst + 2] = (gid | stId) >>> 0;
      const barBits = emitted === 0 ? barUnits << 16 : 0;
      this.instances.u32[dst + 3] = (place | barBits) >>> 0;
      this.instAt++;
      this.letterCount++;
      emitted++;
      if (this.chunkSeen[gid] !== this.chunkId) {
        this.chunkSeen[gid] = this.chunkId;
        this.chunkList.push(gid);
      }
    }
    if (emitted === 0) {
      return;
    }
    this.expandBounds(
      x - run.size,
      top - run.size * 0.5,
      x + shownWide + run.size,
      top + high + run.size * 0.5,
    );
    this.chunkSize = Math.max(this.chunkSize, run.size);
    this.chunkLines.push({
      start: lineStart,
      count: emitted,
      x,
      y: top,
      wide: shownWide,
      high,
      size: run.size,
      seen: 0,
    });
  }

  private addBox(
    floats: Float32Array,
    words: Uint32Array,
    at: number,
    place: number,
    kind: number,
  ): void {
    this.ensureChunk(place, 1);
    const [bx, by, bw, bh] = [
      floats[at] ?? 0,
      floats[at + 1] ?? 0,
      floats[at + 2] ?? 0,
      floats[at + 3] ?? 0,
    ];
    const [low, high] = [(words[at + 6] ?? 0) & 0xffff, (words[at + 6] ?? 0) >>> 16];
    // For dots, all of it is one number. For any other box, the top bit says that its edge is dotted.
    const [round = 0, line = 0, gaps = 0] =
      kind === DOTS
        ? [floats[at + 6], floats[at + 4]]
        : [low / 16, (high & (DOTTED - 1)) / 16, high < DOTTED ? 0 : GAPS];
    const bDst = this.boxAt * 8;
    this.boxes.f32[bDst] = bw;
    this.boxes.f32[bDst + 1] = bh;
    this.boxes.f32[bDst + 2] = round;
    this.boxes.f32[bDst + 3] = line;
    this.boxes.u32[bDst + 4] = words[at + 7] ?? 0;
    this.boxes.u32[bDst + 5] = words[at + 8] ?? 0;
    this.boxes.u32[bDst + 6] = kind + gaps;
    this.boxes.u32[bDst + 7] = ((words[at + 9] ?? 0) >>> 16) & (LABEL - 1);

    const dst = this.instAt * 4;
    this.instances.f32[dst] = bx;
    this.instances.f32[dst + 1] = by;
    this.instances.u32[dst + 2] = this.boxAt;
    this.instances.u32[dst + 3] = (place | (1 << 30)) >>> 0;
    this.boxAt++;
    this.instAt++;
    this.expandBounds(bx, by, bx + bw, by + bh);
  }

  private expandBounds(minX: number, minY: number, maxX: number, maxY: number): void {
    this.x0 = Math.min(this.x0, minX);
    this.y0 = Math.min(this.y0, minY);
    this.x1 = Math.max(this.x1, maxX);
    this.y1 = Math.max(this.y1, maxY);
  }
}
