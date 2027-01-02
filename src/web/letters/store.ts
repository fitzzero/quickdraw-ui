// Draws missing letter pictures on the 2D canvas at their CSS size (scaled via `setTransform`),
// learns how much a letter costs on this machine, and uploads finished rows to `Atlas`.
import {
  Atlas,
  type AtlasPage,
  COLOR_HIGH,
  COLOR_WIDE,
  type Glyph,
  type InkBox,
  MASK_HIGH,
  MASK_WIDE,
  RUNGS,
  rungOf,
  SIZES,
  type Slot,
} from "#web/letters/atlas";
import { type FontStyle, setContextFont } from "#web/letters/units";

export {
  type AtlasPage,
  COLOR_HIGH,
  COLOR_WIDE,
  type Glyph,
  type InkBox,
  MASK_HIGH,
  MASK_WIDE,
  RUNGS,
  rungOf,
  SIZES,
  type Slot,
};

const SHEET_WIDE = 2048;
const SHEET_HIGH = 704;
const SCRATCH_UNIT = 7;

export interface Want {
  readonly glyph: Glyph;
  readonly rung: number;
  readonly px: number;
  readonly phase: number;
  readonly exactAt: number;
  /** 0: needed in this picture, 1: soon, 2: some day. */
  priority: 0 | 1 | 2;
  neededPx: number;
}

interface RowBatch {
  readonly y: number;
  wide: number;
  high: number;
  readonly cls: string;
  readonly items: { readonly want: Want; readonly slot: Slot }[];
}

interface DrawJob {
  readonly want: Want;
  readonly x: number;
  readonly y: number;
  readonly slot: Slot;
}

type SurfaceMode = 0 | 1 | 2;
type RenderingMode = "auto" | "geometricPrecision";

const modeOf = ({ isColor, isOnWhite }: Glyph): SurfaceMode => (isColor ? 1 : isOnWhite ? 2 : 0);

export class GlyphStore {
  readonly atlas: Atlas;
  readonly queue: Want[] = [];

  private readonly gl: WebGL2RenderingContext;
  private readonly context: CanvasRenderingContext2D;
  private readonly opticalCache = new Map<string, boolean>();
  private perCost = 0.06;
  private primeStyle: FontStyle | undefined;

  constructor(gl: WebGL2RenderingContext, context: CanvasRenderingContext2D, density: number) {
    this.gl = gl;
    this.context = context;
    this.atlas = new Atlas(gl, density);
  }

  /** Rasterizes queued pictures until `budgetMs` runs out. Returns true when nothing is left. */
  work(budgetMs: number, exactClass: string): boolean {
    const { queue } = this;
    if (queue.length === 0) {
      return true;
    }
    const started = performance.now();
    if (queue.length > 1) {
      for (const item of queue) {
        this.boundsOf(item.glyph);
      }
      queue.sort(compareWants);
    }
    let stamp = started;
    while (queue.length > 0) {
      const remaining = budgetMs - (stamp - started);
      if (stamp !== started && remaining < budgetMs * 0.2) {
        break;
      }
      const limit = budgetMs > 100 ? 1e9 : Math.min(36, Math.max(4, remaining / this.perCost));
      const cost = this.runBatch(exactClass, limit);
      const now = performance.now();
      if (cost > 0) {
        const observed = (now - stamp) / cost;
        this.perCost =
          observed > this.perCost
            ? this.perCost * 0.4 + observed * 0.6
            : this.perCost * 0.9 + observed * 0.1;
      }
      stamp = now;
    }
    return queue.length === 0;
  }

  prime(glyph: Glyph): void {
    const { context } = this;
    if (this.primeStyle !== glyph.style) {
      setTextRendering(context, "auto");
      setContextFont(context, glyph.style.cssFont, glyph.style.lang);
      this.primeStyle = glyph.style;
    }
    context.direction = glyph.isRtl ? "rtl" : "ltr";
    const scale = 10 / glyph.style.size;
    context.setTransform(scale, 0, 0, scale, 2, 14);
    context.fillText(glyph.text, 0, 0);
  }

  resetPrime(): void {
    this.primeStyle = undefined;
  }

  settle(): void {
    this.context.getImageData(0, 0, 1, 1);
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.clearRect(0, 0, 32, 32);
  }

  close(): void {
    this.atlas.close();
  }

