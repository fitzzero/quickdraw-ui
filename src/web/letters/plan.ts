// Chooses which letter pictures are needed for the visible part of a board (four quarter-pixel
// exact phases at rest, unhinted size steps while moving, and small base pictures during idle time).
import { PLACE, type Places, TIE } from "#engine/places";
import type { Chunk, CompiledLine } from "#web/letters/compile";
import { isLineVisible } from "#web/letters/gl";
import type { Letters } from "#web/letters/letters";
import { type Glyph, type GlyphStore, RUNGS, rungOf } from "#web/letters/store";
import type { Table } from "#web/letters/table";

const TINY_PX = 7;
const HALF = 0.5 + TIE;

export interface MotionPlan {
  readonly movingNow: boolean;
  readonly isTilted: boolean;
  readonly primaryScale: number;
  readonly dir: number;
  readonly finer: number;
  readonly lo: number;
  readonly hi: number;
}

export class GlyphPlanner {
  blankCount = 0;
  softCount = 0;

  private readonly letters: Letters;
  private readonly store: GlyphStore;
  private readonly instances: Table;
  private readonly singleGlyph = new Uint32Array(1);

  private lineSeen = new Float64Array(256);
  private glyphStamp = new Int32Array(4096);
  private exactStamp = new Int32Array(16_384);
  private spareRung = -1;
  private spareAt = 0;
  private primeAt = 0;

  constructor(letters: Letters, store: GlyphStore, instances: Table) {
    this.letters = letters;
    this.store = store;
    this.instances = instances;
  }

  resetForScene(lineCount: number): void {
    this.ensureCapacity();
    if (lineCount > this.lineSeen.length) {
      this.lineSeen = new Float64Array(Math.max(lineCount, this.lineSeen.length * 2));
    } else {
      this.lineSeen.fill(0, 0, lineCount);
    }
    this.spareRung = -1;
    this.spareAt = 0;
    this.primeAt = 0;
  }

  ensureCapacity(): void {
    const total = this.letters.glyphs.length;
    const { atlas } = this.store;
    for (let id = 0; id < total; id++) {
      atlas.registerGlyph(this.letters.glyphs[id] as Glyph);
    }
    if (total >= this.glyphStamp.length) {
      let size = this.glyphStamp.length;
      while (size <= total) {
        size *= 2;
      }
      this.glyphStamp = new Int32Array(size);
      this.exactStamp = new Int32Array(size * 4);
    }
  }

  queueVisible(
    visibleChunks: readonly Chunk[],
    totalChunkCount: number,
    allGlyphs: Uint32Array,
    places: Places,
    wide: number,
    high: number,
    motion: MotionPlan,
    barThreshold: number,
  ): void {
    if (!motion.movingNow) {
      for (const chunk of visibleChunks) {
        this.queueChunkExact(chunk, places.data, wide, high, barThreshold);
      }
      return;
    }
    if (visibleChunks.length <= 12) {
      for (const chunk of visibleChunks) {
        this.queueChunkMoving(chunk, places.data, wide, high, motion, barThreshold);
      }
      return;
    }
    if (
      visibleChunks.length === totalChunkCount &&
      allGlyphs.length > 0 &&
      motion.primaryScale > 0
    ) {
      this.queueSteps(allGlyphs, motion.primaryScale, motion, barThreshold);
      return;
    }
    for (const chunk of visibleChunks) {
      const scale = Math.abs(places.data[chunk.place * PLACE + 3] ?? 1);
      this.queueSteps(chunk.glyphs, scale, motion, barThreshold);
    }
  }

  spare(budgetMs: number): boolean {
    this.ensureCapacity();
    const all = this.letters.glyphs;
    if (all.length === 0 || this.spareRung < -1) {
      return true;
    }
    if (this.spareRung === -1) {
      this.spareRung = this.letters.density >= 2 ? 4 : 3;
    }
    this.advanceSpareCursor(all);
    if (this.primeAt > 0) {
      return this.primeSpareGlyphs(all, budgetMs);
    }
    this.queueSpareBatch(all, budgetMs);
    return false;
  }

  countBacklog(): void {
    this.blankCount = 0;
    this.softCount = 0;
    for (const item of this.store.queue) {
      if (item.priority !== 0 || item.neededPx < 9) {
        continue;
      }
      const best = bestAvailablePx(item.glyph);
      if (best === 0) {
        this.blankCount++;
      } else if (best * 2 < item.neededPx) {
        this.softCount++;
      }
    }
  }

