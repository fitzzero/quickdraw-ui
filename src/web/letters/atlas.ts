// WebGL2 `TEXTURE_2D_ARRAY` layers and GPU lookup tables (`uR` size steps and `uE` quarter-pixel
// exact slots) for single-letter masks and color emoji.
import { Table } from "#web/letters/table";
import type { FontStyle } from "#web/letters/units";

export const MASK_WIDE = 2048;
export const MASK_HIGH = 1024;
export const COLOR_WIDE = 1024;
export const COLOR_HIGH = 512;
export const RUNGS = 9;
/**
 * So many sizes of a letter can be sharp at the same time, on the same quarter of a pixel: on a page, in the small pictures
 * beside a part, and in the window.
 */
export const SIZES = 4;

const SCRATCH_UNIT = 7;
const MAX_MASK_LAYERS = 20;
const MAX_COLOR_LAYERS = 8;

const floatScratch = new Float32Array(1);
const uintScratch = new Uint32Array(floatScratch.buffer);
const floatBits = (value: number): number => {
  floatScratch[0] = value;
  return uintScratch[0] ?? 0;
};

export const rungOf = (px: number): number =>
  Math.max(0, Math.min(RUNGS - 1, Math.ceil(Math.log2(Math.max(1e-3, px)) - 0.03) - 1));

interface Shelf {
  readonly y: number;
  readonly high: number;
  x: number;
}

interface Owned {
  readonly glyph: Glyph;
  readonly rung: number;
  readonly exactAt: number;
}

export interface AtlasPage {
  readonly layer: number;
  readonly isColor: boolean;
  cls: string;
  y: number;
  shelves: Shelf[];
  owned: Owned[];
  used: number;
}

export interface Slot {
  pg: AtlasPage;
  u: number;
  readonly v: number;
  readonly wide: number;
  readonly high: number;
  readonly ox: number;
  readonly oy: number;
  readonly px: number;
  /** 0: light-ink mask (r), 1: color emoji (rgba), 2: dark-ink mask (1 - r). */
  readonly kind: 0 | 1 | 2;
  readonly token: number;
}

export type InkBox = readonly [left: number, right: number, ascent: number, descent: number];

export interface Glyph {
  readonly id: number;
  readonly style: FontStyle;
  readonly text: string;
  readonly isColor: boolean;
  readonly isOnWhite: boolean;
  readonly isRtl: boolean;
  bounds: InkBox | undefined;
  readonly rungs: (Slot | undefined)[];
  lastExact: Slot | undefined;
}

export class Atlas {
  readonly rungsTable: Table;
  readonly exactTable: Table;
  readonly maskPages: AtlasPage[] = [];
  readonly colorPages: AtlasPage[] = [];
  maskTexture: WebGLTexture | null = null;
  colorTexture: WebGLTexture | null = null;
  maskLayers = 0;
  colorLayers = 0;
  readonly exactSlots: (Slot | undefined)[] = [];
  frame = 0;
  epoch = 1;
  token = 1;
  evicted = 0;
  grown = 0;
  isMoving = false;

  private readonly gl: WebGL2RenderingContext;
  private readonly density: number;

  constructor(gl: WebGL2RenderingContext, density: number) {
    this.gl = gl;
    this.density = density;
    this.rungsTable = new Table(gl, 64);
    this.exactTable = new Table(gl, 16);
    const initialMask = density >= 3 ? 8 : density >= 2 ? 7 : 6;
    const initialColor = density >= 3 ? 4 : 3;
    this.reserve(initialMask, initialColor);
  }

  get memoryBytes(): number {
    const maskBytes = MASK_WIDE * MASK_HIGH * this.maskLayers;
    const colorBytes = COLOR_WIDE * COLOR_HIGH * this.colorLayers * 4;
    return maskBytes + colorBytes + this.rungsTable.bytes + this.exactTable.bytes;
  }

  reserve(mask: number, color: number): void {
    while (this.maskLayers < mask && this.grow(false, mask)) {
      // Allocated up to target.
    }
    while (this.colorLayers < color && this.grow(true, color)) {
      // Allocated up to target.
    }
  }

  enough(): void {
    const baseMask = this.maskPages.filter((pg) => pg.cls === "base").length;
    const baseColor = this.colorPages.filter((pg) => pg.cls === "base").length;
    const extraMask = this.density >= 2 ? 5 : 4;
    const extraColor = this.density >= 3 ? 3 : 2;
    this.reserve(baseMask + extraMask, baseColor + extraColor);
  }