  boundsOf(glyph: Glyph): InkBox {
    if (glyph.bounds) {
      return glyph.bounds;
    }
    const at100 = this.measureBoundsAt(glyph, 100);
    if (!this.isOptical(glyph.style)) {
      glyph.bounds = at100;
      return at100;
    }
    const atCss = this.measureBoundsAt(glyph, glyph.style.size);
    const tol = 1 / glyph.style.size;
    const merged: InkBox = [
      atCss[0] - tol > at100[0] ? atCss[0] : at100[0],
      atCss[1] - tol > at100[1] ? atCss[1] : at100[1],
      atCss[2] - tol > at100[2] ? atCss[2] : at100[2],
      atCss[3] - tol > at100[3] ? atCss[3] : at100[3],
    ];
    glyph.bounds = merged;
    return merged;
  }

  private measureBoundsAt(glyph: Glyph, px: number): InkBox {
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    const fontAtPx = glyph.style.cssFont.replace(`${glyph.style.size}px`, `${px}px`);
    setContextFont(context, fontAtPx, glyph.style.lang);
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    context.direction = glyph.isRtl ? "rtl" : "ltr";
    const m = context.measureText(glyph.text);
    const right = Math.max(m.actualBoundingBoxRight, m.width);
    return [
      Math.max(0, m.actualBoundingBoxLeft) / px,
      Math.max(0.05, right) / px,
      Math.max(0.1, m.actualBoundingBoxAscent) / px,
      Math.max(0.05, m.actualBoundingBoxDescent) / px,
    ];
  }

  private isOptical(style: FontStyle): boolean {
    const cached = this.opticalCache.get(style.cssFont);
    if (cached !== undefined) {
      return cached;
    }
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    const font100 = style.cssFont.replace(`${style.size}px`, "100px");
    const ratio = (sample: string): number => {
      setContextFont(context, style.cssFont, style.lang);
      const cssW = context.measureText(sample).width / style.size;
      setContextFont(context, font100, style.lang);
      const bigW = context.measureText(sample).width / 100;
      return bigW > 0 ? Math.abs(cssW / bigW - 1) : 0;
    };
    const optical = ratio("Hamburgefonstiv 0123") > 0.004 || ratio("\u{1f642}") > 0.004;
    this.opticalCache.set(style.cssFont, optical);
    return optical;
  }

  private runBatch(exactClass: string, costLimit: number): number {
    const top = this.queue.at(-1);
    if (!top) {
      return 0;
    }
    const mode = modeOf(top.glyph);
    const { rows, jobs, cost } = this.planBatch(mode, exactClass, costLimit);
    this.drawSheetRows(mode, rows, jobs);
    this.uploadSheetRows(mode === 1, rows);
    return cost;
  }

  private planBatch(
    mode: SurfaceMode,
    exactClass: string,
    costLimit: number,
  ): { rows: RowBatch[]; jobs: DrawJob[]; cost: number } {
    const { queue, atlas } = this;
    const isColor = mode === 1;
    const rows: RowBatch[] = [];
    const jobs: DrawJob[] = [];
    let [x, y, rowHigh, cost] = [0, 0, 0, 0];
    let row: RowBatch | undefined;

    while (queue.length > 0 && cost < costLimit) {
      const want = queue.at(-1) as Want;
      if (modeOf(want.glyph) !== mode) {
        break;
      }
      const cls = slotClassOf(want, exactClass, isColor);
      const sized = this.sizeSlot(want, mode);
      if (row && (x + sized.wide > 1024 || row.cls !== cls)) {
        y += rowHigh;
        [x, rowHigh] = [0, 0];
        row = undefined;
      }
      if (y + sized.high > SHEET_HIGH) {
        break;
      }
      if (!row) {
        row = { y, wide: 0, high: 0, cls, items: [] };
        rows.push(row);
      }
      queue.pop();
      const slot: Slot = {
        ...sized,
        pg: atlas.maskPages[0] as AtlasPage,
        u: x,
        v: 0,
        token: want.rung < 0 ? atlas.token : 0,
      };
      row.items.push({ want, slot });
      jobs.push({ want, x, y, slot });
      x += slot.wide;
      rowHigh = Math.max(rowHigh, slot.high);
      row.wide = x;
      row.high = rowHigh;
      cost += Math.max(1, want.glyph.text.length * 0.7) + (slot.wide * slot.high) / 500;
    }
    return { rows, jobs, cost };
  }

  /** How large a picture of this letter can really be, when somebody wants it in `wantPx`: no larger than its sheet. */
  largestPx(glyph: Glyph, wantPx: number): number {
    const { isColor } = glyph;
    const maxWide = (isColor ? COLOR_WIDE : SHEET_WIDE) - 8;
    const maxHigh = (isColor ? COLOR_HIGH : SHEET_HIGH) - 8;
    const [left, right, ascent, descent] = this.boundsOf(glyph);
    const most = Math.min(maxWide / (left + right), maxHigh / (ascent + descent));
    return Math.min(wantPx, most, isColor ? 128 : most);
  }

