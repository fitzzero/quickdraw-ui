// The WebGL2 painter for boards and zooming views: compiles boxes and single-letter runs once into
// 16-byte GPU tables in back-to-front order, moves only the camera while panning or zooming, and
// spends a bounded time budget per frame making letter pictures.
import type { Frame, Painter } from "#engine/frame";
import type { Places } from "#engine/places";
import type { Shapes } from "#engine/shape";
import { buildTables, type Chunk, newShapeSnapshot, trackShapes } from "#web/letters/compile";
import {
  bind2D,
  bindArray,
  compileProgram,
  DONE,
  findVisibleChunks,
  inspectPlaces,
  lightOf,
  linkProgram,
  mergeSpans,
  UNIT_BOXES,
  UNIT_COLOR,
  UNIT_E,
  UNIT_L,
  UNIT_MASK,
  UNIT_PLACES,
  UNIT_R,
  UNIT_STYLES,
  type Uniforms,
  uploadPlaces,
} from "#web/letters/gl";
import type { Letters } from "#web/letters/letters";
import { GlyphPlanner, type MotionPlan } from "#web/letters/plan";
import { GlyphStore } from "#web/letters/store";
import { Table } from "#web/letters/table";

const MOVING_BUDGET_MS = 4;
const REST_BUDGET_MS = 8;

export interface BoardPainterOptions {
  readonly isClear?: boolean;
  /** Below this many screen pixels per em, draw one soft gray bar per line (0 disables). */
  readonly barsBelowPx?: number;
  readonly movingBudgetMs?: number;
  readonly restBudgetMs?: number;
}

export interface BoardStats {
  readonly grown: number;
  readonly blank: number;
  readonly soft: number;
  readonly letters: number;
  readonly boxes: number;
  readonly memoryBytes: number;
}

export interface BoardPainter extends Painter {
  readonly isSharp: () => boolean;
  readonly spare: (budgetMs?: number) => boolean;
  readonly stats: () => BoardStats;
  readonly reset: (letters: Letters, barsBelowPx?: number) => void;
  readonly close: () => void;
}

export function newBoardPainter(
  canvas: HTMLCanvasElement,
  letters: Letters,
  options: BoardPainterOptions = {},
): BoardPainter | undefined {
  const gl = canvas.getContext("webgl2", {
    alpha: options.isClear === true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "high-performance",
  });
  if (!gl || gl.isContextLost()) {
    return undefined;
  }
  const engine = new BoardPainterEngine(gl, letters, options);
  return {
    isReady: () => engine.isReady(),
    isSharp: () => engine.isSharp,
    spare: (ms) => engine.spare(ms),
    stats: () => engine.stats(),
    reset: (next, bars) => engine.reset(next, bars),
    paint: (frame) => engine.paint(frame),
    close: () => engine.close(),
  };
}

class BoardPainterEngine {
  isSharp = true;

  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly parallel: unknown;
  private readonly vao: WebGLVertexArrayObject;
  private readonly instances: Table;
  private readonly styles: Table;
  private readonly boxes: Table;
  private readonly snapshot = newShapeSnapshot();
  private readonly restScales = new Set<number>();
  private readonly movingBudgetMs: number;
  private readonly restBudgetMs: number;

  private letters: Letters;
  private store: GlyphStore;
  private planner: GlyphPlanner;
  private barThreshold: number;

  private uniforms: Uniforms | undefined;
  private isLinked = false;
  private placeRows = 0;
  private placeTexture: WebGLTexture | null = null;

  private compiledShapes: Shapes | undefined;
  private compiledVersion = -1;
  private chunks: Chunk[] = [];
  private allGlyphs: Uint32Array = new Uint32Array(0);

  private letterCount = 0;
  private boxCount = 0;
  private prevScale = 0;
  private wasMoving = false;
  private wasShown = false;

