// Chooses which letter pictures are needed for the visible part of a board (four quarter-pixel
// exact phases at rest, unhinted size steps while moving, and small base pictures during idle time).
import { PLACE, type Places, TIE } from "#engine/places";
import type { CompiledLine } from "#web/letters/compile";
import { isLineVisible, type SeenChunk } from "#web/letters/gl";
import type { Letters } from "#web/letters/letters";
import { type Glyph, type GlyphStore, RUNGS, rungOf, SIZES, type Want } from "#web/letters/store";
import type { Table } from "#web/letters/table";

const TINY_PX = 7;
/**
 * From the side, some letters are nearer than from the front. With the pictures for letters so many times as large, all
 * of them are sharp.
 */
export const FINER = 1.4;
const HALF = 0.5 + TIE;

export interface MotionPlan {
  readonly movingNow: boolean;
  readonly primaryScale: number;
  readonly dir: number;
  readonly isAside?: boolean;
}

export class GlyphPlanner {
  private finer = 1;
  blankCount = 0;
  softCount = 0;

  private readonly letters: Letters;
  private readonly store: GlyphStore;
  private readonly instances: Table;

  /** In which picture each step of each letter was asked for the last time. */
  private stepStamp = new Int32Array(4096 * RUNGS);
  /** What this picture has asked for already: which place it gets, and its size. */
  private readonly asked = new Map<number, number>();
  /** The steps that this picture has only asked for ahead of time. */
  private readonly ahead = new Map<number, Want>();
  /** All that this picture shows with letters, from the largest scale to the smallest. */
  private lettered: readonly { readonly glyphs: Uint32Array; readonly scale: number }[] = [];
  private knownGlyphs = 0;
  private spareRung = -1;
  private spareAt = 0;
  private primeAt = 0;

  constructor(letters: Letters, store: GlyphStore, instances: Table) {
    this.letters = letters;
    this.store = store;
    this.instances = instances;
  }

  ensureCapacity(): void {
    const total = this.letters.glyphs.length;
    if (total > this.knownGlyphs) {
      const { atlas } = this.store;
      for (let id = this.knownGlyphs; id < total; id++) {
        atlas.registerGlyph(this.letters.glyphs[id] as Glyph);
      }
      this.knownGlyphs = total;
      if (this.spareRung < -1) {
        this.spareRung = -1;
        this.spareAt = 0;
        this.primeAt = 0;
      }
    }
    if (total * RUNGS > this.stepStamp.length) {
      let size = this.stepStamp.length;
      while (size < total * RUNGS) {
        size *= 2;
      }
      this.stepStamp = new Int32Array(size);
    }
  }