  private queueChunkExact(
    chunk: Chunk,
    data: Float32Array,
    wide: number,
    high: number,
    barThreshold: number,
  ): void {
    const base = chunk.place * PLACE;
    const scale = Math.abs(data[base + 3] ?? 1);
    const panX = Math.floor((data[base] ?? 0) + HALF);
    const clipLeft = Math.max(0, data[base + 4] ?? 0);
    const clipRight = Math.min(wide, data[base + 6] ?? wide);
    for (const line of chunk.lines) {
      if (isLineVisible(line, data, base, wide, high)) {
        this.queueExactLine(line, panX, scale, clipLeft, clipRight, barThreshold);
      }
    }
  }

  private queueChunkMoving(
    chunk: Chunk,
    data: Float32Array,
    wide: number,
    high: number,
    motion: MotionPlan,
    barThreshold: number,
  ): void {
    const base = chunk.place * PLACE;
    const scale = Math.abs(data[base + 3] ?? 1);
    const panX = data[base] ?? 0;
    const clipLeft = Math.max(0, data[base + 4] ?? 0);
    const clipRight = Math.min(wide, data[base + 6] ?? wide);
    for (const line of chunk.lines) {
      if (motion.isTilted || isLineVisible(line, data, base, wide, high)) {
        this.queueMovingLine(line, panX, scale, clipLeft, clipRight, motion, barThreshold);
      }
    }
  }

  private queueSteps(
    set: Uint32Array,
    scale: number,
    { lo, hi, dir, finer }: Pick<MotionPlan, "lo" | "hi" | "dir" | "finer">,
    barThreshold = 0,
  ): void {
    const frameId = this.store.atlas.frame;
    const factor = 2 ** finer;
    for (let idx = 0; idx < set.length; idx++) {
      const id = set[idx] as number;
      if (this.glyphStamp[id] === frameId) {
        continue;
      }
      this.glyphStamp[id] = frameId;
      const glyph = this.letters.glyphs[id] as Glyph;
      const wantPx = glyph.style.size * scale;
      if (barThreshold > 0 && wantPx < barThreshold) {
        continue;
      }
      const r0 = rungOf(wantPx * lo * factor);
      const r1 = rungOf(wantPx * hi * factor);
      this.ensureRungRange(glyph, r0, r1, wantPx, frameId);
      if (dir !== 0) {
        this.prefetchNextRung(glyph, r1 + dir, dir, wantPx);
      }
    }
  }

  private ensureRungRange(
    glyph: Glyph,
    r0: number,
    r1: number,
    wantPx: number,
    frameId: number,
  ): void {
    for (let r = r0; r <= r1; r++) {
      const existing = glyph.rungs[r];
      if (existing) {
        existing.pg.used = frameId;
      } else {
        this.store.queue.push({
          glyph,
          rung: r,
          px: 2 ** (r + 1),
          phase: 0,
          exactAt: -1,
          priority: 0,
          neededPx: wantPx,
        });
      }
    }
  }

  private prefetchNextRung(glyph: Glyph, nextR: number, dir: number, wantPx: number): void {
    if (nextR < 0 || nextR >= RUNGS || glyph.rungs[nextR]) {
      return;
    }
    const frac = ((Math.log2(Math.max(1e-3, wantPx)) % 1) + 1) % 1;
    const isApproaching = dir > 0 ? frac > 0.45 : frac < 0.55;
    if (isApproaching) {
      this.store.queue.push({
        glyph,
        rung: nextR,
        px: 2 ** (nextR + 1),
        phase: 0,
        exactAt: -1,
        priority: 1,
        neededPx: wantPx,
      });
    }
  }

  private queueMovingLine(
    line: CompiledLine,
    panX: number,
    scale: number,
    viewLeft: number,
    viewRight: number,
    motion: Pick<MotionPlan, "isTilted" | "lo" | "hi" | "dir" | "finer">,
    barThreshold = 0,
  ): void {
    const margin = line.size * scale;
    if (barThreshold > 0 && margin < barThreshold) {
      return;
    }
    const { f32, u32 } = this.instances;
    const end = line.start + line.count;
    for (let at = line.start; at < end; at++) {
      const x = panX + (f32[at * 4] ?? 0) * scale;
      if (!motion.isTilted && (x > viewRight + margin || x < viewLeft - margin * 6)) {
        continue;
      }
      this.singleGlyph[0] = (u32[at * 4 + 2] ?? 0) & 0xfffff;
      this.queueSteps(this.singleGlyph, scale, motion, barThreshold);
    }
  }

