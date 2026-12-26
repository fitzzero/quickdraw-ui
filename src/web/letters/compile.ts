// Turns a `Shapes` stream of boxes and single-letter runs into 16-byte GPU tables and contiguous
// single-place spatial chunks, once whenever `Shapes` changes.
import { BOX, PICTURE, SHAPE, type Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";
import { LETTERS_TAG, type Letters, type LineRun } from "#web/letters/letters";
import type { Table } from "#web/letters/table";

const CHUNK_LIMIT = 512;

export interface CompiledLine {
  readonly id: number;
  readonly start: number;
  readonly count: number;
  readonly place: number;
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
  readonly size: number;
}

export interface Chunk {
  readonly place: number;
  readonly start: number;
  readonly count: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly lines: readonly CompiledLine[];
  readonly glyphs: Uint32Array;
}

export interface BuiltTables {
  readonly chunks: Chunk[];
  readonly allGlyphs: Uint32Array;
  readonly letterCount: number;
  readonly boxCount: number;
  readonly lineCount: number;
}

export interface ShapeSnapshot {
  readonly matches: (shapes: Shapes) => boolean;
  readonly save: (shapes: Shapes) => void;
  readonly reset: () => void;
}

export function newShapeSnapshot(): ShapeSnapshot {
  let buffer = new Uint32Array(0);
  let length = -1;
  return {
    matches(shapes) {
      const len = shapes.count * SHAPE;
      if (len !== length) {
        return false;
      }
      const { words } = shapes;
      for (let i = 0; i < len; i++) {
        if (words[i] !== buffer[i]) {
          return false;
        }
      }
      return true;
    },
    save(shapes) {
      const len = shapes.count * SHAPE;
      if (len > buffer.length) {
        buffer = new Uint32Array(Math.max(len, buffer.length * 2, 1024));
      }
      buffer.set(shapes.words.subarray(0, len));
      length = len;
    },
    reset() {
      length = -1;
    },
  };
}

const shapeVersions = new WeakMap<Shapes, number>();
const hookedShapes = new WeakSet<Shapes>();

export function trackShapes(shapes: Shapes): number {
  if (!hookedShapes.has(shapes)) {
    hookedShapes.add(shapes);
    shapeVersions.set(shapes, 1);
    const bump = (): void => {
      shapeVersions.set(shapes, (shapeVersions.get(shapes) ?? 0) + 1);
    };
    const origClear = shapes.clear.bind(shapes);
    const origBox = shapes.box.bind(shapes);
    const origPicture = shapes.picture.bind(shapes);
    const origCopy = shapes.copy.bind(shapes);
    shapes.clear = () => {
      origClear();
      bump();
    };
    shapes.box = (rect, paint) => {
      origBox(rect, paint);
      bump();
    };
    shapes.picture = (rect, piece, place, mask) => {
      origPicture(rect, piece, place, mask);
      bump();
    };
    shapes.copy = (from, start, end, place) => {
      origCopy(from, start, end, place);
      bump();
    };
  }
  return shapeVersions.get(shapes) ?? 1;
}

export function buildTables(
  shapes: Shapes,
  letters: Letters,
  instances: Table,
  styles: Table,
  boxes: Table,
): BuiltTables {
  const totals = countTargets(shapes, letters);
  instances.room(Math.max(1, totals.instances));
  boxes.room(Math.max(1, totals.boxes * 2));
  const builder = new TableBuilder(letters, instances, styles, boxes);
  return builder.build(shapes);
}

function countTargets(shapes: Shapes, letters: Letters): { instances: number; boxes: number } {
  const { words, count } = shapes;
  let instances = 0;
  let boxes = 0;
  for (let i = 0; i < count; i++) {
    const at = i * SHAPE;
    if (words[at + 8] === LETTERS_TAG) {
      const run = letters.runs[words[at + 4] ?? 0];
      instances += run?.units.length ?? 0;
    } else {
      instances++;
      boxes++;
    }
  }
  return { instances, boxes };
}

class TableBuilder {
  private readonly letters: Letters;
  private readonly instances: Table;
  private readonly styles: Table;
  private readonly boxes: Table;
  private readonly styleMap = new Map<string, number>();
  private readonly chunks: Chunk[] = [];
  private readonly everySeen: Uint8Array;
  private readonly chunkSeen: Int32Array;
  private readonly everyList: number[] = [];

  private styleCount = 0;
  private instAt = 0;
  private boxAt = 0;
  private lineId = 0;
  private letterCount = 0;

  private chunkId = 1;
  private chunkPlace = -1;
  private chunkStart = 0;
  private x0 = 1e9;
  private y0 = 1e9;
  private x1 = -1e9;
  private y1 = -1e9;
  private chunkLines: CompiledLine[] = [];
  private chunkList: number[] = [];

  constructor(letters: Letters, instances: Table, styles: Table, boxes: Table) {
    this.letters = letters;
    this.instances = instances;
    this.styles = styles;
    this.boxes = boxes;
    const glyphCap = Math.max(1, letters.glyphs.length);
    this.everySeen = new Uint8Array(glyphCap);
    this.chunkSeen = new Int32Array(glyphCap);
  }

  build(shapes: Shapes): BuiltTables {
    const { floats, words, count } = shapes;
    for (let i = 0; i < count; i++) {
      const at = i * SHAPE;
      const placeAndKind = words[at + 5] ?? 0;
      const place = placeAndKind & 0xffff;
      const kind = placeAndKind >>> 16;
      if (words[at + 8] === LETTERS_TAG) {
        const run = this.letters.runs[words[at + 4] ?? 0];
        if (run && run.units.length > 0) {
          this.addRunShape(run, floats, words, at, place);
        }
      } else if (kind !== PICTURE) {
        this.addBox(floats, words, at, place, kind);
      }
    }
    this.flushChunk();
    this.instances.touch(0, this.instAt);
    this.styles.touch(0, this.styleCount);
    this.boxes.touch(0, this.boxAt * 2);
    return {
      chunks: this.chunks,
      allGlyphs: new Uint32Array(this.everyList),
      letterCount: this.letterCount,
      boxCount: this.boxAt,
      lineCount: this.lineId,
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
      lines: this.chunkLines,
      glyphs: new Uint32Array(this.chunkList),
    });
    this.chunkStart = this.instAt;
    [this.x0, this.y0, this.x1, this.y1] = [1e9, 1e9, -1e9, -1e9];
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
    const id = this.styleCount++;
    this.styleMap.set(key, id);
    this.styles.room(this.styleCount);
    const sAt = id * 4;
    this.styles.u32[sAt] = ink >>> 0;
    this.styles.f32[sAt + 1] = size;
    this.styles.f32[sAt + 2] = roomRight;
    this.styles.f32[sAt + 3] = barMid;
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
      if (this.everySeen[gid] === 0) {
        this.everySeen[gid] = 1;
        this.everyList.push(gid);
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
    this.chunkLines.push({
      id: this.lineId++,
      start: lineStart,
      count: emitted,
      place,
      x,
      y: top,
      wide: shownWide,
      high,
      size: run.size,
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
    const roundAndLine = words[at + 6] ?? 0;
    const bDst = this.boxAt * 8;
    this.boxes.f32[bDst] = bw;
    this.boxes.f32[bDst + 1] = bh;
    this.boxes.f32[bDst + 2] = (roundAndLine & 0xffff) / 16;
    this.boxes.f32[bDst + 3] = (roundAndLine >>> 16) / 16;
    this.boxes.u32[bDst + 4] = words[at + 7] ?? 0;
    this.boxes.u32[bDst + 5] = words[at + 8] ?? 0;
    this.boxes.u32[bDst + 6] = kind === BOX ? 0 : 2;
    this.boxes.u32[bDst + 7] = 0;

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