  queueVisible(
    visibleChunks: readonly SeenChunk[],
    { data }: Places,
    wide: number,
    high: number,
    { movingNow, dir, isAside }: MotionPlan,
    barThreshold: number,
  ): void {
    this.finer = isAside ? FINER : 1;
    this.asked.clear();
    this.ahead.clear();
    const scaleOf = ({ row }: SeenChunk): number => Math.abs(data[row * PLACE + 3] ?? 1);
    // Far away, most letters are only bars, and those need no pictures.
    const lettered = visibleChunks.filter(
      (seen) => seen.chunk.lines.length > 0 && seen.chunk.size * scaleOf(seen) >= barThreshold,
    );
    // With more sizes than a letter has places, the smallest go without.
    lettered.sort((one, other) => scaleOf(other) - scaleOf(one));
    this.lettered = lettered.map((seen) => ({ glyphs: seen.chunk.glyphs, scale: scaleOf(seen) }));
    for (const seen of lettered) {
      if (!movingNow) {
        this.queueChunkExact(seen, data, wide, high, barThreshold);
      } else if (lettered.length <= 12) {
        this.queueChunkMoving(seen, data, wide, high, dir, barThreshold);
      } else {
        const scale = Math.abs(data[seen.row * PLACE + 3] ?? 1);
        this.queueSteps(seen.chunk.glyphs, scale, dir, barThreshold);
      }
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
    { chunk, row }: SeenChunk,
    data: Float32Array,
    wide: number,
    high: number,
    barThreshold: number,
  ): void {
    const base = row * PLACE;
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
    { chunk, row }: SeenChunk,
    data: Float32Array,
    wide: number,
    high: number,
    dir: number,
    barThreshold: number,
  ): void {
    const base = row * PLACE;
    const scale = Math.abs(data[base + 3] ?? 1);
    const panX = data[base] ?? 0;
    const clipLeft = Math.max(0, data[base + 4] ?? 0);
    const clipRight = Math.min(wide, data[base + 6] ?? wide);
    for (const line of chunk.lines) {
      if (isLineVisible(line, data, base, wide, high)) {
        this.queueMovingLine(line, panX, scale, clipLeft, clipRight, dir, barThreshold);
      }
    }
  }

  private queueSteps(set: Uint32Array, scale: number, dir: number, barThreshold: number): void {
    let [size, step] = [0, 0];
    for (const id of set) {
      const { style } = this.letters.glyphs[id] as Glyph;
      if (style.size !== size) {
        [size, step] = [style.size, this.stepFor(style.size * scale)];
      }
      if (size * scale >= barThreshold) {
        this.queueStep(id, size * scale, step, dir);
      }
    }
  }

  private stepFor(wantPx: number): number {
    return rungOf(wantPx * this.finer);
  }

  private queueStep(id: number, wantPx: number, rung: number, dir: number): void {
    const [at, { frame }] = [id * RUNGS + rung, this.store.atlas];
    if (this.stepStamp[at] === frame) {
      return;
    }
    this.stepStamp[at] = frame;
    const glyph = this.letters.glyphs[id] as Glyph;
    const existing = glyph.rungs[rung];
    const ahead = this.ahead.get(at);
    if (existing) {
      existing.pg.used = frame;
    } else if (ahead) {
      // A larger size has asked for it ahead of time, and this one needs it now.
      ahead.priority = 0;
      ahead.neededPx = wantPx;
    } else {
      this.store.queue.push({
        glyph,
        rung,
        px: 2 ** (rung + 1),
        phase: 0,
        exactAt: -1,
        priority: 0,
        neededPx: wantPx,
      });
    }
    if (dir !== 0) {
      this.prefetchNextRung(glyph, rung + dir, dir, wantPx);
    }
  }

  private prefetchNextRung(glyph: Glyph, nextR: number, dir: number, wantPx: number): void {
    if (nextR < 0 || nextR >= RUNGS || glyph.rungs[nextR]) {
      return;
    }
    const frac = ((Math.log2(Math.max(1e-3, wantPx)) % 1) + 1) % 1;
    const isApproaching = dir > 0 ? frac > 0.45 : frac < 0.55;
    const at = glyph.id * RUNGS + nextR;
    if (isApproaching && this.stepStamp[at] !== this.store.atlas.frame) {
      const want: Want = {
        glyph,
        rung: nextR,
        px: 2 ** (nextR + 1),
        phase: 0,
        exactAt: -1,
        priority: 1,
        neededPx: wantPx,
      };
      this.ahead.set(at, want);
      this.store.queue.push(want);
    }
  }

  private queueMovingLine(
    line: CompiledLine,
    panX: number,
    scale: number,
    viewLeft: number,
    viewRight: number,
    dir: number,
    barThreshold = 0,
  ): void {
    const margin = line.size * scale;
    if (barThreshold > 0 && margin < barThreshold) {
      return;
    }
    // All letters of a line are as large as each other.
    const step = this.stepFor(margin);
    const { f32, u32 } = this.instances;
    const end = line.start + line.count;
    for (let at = line.start; at < end; at++) {
      const x = panX + (f32[at * 4] ?? 0) * scale;
      if (x <= viewRight + margin && x >= viewLeft - margin * 6) {
        this.queueStep((u32[at * 4 + 2] ?? 0) & 0xfffff, margin, step, dir);
      }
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
      this.queueMovingLine(line, panX, scale, viewLeft, viewRight, 0);
      return;
    }
    const isWideLine = line.wide * scale > (viewRight - viewLeft) * 0.8;
    const { atlas } = this.store;
    const stampKey = atlas.epoch * 1e5 + atlas.token + scale * 1e-3;
    if (!isWideLine && line.seen === stampKey) {
      return;
    }
    line.seen = isWideLine ? 0 : stampKey;

    const { f32, u32 } = this.instances;
    const isNativeZoom = Math.abs(scale - this.letters.density) <= 0.001;
    const end = line.start + line.count;
    for (let at = line.start; at < end; at++) {
      const x = panX + (f32[at * 4] ?? 0) * scale;
      if (isWideLine && (x > viewRight + wantPx || x < viewLeft - wantPx * 6)) {
        continue;
      }
      const glyphId = (u32[at * 4 + 2] ?? 0) & 0xfffff;
      this.queueExactGlyph(line, glyphId, x, wantPx, isNativeZoom);
    }
  }

  private queueExactGlyph(
    line: CompiledLine,
    glyphId: number,
    x: number,
    wantPx: number,
    isNativeZoom: boolean,
  ): void {
    const glyph = this.letters.glyphs[glyphId] as Glyph;
    if (!this.canBeExact(glyph, wantPx, isNativeZoom)) {
      this.queueStepOf(line, glyph, wantPx);
      return;
    }
    const { atlas } = this.store;
    const phase = Math.floor(x * 4 + 0.5) & 3;
    const first = (glyphId * 4 + phase) * SIZES;
    let exactAt = -1;
    for (let at = first; at < first + SIZES; at++) {
      const slot = atlas.exactSlots[at];
      const made = slot?.token === atlas.token ? slot : undefined;
      // Where a smaller size has to go, its picture is still there until the new one is made.
      const px = this.asked.get(at) ?? made?.px;
      if (px === undefined) {
        exactAt = exactAt < 0 ? at : exactAt;
      } else if (Math.abs(px - wantPx) <= 0.05) {
        if (made && !this.asked.has(at)) {
          made.pg.used = atlas.frame;
        } else {
          line.seen = 0;
        }
        return;
      }
    }
    if (exactAt < 0) {
      exactAt = this.smallestBelow(wantPx, glyph, first);
      if (exactAt < 0) {
        this.queueStepOf(line, glyph, wantPx);
        return;
      }
      // Lines that had this place believe that all their letters are there. Now they ask again.
      atlas.epoch++;
    }
    line.seen = 0;
    this.asked.set(exactAt, wantPx);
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

  /**
   * Whether a letter can have a picture of exactly this size. Where no sheet has room for that, a smaller picture would never
   * count as this size, and we would ask for it without end.
   */
  private canBeExact(glyph: Glyph, wantPx: number, isNativeZoom: boolean): boolean {
    return (!glyph.isColor || isNativeZoom) && this.store.largestPx(glyph, wantPx) >= wantPx - 0.05;
  }

  /**
   * Which of a letter's places, all taken, a larger size gets: that of the smallest one which nobody sees now, or else of
   * the smallest. Larger sizes come first in each picture, so whatever is smaller has not had its turn yet.
   */
  private smallestBelow(wantPx: number, glyph: Glyph, first: number): number {
    let [best, bestPx, isBestSeen] = [-1, wantPx - 0.05, true];
    for (let at = first; at < first + SIZES; at++) {
      const px = this.asked.get(at) ?? this.store.atlas.exactSlots[at]?.px ?? wantPx;
      if (px >= wantPx - 0.05) {
        continue;
      }
      const isSeen = this.isSeen(glyph, px);
      if (isSeen === isBestSeen ? px < bestPx : isBestSeen) {
        [best, bestPx, isBestSeen] = [at, px, isSeen];
      }
    }
    return best;
  }

  /** Whether this picture shows a letter in this size. */
  private isSeen({ id, style }: Glyph, px: number): boolean {
    return this.lettered.some(
      ({ glyphs, scale }) => Math.abs(style.size * scale - px) <= 0.05 && glyphs.includes(id),
    );
  }

  /** A step for a letter at rest. Until it's there, its line asks again in each picture. */
  private queueStepOf(line: CompiledLine, glyph: Glyph, wantPx: number): void {
    const rung = this.stepFor(wantPx);
    this.queueStep(glyph.id, wantPx, rung, 0);
    if (!glyph.rungs[rung]) {
      line.seen = 0;
    }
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