  private queueExactLine(
    line: CompiledLine,
    panX: number,
    scale: number,
    viewLeft: number,
    viewRight: number,
    barThreshold: number,
  ): void {
    const wantPx = line.size * scale;
    if (barThreshold > 0 && wantPx < barThreshold) {
      return;
    }
    if (wantPx < TINY_PX) {
      this.queueMovingLine(line, panX, scale, viewLeft, viewRight, {
        isTilted: false,
        lo: 1,
        hi: 1,
        dir: 0,
        finer: 0,
      });
      return;
    }
    const isWideLine = line.wide * scale > (viewRight - viewLeft) * 0.8;
    const { atlas } = this.store;
    const stampKey = atlas.epoch * 1e5 + atlas.token + scale * 1e-3;
    if (!isWideLine && this.lineSeen[line.id] === stampKey) {
      return;
    }
    this.lineSeen[line.id] = isWideLine ? 0 : stampKey;

    const { f32, u32 } = this.instances;
    const isNativeZoom = Math.abs(scale - this.letters.density) <= 0.001;
    const end = line.start + line.count;
    for (let at = line.start; at < end; at++) {
      const x = panX + (f32[at * 4] ?? 0) * scale;
      if (isWideLine && (x > viewRight + wantPx || x < viewLeft - wantPx * 6)) {
        continue;
      }
      const glyphId = (u32[at * 4 + 2] ?? 0) & 0xfffff;
      this.queueExactGlyph(line.id, glyphId, x, scale, wantPx, isNativeZoom);
    }
  }

  private queueExactGlyph(
    lineId: number,
    glyphId: number,
    x: number,
    scale: number,
    wantPx: number,
    isNativeZoom: boolean,
  ): void {
    const glyph = this.letters.glyphs[glyphId] as Glyph;
    if (glyph.isColor && !isNativeZoom) {
      this.singleGlyph[0] = glyphId;
      this.queueSteps(this.singleGlyph, scale, { lo: 1, hi: 1, dir: 0, finer: 0 });
      return;
    }
    const { atlas } = this.store;
    const frameId = atlas.frame;
    const phase = Math.floor(x * 4 + 0.5) & 3;
    const exactAt = glyphId * 4 + phase;
    const existing = atlas.exactSlots[exactAt];
    if (existing?.token === atlas.token) {
      existing.pg.used = frameId;
      return;
    }
    this.lineSeen[lineId] = 0;
    if (this.exactStamp[exactAt] === frameId) {
      return;
    }
    this.exactStamp[exactAt] = frameId;
    this.store.queue.push({
      glyph,
      rung: -1,
      px: wantPx,
      phase,
      exactAt,
      priority: 0,
      neededPx: wantPx,
    });
  }

  private advanceSpareCursor(all: readonly Glyph[]): void {
    while (this.primeAt === 0) {
      while (this.spareAt < all.length && all[this.spareAt]?.rungs[this.spareRung] !== undefined) {
        this.spareAt++;
      }
      if (this.spareAt < all.length) {
        return;
      }
      this.spareAt = 0;
      this.spareRung--;
      if (this.spareRung < 0) {
        this.spareRung = 0;
        this.primeAt = 1;
        return;
      }
    }
  }

  private primeSpareGlyphs(all: readonly Glyph[], budgetMs: number): boolean {
    const started = performance.now();
    this.store.resetPrime();
    while (this.primeAt <= all.length) {
      this.store.prime(all[this.primeAt - 1] as Glyph);
      this.primeAt++;
      if (this.primeAt % 24 === 0) {
        this.store.settle();
        if (performance.now() - started > budgetMs) {
          return false;
        }
      }
    }
    this.store.settle();
    this.primeAt = 0;
    this.spareRung = -2;
    this.store.atlas.enough();
    return true;
  }

  private queueSpareBatch(all: readonly Glyph[], budgetMs: number): void {
    const { atlas } = this.store;
    atlas.frame++;
    this.store.queue.length = 0;
    const rung = this.spareRung;
    for (let at = this.spareAt; at < all.length && this.store.queue.length < 300; at++) {
      const glyph = all[at] as Glyph;
      if (!glyph.rungs[rung]) {
        this.store.queue.push({
          glyph,
          rung,
          px: 2 ** (rung + 1),
          phase: 0,
          exactAt: -1,
          priority: 2,
          neededPx: 0,
        });
      }
    }
    atlas.isMoving = false;
    this.store.work(budgetMs, "base");
    this.letters.noteEviction(atlas.evicted);
  }
}

function bestAvailablePx(glyph: Glyph): number {
  let best = glyph.lastExact?.px ?? 0;
  for (const slot of glyph.rungs) {
    if (slot && slot.px > best) {
      best = slot.px;
    }
  }
  return best;
}