  registerGlyph(glyph: Glyph): void {
    this.rungsTable.room((glyph.id + 1) * RUNGS);
    this.exactTable.room((glyph.id + 1) * 4 * SIZES);
  }

  dropOldExact(keepClass: string): void {
    for (const pages of [this.maskPages, this.colorPages]) {
      for (const pg of pages) {
        if (pg.cls.startsWith("e") && pg.cls !== keepClass && pg.used < this.frame) {
          this.freePage(pg);
        }
      }
    }
  }

  recordSlot(glyph: Glyph, rung: number, exactAt: number, slot: Slot): void {
    if (rung >= 0) {
      glyph.rungs[rung] = slot;
    } else {
      this.exactSlots[exactAt] = slot;
      this.exactTable.room(exactAt + 1);
      packSlot(this.exactTable, exactAt, slot);
      glyph.lastExact = slot;
    }
    slot.pg.owned.push({ glyph, rung, exactAt: rung < 0 ? exactAt : -1 });
    this.fillRungs(glyph);
  }

  alloc(
    wide: number,
    high: number,
    cls: string,
    isColor: boolean,
  ): { pg: AtlasPage; u: number; v: number } {
    const pages = isColor ? this.colorPages : this.maskPages;
    const [pageWide, pageHigh] = isColor ? [COLOR_WIDE, COLOR_HIGH] : [MASK_WIDE, MASK_HIGH];
    for (const pg of pages) {
      if (pg.cls === cls) {
        const hit = tryPlaceOnPage(pg, wide, high, pageWide, pageHigh, this.frame);
        if (hit) {
          return hit;
        }
      }
    }
    const chosen = this.pickOrGrowPage(pages, isColor);
    chosen.cls = cls;
    return tryPlaceOnPage(chosen, wide, high, pageWide, pageHigh, this.frame) as {
      pg: AtlasPage;
      u: number;
      v: number;
    };
  }

  close(): void {
    if (this.maskTexture) {
      this.gl.deleteTexture(this.maskTexture);
    }
    if (this.colorTexture) {
      this.gl.deleteTexture(this.colorTexture);
    }
    this.rungsTable.close();
    this.exactTable.close();
  }

  private pickOrGrowPage(pages: AtlasPage[], isColor: boolean): AtlasPage {
    const empty = pages.find((pg) => pg.cls === "");
    if (empty) {
      return empty;
    }
    const idle = pages.filter((pg) => pg.used < this.frame && pg.cls !== "base");
    if (!this.isMoving || idle.length === 0) {
      const grown = this.grow(isColor);
      if (grown) {
        return grown;
      }
    }
    const pool = idle.length > 0 ? idle : pages;
    const currentExact = `e${this.token}`;
    const victim = pool.reduce((best, next) =>
      pageRank(next, currentExact) < pageRank(best, currentExact) ? next : best,
    );
    if (!victim.cls.startsWith("e") || victim.cls === currentExact) {
      this.evicted++;
    }
    this.freePage(victim);
    return victim;
  }

  private fillRungs(glyph: Glyph): void {
    this.rungsTable.room((glyph.id + 1) * RUNGS);
    const { rungs, lastExact } = glyph;
    for (let r = 0; r < RUNGS; r++) {
      let best = rungs[r] ?? rungs[r + 1];
      for (let dist = 1; !best && dist < RUNGS; dist++) {
        best = rungs[r - dist] ?? rungs[r + dist + 1];
      }
      if (!rungs[r] && lastExact && isCloserRung(lastExact.px, best?.px, 2 ** (r + 1))) {
        best = lastExact;
      }
      packSlot(this.rungsTable, glyph.id * RUNGS + r, best);
    }
  }

  private freePage(pg: AtlasPage): void {
    const { owned } = pg;
    pg.owned = [];
    pg.cls = "";
    pg.y = 0;
    pg.shelves = [];
    let droppedCurrentExact = false;
    for (const item of owned) {
      if (this.clearOwnedItem(pg, item)) {
        droppedCurrentExact = true;
      }
    }
    for (const item of owned) {
      this.fillRungs(item.glyph);
    }
    if (droppedCurrentExact) {
      this.epoch++;
    }
  }

