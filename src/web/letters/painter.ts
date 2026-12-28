// The WebGL2 painter for boards and zooming views: compiles each layer of boxes and single-letter runs
// once into 16-byte GPU tables, moves only the camera while panning or zooming, and spends a bounded
// time budget per frame making letter pictures.
import type { Frame, Painter } from "#engine/frame";
import type { Places } from "#engine/places";
import { type Aside, AsidePainter } from "#web/letters/aside";
import { Blocks, type Layer } from "#web/letters/blocks";
import type { Block } from "#web/letters/compile";
import {
  bind2D,
  bindArray,
  chunksOf,
  compileProgram,
  DONE,
  findVisibleChunks,
  inspectPlaces,
  lightOf,
  linkProgram,
  mergeSpans,
  type SeenChunk,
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
/** However far away a box is, its edge is at least so thick, in CSS pixels. */
const LEAST_LINE = 0.65;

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

export interface BoardFrame extends Frame {
  /** What lies below `shapes`, from back to front. Whatever stays the same here costs next to nothing. */
  readonly layers?: readonly Layer[];
  /** Somebody looks from the side. Then all places are those on a flat board, and all of them are moving ones. */
  readonly aside?: Aside | undefined;
}

export interface BoardPainter extends Painter {
  readonly paint: (frame: BoardFrame) => void;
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
  /** For whoever looks from the side, once there was time to make it. */
  private aside: AsidePainter | undefined;
  private readonly parallel: unknown;
  private readonly vao: WebGLVertexArrayObject;
  private readonly instances: Table;
  private readonly styles: Table;
  private readonly boxes: Table;
  private readonly restScales = new Set<number>();
  private readonly movingBudgetMs: number;
  private readonly restBudgetMs: number;

  private letters: Letters;
  private blocks: Blocks;
  private store: GlyphStore;
  private planner: GlyphPlanner;
  private barThreshold: number;

  private uniforms: Uniforms | undefined;
  private isLinked = false;
  private placeRows = 0;
  private placeTexture: WebGLTexture | null = null;

  /** What the last picture was made of. */
  private layers: readonly Layer[] = [];
  private shown: readonly Block[] = [];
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
    this.blocks = new Blocks(letters, this.instances, this.styles, this.boxes);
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
      letters: this.shown.reduce((sum, { letterCount }) => sum + letterCount, 0),
      boxes: this.shown.reduce((sum, { boxCount }) => sum + boxCount, 0),
      memoryBytes: atlas.memoryBytes + this.instances.bytes + this.styles.bytes + this.boxes.bytes,
    };
  }

  spare(budgetMs = 8): boolean {
    if (!this.planner.spare(budgetMs)) {
      return false;
    }
    const pages = this.shown.filter((_, k) => this.layers[k]?.isPage);
    return this.prepareAside().prepare(pages, this.blocks.builder, budgetMs);
  }
  /** Most people only look from the front. So it's made when there is nothing else to do, and then it's there at once. */
  private prepareAside(): AsidePainter {
    this.aside ??= new AsidePainter(this.gl, this.instances, this.boxes);
    return this.aside;
  }

  reset(letters: Letters, barsBelowPx = this.barThreshold): void {
    this.store.close();
    this.letters.close();
    this.letters = letters;
    this.barThreshold = barsBelowPx;
    this.store = new GlyphStore(this.gl, letters.context, letters.density);
    this.blocks = new Blocks(letters, this.instances, this.styles, this.boxes);
    this.planner = new GlyphPlanner(letters, this.store, this.instances);
    this.restScales.clear();
    this.prevScale = 0;
    this.wasMoving = false;
    this.wasShown = false;
    this.isSharp = true;
  }

  paint(frame: BoardFrame): void {
    if (!this.isLinked) {
      this.uniforms = linkProgram(this.gl, this.program);
      this.isLinked = true;
    }
    const layers = [...(frame.layers ?? []), { shapes: frame.shapes, place: 0 }];
    this.shown = this.blocks.of(layers);
    this.layers = layers;
    this.planner.ensureCapacity();
    const chunks = [...chunksOf(layers, this.shown)];
    const { atlas } = this.store;
    atlas.frame++;
    this.store.queue.length = 0;

    const { wide, high } = frame.aside ?? frame;
    const motion = this.planMotion(frame.places, chunks, frame.aside !== undefined);
    const visibleChunks = findVisibleChunks(chunks, frame.places, wide, high);
    this.planner.queueVisible(visibleChunks, frame.places, wide, high, motion, this.barThreshold);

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
    if (frame.aside) {
      this.renderAside(frame, frame.aside, layers);
    } else {
      const uniforms = this.uniforms as Uniforms;
      this.beginFrame(frame, this.program, uniforms);
      this.drawChunks(uniforms, visibleChunks);
    }
  }

  close(): void {
    this.instances.close();
    this.styles.close();
    this.boxes.close();
    this.store.close();
    this.aside?.close();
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

  private planMotion(places: Places, chunks: readonly SeenChunk[], isAside: boolean): MotionPlan {
    const { isMoving: movingNow, primaryScale, scales } = inspectPlaces(places, chunks);
    if (isAside) {
      // The sharp letters of the front stay as they are. So they are there at once when somebody comes back.
      return { movingNow, primaryScale, dir: 0, isAside };
    }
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

  private renderAside(frame: BoardFrame, aside: Aside, layers: readonly Layer[]): void {
    const { gl, shown, vao } = this;
    const painter = this.prepareAside();
    const uniforms = painter.begin(layers, shown, this.blocks.builder);
    this.beginFrame(frame, painter.program, uniforms);
    painter.draw(aside, layers, (k) => {
      const chunks = chunksOf([layers[k] as Layer], [shown[k] as Block]);
      gl.bindVertexArray(vao);
      this.drawChunks(uniforms, findVisibleChunks(chunks, frame.places, aside.wide, aside.high));
    });
  }

  private beginFrame(
    { places, wide, high, ground }: Frame,
    program: WebGLProgram,
    u: Uniforms,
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

    gl.useProgram(program);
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
    gl.uniform1f(u.uLinePx, LEAST_LINE * this.letters.density);
  }
  private drawChunks(u: Uniforms, chunks: readonly SeenChunk[]): void {
    const { gl } = this;
    for (const [drawStart, drawCount, place] of mergeSpans(chunks)) {
      gl.uniform2i(u.uFrom, drawStart, place);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drawCount);
    }
  }
}

const allKnown = (scales: readonly number[], known: ReadonlySet<number>): boolean =>
  scales.every((scale) => known.has(scale));