  private sizeSlot(
    want: Want,
    mode: SurfaceMode,
  ): Pick<Slot, "wide" | "high" | "ox" | "oy" | "px" | "kind"> {
    const maxWide = mode === 1 ? COLOR_WIDE : SHEET_WIDE;
    const box = this.boundsOf(want.glyph);
    const px = this.largestPx(want.glyph, want.px);
    const ox = Math.floor(-box[0] * px) - 1;
    const oy = -Math.ceil(box[2] * px) - 1;
    const wide = Math.min(maxWide, Math.ceil((box[0] + box[1]) * px) + 4);
    const high = Math.ceil(box[3] * px) - oy + 1;
    return { wide, high, ox, oy, px, kind: mode };
  }

  private drawSheetRows(
    mode: SurfaceMode,
    rows: readonly RowBatch[],
    jobs: readonly DrawJob[],
  ): void {
    const { context } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    for (const row of rows) {
      if (mode === 1) {
        context.clearRect(0, row.y, row.wide, row.high);
      } else {
        context.fillStyle = mode === 2 ? "#fff" : "#000";
        context.fillRect(0, row.y, row.wide, row.high);
      }
    }
    context.fillStyle = mode === 2 ? "#000" : "#fff";
    let rendering: RenderingMode | "" = "";
    let activeStyle: FontStyle | undefined;
    for (const { want, x, y, slot } of jobs) {
      const targetRendering: RenderingMode = want.rung >= 0 ? "geometricPrecision" : "auto";
      if (targetRendering !== rendering) {
        setTextRendering(context, targetRendering);
        rendering = targetRendering;
      }
      if (activeStyle !== want.glyph.style) {
        setContextFont(context, want.glyph.style.cssFont, want.glyph.style.lang);
        activeStyle = want.glyph.style;
      }
      context.direction = want.glyph.isRtl ? "rtl" : "ltr";
      const scale = slot.px / want.glyph.style.size;
      context.setTransform(scale, 0, 0, scale, x - slot.ox + want.phase / 4, y - slot.oy);
      context.fillText(want.glyph.text, 0, 0);
    }
  }

  private uploadSheetRows(isColor: boolean, rows: readonly RowBatch[]): void {
    const { gl, context, atlas } = this;
    for (const row of rows) {
      const placed = atlas.alloc(row.wide, row.high, row.cls, isColor);
      gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, isColor ? atlas.colorTexture : atlas.maskTexture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, isColor);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, row.y);
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        placed.u,
        placed.v,
        placed.pg.layer,
        row.wide,
        row.high,
        1,
        isColor ? gl.RGBA : gl.RED,
        gl.UNSIGNED_BYTE,
        context.canvas,
      );
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

      for (const { want, slot } of row.items) {
        const finalSlot: Slot = { ...slot, pg: placed.pg, u: slot.u + placed.u, v: placed.v };
        atlas.recordSlot(want.glyph, want.rung, want.exactAt, finalSlot);
      }
    }
  }
}

function slotClassOf(want: Want, exactClass: string, isColor: boolean): string {
  if (want.rung < 0) {
    return exactClass;
  }
  if (want.priority === 2) {
    return "base";
  }
  return isColor || want.rung < 6 ? "small" : "big";
}

function setTextRendering(context: CanvasRenderingContext2D, value: RenderingMode): void {
  const withRendering = context as CanvasRenderingContext2D & { textRendering?: RenderingMode };
  if ("textRendering" in withRendering) {
    withRendering.textRendering = value;
  }
}

function compareWants(one: Want, other: Want): number {
  if (one.priority !== other.priority) {
    return other.priority - one.priority;
  }
  const modeDiff = modeOf(one.glyph) - modeOf(other.glyph);
  if (modeDiff !== 0) {
    return modeDiff;
  }
  if (one.rung !== other.rung) {
    return other.rung - one.rung;
  }
  if (one.glyph.style.id !== other.glyph.style.id) {
    return one.glyph.style.id - other.glyph.style.id;
  }
  if (one.px !== other.px) {
    return one.px - other.px;
  }
  return glyphHeightPx(one) - glyphHeightPx(other);
}

function glyphHeightPx({ glyph, px }: Want): number {
  const box = glyph.bounds;
  return ((box?.[2] ?? 1) + (box?.[3] ?? 0.3)) * px;
}