  constructor(gl: WebGL2RenderingContext, letters: Letters, options: BoardPainterOptions) {
    this.gl = gl;
    this.letters = letters;
    this.barThreshold = options.barsBelowPx ?? 0;
    this.movingBudgetMs = options.movingBudgetMs ?? MOVING_BUDGET_MS;
    this.restBudgetMs = options.restBudgetMs ?? REST_BUDGET_MS;
    this.program = compileProgram(gl);
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.vao = gl.createVertexArray();
    this.store = new GlyphStore(gl, letters.context, letters.density);
    this.instances = new Table(gl, 64);
    this.styles = new Table(gl, 4);
    this.boxes = new Table(gl, 16);
    this.planner = new GlyphPlanner(letters, this.store, this.instances);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  isReady(): boolean {
    return (
      this.isLinked || !this.parallel || this.gl.getProgramParameter(this.program, DONE) === true
    );
  }

  stats(): BoardStats {
    const { atlas } = this.store;
    return {
      grown: atlas.grown,
      blank: this.planner.blankCount,
      soft: this.planner.softCount,
      letters: this.letterCount,
      boxes: this.boxCount,
      memoryBytes: atlas.memoryBytes + this.instances.bytes + this.styles.bytes + this.boxes.bytes,
    };
  }

  spare(budgetMs = 8): boolean {
    return this.planner.spare(budgetMs);
  }

  reset(letters: Letters, barsBelowPx = this.barThreshold): void {
    this.store.close();
    this.letters.close();
    this.letters = letters;
    this.barThreshold = barsBelowPx;
    this.store = new GlyphStore(this.gl, letters.context, letters.density);
    this.planner = new GlyphPlanner(letters, this.store, this.instances);
    this.snapshot.reset();
    this.restScales.clear();
    this.compiledShapes = undefined;
    this.compiledVersion = -1;
    this.prevScale = 0;
    this.wasMoving = false;
    this.wasShown = false;
    this.isSharp = true;
  }

  paint(frame: Frame): void {
    if (!this.isLinked) {
      this.uniforms = linkProgram(this.gl, this.program);
      this.isLinked = true;
    }
    this.syncShapes(frame.shapes);
    const { atlas } = this.store;
    atlas.frame++;
    this.store.queue.length = 0;

    const motion = this.planMotion(frame.places);
    const visibleChunks = findVisibleChunks(this.chunks, frame.places, frame.wide, frame.high);
    this.planner.queueVisible(
      visibleChunks,
      this.chunks.length,
      this.allGlyphs,
      frame.places,
      frame.wide,
      frame.high,
      motion,
      this.barThreshold,
    );

    atlas.isMoving = motion.movingNow;
    const exactClass = `e${atlas.token}`;
    const budget = this.budgetForFrame(motion.movingNow);
    this.isSharp = this.store.work(budget, exactClass);
    this.wasShown = true;
    this.planner.countBacklog();
    if (this.isSharp && !motion.movingNow) {
      atlas.dropOldExact(exactClass);
    }
    this.letters.noteEviction(atlas.evicted);
    this.renderFrame(frame, visibleChunks);
  }

  close(): void {
    this.instances.close();
    this.styles.close();
    this.boxes.close();
    this.store.close();
    if (this.placeTexture) {
      this.gl.deleteTexture(this.placeTexture);
    }
    this.letters.close();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private budgetForFrame(movingNow: boolean): number {
    if (!this.wasShown && !movingNow) {
      return 1e9;
    }
    return movingNow ? this.movingBudgetMs : this.restBudgetMs;
  }

  private syncShapes(shapes: Shapes): void {
    const version = trackShapes(shapes);
    if (shapes === this.compiledShapes && version === this.compiledVersion) {
      this.planner.ensureCapacity();
      return;
    }
    this.compiledShapes = shapes;
    this.compiledVersion = version;
    if (this.snapshot.matches(shapes)) {
      this.planner.ensureCapacity();
      return;
    }
    this.snapshot.save(shapes);
    const built = buildTables(shapes, this.letters, this.instances, this.styles, this.boxes);
    this.chunks = built.chunks;
    this.allGlyphs = built.allGlyphs;
    this.letterCount = built.letterCount;
    this.boxCount = built.boxCount;
    this.planner.resetForScene(built.lineCount);
  }

  private planMotion(places: Places): MotionPlan {
    const { isMoving: movingNow, primaryScale, scales } = inspectPlaces(places, this.chunks);
    const dir = movingNow && this.prevScale > 0 ? Math.sign(primaryScale - this.prevScale) : 0;
    if (primaryScale > 0) {
      this.prevScale = primaryScale;
    }
    const { atlas } = this.store;
    if (movingNow) {
      this.wasMoving = true;
    } else if (this.wasMoving || !allKnown(scales, this.restScales)) {
      this.wasMoving = false;
      this.restScales.clear();
      for (const s of scales) {
        this.restScales.add(s);
      }
      atlas.token = (atlas.token % 4095) + 1;
    }
    return { movingNow, primaryScale, dir };
  }

  private renderFrame(
    { places, wide, high, ground }: Frame,
    visibleChunks: readonly Chunk[],
  ): void {
    const { gl } = this;
    const { atlas } = this.store;
    this.placeRows = uploadPlaces(gl, places, this.placeRows, (tex) => {
      this.placeTexture = tex;
    });
    this.instances.flush();
    this.styles.flush();
    this.boxes.flush();
    atlas.rungsTable.flush();
    atlas.exactTable.flush();

    gl.viewport(0, 0, wide, high);
    gl.clearColor(...lightOf(ground));
    gl.clear(gl.COLOR_BUFFER_BIT);

    const u = this.uniforms as Uniforms;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    bind2D(gl, UNIT_L, this.instances.texture);
    bind2D(gl, UNIT_R, atlas.rungsTable.texture);
    bind2D(gl, UNIT_E, atlas.exactTable.texture);
    bind2D(gl, UNIT_STYLES, this.styles.texture);
    bind2D(gl, UNIT_BOXES, this.boxes.texture);
    bind2D(gl, UNIT_PLACES, this.placeTexture);
    bindArray(gl, UNIT_MASK, atlas.maskTexture);
    bindArray(gl, UNIT_COLOR, atlas.colorTexture);

    gl.uniform1ui(u.uTok, atlas.token);
    gl.uniform2f(u.uScreen, wide, high);
    gl.uniform1f(u.uBarPx, this.barThreshold);

    for (const [drawStart, drawCount] of mergeSpans(visibleChunks)) {
      gl.uniform1i(u.uBase, drawStart);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drawCount);
    }
  }
}

const allKnown = (scales: readonly number[], known: ReadonlySet<number>): boolean =>
  scales.every((scale) => known.has(scale));