  private clearOwnedItem(pg: AtlasPage, item: Owned): boolean {
    let dropped = false;
    if (item.exactAt >= 0) {
      const slot = this.exactSlots[item.exactAt];
      if (slot?.pg === pg) {
        this.exactSlots[item.exactAt] = undefined;
        if (slot.token === this.token) {
          this.exactTable.u32[item.exactAt * 4 + 1] = 0;
          this.exactTable.touch(item.exactAt, 1);
          dropped = true;
        }
      }
    } else if (item.glyph.rungs[item.rung]?.pg === pg) {
      item.glyph.rungs[item.rung] = undefined;
    }
    if (item.glyph.lastExact?.pg === pg) {
      item.glyph.lastExact = undefined;
    }
    return dropped;
  }

  private grow(isColor: boolean, targetLayers = 0): AtlasPage | undefined {
    const { gl } = this;
    const oldTexture = isColor ? this.colorTexture : this.maskTexture;
    const before = isColor ? this.colorLayers : this.maskLayers;
    const limit = isColor ? MAX_COLOR_LAYERS : MAX_MASK_LAYERS;
    const step = before < 4 ? before + 1 : before + (before >> 1);
    const next = Math.min(limit, targetLayers > 0 ? targetLayers : step);
    if (next <= before) {
      return undefined;
    }
    const [wide, high] = isColor ? [COLOR_WIDE, COLOR_HIGH] : [MASK_WIDE, MASK_HIGH];
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, isColor ? gl.RGBA8 : gl.R8, wide, high, next);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    if (oldTexture) {
      copyLayers(gl, oldTexture, before, wide, high);
      gl.deleteTexture(oldTexture);
      this.grown++;
    }

    const pages = isColor ? this.colorPages : this.maskPages;
    for (let layer = before; layer < next; layer++) {
      pages.push({ layer, isColor, cls: "", y: 0, shelves: [], owned: [], used: 0 });
    }
    if (isColor) {
      this.colorTexture = texture;
      this.colorLayers = next;
    } else {
      this.maskTexture = texture;
      this.maskLayers = next;
    }
    return pages[before];
  }
}

function copyLayers(
  gl: WebGL2RenderingContext,
  oldTexture: WebGLTexture,
  layers: number,
  wide: number,
  high: number,
): void {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
  for (let layer = 0; layer < layers; layer++) {
    gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, oldTexture, 0, layer);
    gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, 0, 0, wide, high);
  }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
}

function tryPlaceOnPage(
  pg: AtlasPage,
  wide: number,
  high: number,
  pageWide: number,
  pageHigh: number,
  frame: number,
): { pg: AtlasPage; u: number; v: number } | undefined {
  for (const shelf of pg.shelves) {
    if (shelf.high >= high && shelf.high <= high * 1.3 + 2 && shelf.x + wide <= pageWide) {
      const u = shelf.x;
      shelf.x += wide;
      pg.used = frame;
      return { pg, u, v: shelf.y };
    }
  }
  if (pg.y + high > pageHigh) {
    return undefined;
  }
  const v = pg.y;
  pg.shelves.push({ y: v, high, x: wide });
  pg.y += high;
  pg.used = frame;
  return { pg, u: 0, v };
}

function pageRank(pg: AtlasPage, currentExact: string): number {
  const tier =
    pg.cls === "base"
      ? 3
      : pg.cls === "small"
        ? 2
        : pg.cls.startsWith("e") && pg.cls !== currentExact
          ? 0
          : 1;
  return tier * 1e9 + pg.used;
}

function isCloserRung(candidatePx: number, currentPx: number | undefined, target: number): boolean {
  if (currentPx === undefined) {
    return true;
  }
  return Math.abs(Math.log2(candidatePx / target)) < Math.abs(Math.log2(currentPx / target));
}

function packSlot(table: Table, index: number, slot: Slot | undefined): void {
  const { u32 } = table;
  const at = index * 4;
  if (!slot) {
    if ((u32[at + 1] ?? 0) !== 0) {
      u32[at + 1] = 0;
      table.touch(index, 1);
    }
    return;
  }
  const word0 = (slot.u | (slot.v << 11) | (slot.pg.layer << 21) | ((slot.token & 63) << 26)) >>> 0;
  const word1 =
    (slot.wide | (slot.high << 12) | (slot.kind << 24) | ((slot.token >> 6) << 26)) >>> 0;
  const word2 = ((slot.ox & 0xffff) | (slot.oy << 16)) >>> 0;
  const word3 = floatBits(slot.px);
  if (
    u32[at] === word0 &&
    u32[at + 1] === word1 &&
    u32[at + 2] === word2 &&
    u32[at + 3] === word3
  ) {
    return;
  }
  u32[at] = word0;
  u32[at + 1] = word1;
  u32[at + 2] = word2;
  u32[at + 3] = word3;
  table.touch(index, 1);
}
