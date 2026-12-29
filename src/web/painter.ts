// The painter for the web: WebGL2, one program, and one call for everything flat. Only light and glass have a program of
// their own, so a page with them takes a few calls more. It gets numbers and knows nothing about pages.
import type { Frame, Painter } from "#engine/frame";
import { PLACE } from "#engine/places";
import { PLAIN, type Program } from "#engine/shader";
import { ASIDE, pair, type Piece, runAt, SHAPE, type Shapes } from "#engine/shape";
import type { Color } from "#skin/skin";
import { onDensity } from "#web/density";
import { Shelves } from "#web/shelves";

export interface WebPainter extends Painter {
  /**
   * Takes over the pieces of a store that it doesn't have yet. Another store takes the place of the first. Unless a page is `onWay`
   * to another look, nobody needs what stands beside the store any more.
   */
  readonly take: (store: HTMLCanvasElement, fresh: Piece[], onWay?: boolean) => void;
  /**
   * Puts the pieces of some shapes beside the store, before others take their place there. In this list stands at `all` which one
   * each of them has, and after that where it is now.
   */
  readonly keep: (list: Uint32Array, all: readonly number[]) => void;
  /**
   * Draws with another program from here on. Before that it has to be ready again. With `goesOn`, it draws with the one that
   * it has until then, if the other one also draws everything that this one does.
   */
  readonly use: (program: Program | undefined, goesOn: boolean) => void;
  /** From here on, the page also has light and glass, and this draws them. Until then, nobody sees any. */
  readonly light: (program: Program) => void;
  /** Whether it only draws until another program is ready. */
  readonly isWaiting: () => boolean;
  /** Gives its memory back. */
  readonly close: () => void;
}
/** From KHR_parallel_shader_compile: whether a program is done. */
const DONE = 0x91b1;
const [STORE, PLACES, BESIDE] = [0, 1, 2];
const NOTHING = new Uint32Array();

interface Options {
  /** One sees what lies behind the canvas. */
  readonly isClear?: boolean;
  /** Called when the window goes to a screen with more or fewer pixels. */
  readonly onScreen?: () => void;
  readonly program?: Program;
}
/** Gives nothing back where there is no WebGL2. */
export function newPainter(
  canvas: HTMLCanvasElement,
  { isClear = false, onScreen, program: first = PLAIN }: Options = {},
): WebPainter | undefined {
  const gl = canvas.getContext("webgl2", {
    ...{ alpha: isClear, antialias: false, depth: false, stencil: false },
    powerPreference: "low-power",
  });
  if (!gl || gl.isContextLost()) {
    return undefined;
  }
  const lose = watchContext(gl, canvas, onScreen);
  // Both programs read the same numbers.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const { draw, ...programs } = newPrograms(gl, first);
  let bytes = 0;
  let rows = 0;
  let taken: HTMLCanvasElement | undefined;
  let kept = 0;
  const keep: WebPainter["keep"] = (list, all) => {
    kept = all.length;
    keepPieces(gl, list, all);
  };
  keep(NOTHING, []);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    ...{ ...programs, keep },
    take: (store, fresh, onWay = false) => {
      if (kept > 0 && !onWay) {
        keep(NOTHING, []);
      }
      if (store !== taken) {
        newTexture(gl, STORE, { format: gl.RGBA8, wide: store.width, high: store.height });
        taken = store;
      }
      takePieces(gl, store, fresh);
      fresh.length = 0;
    },
    paint: ({ shapes, places, wide, high, ground }: Frame) => {
      const { data } = places;
      let sent = places.count;
      if (sent > rows) {
        // The first time all of it, so that no browser has to empty it before.
        rows = data.length / PLACE;
        sent = rows;
        newTexture(gl, PLACES, { format: gl.RGBA32F, wide: PLACE / 4, high: rows });
      }
      gl.activeTexture(gl.TEXTURE0 + PLACES);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PLACE / 4, sent, gl.RGBA, gl.FLOAT, data, 0);
      const numbers = shapes.count * SHAPE;
      if (numbers * 4 > bytes) {
        bytes = shapes.words.byteLength;
        // Room for one more, because a shape can read the numbers of the one behind it.
        gl.bufferData(gl.ARRAY_BUFFER, bytes + SHAPE * 4, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, shapes.words, 0, numbers);
      gl.viewport(0, 0, wide, high);
      gl.clearColor(...lightOf(ground));
      gl.clear(gl.COLOR_BUFFER_BIT);
      draw(shapes, wide, high);
    },
    close: lose,
  };
}

function watchContext(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  onScreen: (() => void) | undefined,
): () => void {
  const over = new AbortController();
  const lose = (): void => {
    over.abort();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  window.addEventListener("pagehide", (event) => !event.persisted && lose(), {
    signal: over.signal,
  });
  if (onScreen) {
    onDensity(onScreen, over.signal);
    canvas.addEventListener("webglcontextlost", () => over.abort(), {
      once: true,
      signal: over.signal,
    });
  }
  return lose;
}

/**
 * What draws the boxes, and beside that what draws light. While a page glides from one look to another, a second one for
 * boxes can be on its way.
 */
function newPrograms(
  gl: WebGL2RenderingContext,
  first: Program,
): Pick<WebPainter, "use" | "light" | "isReady" | "isWaiting"> & {
  readonly draw: (shapes: Shapes, wide: number, high: number) => void;
} {
  let boxes = newRunning(gl, first);
  let next: Running | undefined;
  let light: Running | undefined;
  const change = (to: Running): void => {
    boxes.close();
    [boxes, next] = [to, undefined];
  };
  return {
    use: (to = PLAIN, goesOn) => {
      next?.close();
      next = undefined;
      if (boxes.says !== to && boxes.says.covers !== to) {
        const made = newRunning(gl, to);
        if (goesOn && to.covers === boxes.says) {
          next = made;
        } else {
          change(made);
        }
      }
    },
    light: (program) => {
      light ??= newRunning(gl, program);
    },
    isReady: () => boxes.isDone() && light?.isDone() !== false,
    isWaiting: () => next !== undefined,
    draw: (shapes, wide, high) => {
      if (next?.isDone()) {
        change(next);
      }
      for (let from = 0; from < shapes.count; ) {
        const [to, isLight] = runAt(shapes, from);
        (isLight ? light : boxes)?.draw(from, to - from, wide, high);
        from = to;
      }
    },
  };
}
/** A program on the graphics card. */
interface Running {
  readonly says: Program;
  readonly isDone: () => boolean;
  /** Draws so many shapes from this one on, in a picture of this size. */
  readonly draw: (from: number, count: number, wide: number, high: number) => void;
  readonly close: () => void;
}
function newRunning(gl: WebGL2RenderingContext, says: Program): Running {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const program = newProgram(gl, says);
  const list = gl.createVertexArray();
  let screen: WebGLUniformLocation | null | undefined;
  let start: number | undefined;
  return {
    says,
    // Asking for the result waits for it, so that comes last.
    isDone: () =>
      screen !== undefined || !parallel || gl.getProgramParameter(program, DONE) === true,
    draw: (from, count, wide, high) => {
      screen = screen === undefined ? link(gl, program) : screen;
      gl.useProgram(program);
      gl.bindVertexArray(list);
      if (start === undefined) {
        turnOnShapes(gl, says);
      }
      if (from !== start) {
        // No call says at which shape to begin. So the inputs begin there.
        start = from;
        bindShapes(gl, says, from * SHAPE * 4);
      }
      gl.uniform2f(screen, wide, high);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    },
    close: () => {
      gl.deleteProgram(program);
      gl.deleteVertexArray(list);
    },
  };
}
function newProgram(gl: WebGL2RenderingContext, { vertex, fragment }: Program): WebGLProgram {
  const program = gl.createProgram();
  const sources = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const;
  for (const [type, source] of sources) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}
function link(gl: WebGL2RenderingContext, program: WebGLProgram): WebGLUniformLocation | null {
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true && !gl.isContextLost()) {
    const shaders = gl.getAttachedShaders(program) ?? [];
    const said = shaders.map((shader) => gl.getShaderInfoLog(shader)).join("\n");
    throw new Error(`The shaders don't fit together. ${gl.getProgramInfoLog(program)}\n${said}`);
  }
  gl.useProgram(program);
  for (const [unit, name] of ["store", "places", "beside"].entries()) {
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }
  return gl.getUniformLocation(program, "screen");
}

/** Tells the program where the numbers of a shape are, from this byte on. They're in the order of `SHAPE`. */
function bindShapes(gl: WebGL2RenderingContext, { inputs = [] }: Program, from: number): void {
  const stride = SHAPE * 4;
  const holds = {
    floats: (input: number, at: number): void =>
      gl.vertexAttribPointer(input, 4, gl.FLOAT, false, stride, from + at),
    halves: (input: number, at: number): void =>
      gl.vertexAttribIPointer(input, 2, gl.SHORT, stride, from + at),
    color: (input: number, at: number): void =>
      gl.vertexAttribPointer(input, 4, gl.UNSIGNED_BYTE, true, stride, from + at),
  };
  holds.floats(0, 0);
  for (const [k, at] of [16, 20, 24].entries()) {
    gl.vertexAttribIPointer(k + 1, 2, gl.UNSIGNED_SHORT, stride, from + at);
  }
  for (const [k, [at, one]] of ([[28, "color"], [32, "color"], ...inputs] as const).entries()) {
    holds[one](k + 4, at);
  }
}
/** Each shape is one step for all of its inputs. A list of them keeps that, wherever they begin. */
function turnOnShapes(gl: WebGL2RenderingContext, { inputs = [] }: Program): void {
  for (let input = 0; input < 6 + inputs.length; input++) {
    gl.enableVertexAttribArray(input);
    gl.vertexAttribDivisor(input, 1);
  }
}

function textureOn(gl: WebGL2RenderingContext, unit: number): WebGLTexture | null {
  gl.activeTexture(gl.TEXTURE0 + unit);
  return gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
}
/** A new texture in the place of the one before. */
function newTexture(
  gl: WebGL2RenderingContext,
  unit: number,
  { format, wide, high }: { format: number; wide: number; high: number },
): void {
  gl.deleteTexture(textureOn(gl, unit));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, wide, high);
  // Only pictures are ever drawn at another size than their own.
  const filter = unit === STORE ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  if (unit === STORE) {
    empty(gl, texture);
  }
}
/** A browser empties it anyway, but some do that by hand and take their time. */
function empty(gl: WebGL2RenderingContext, texture: WebGLTexture): void {
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.deleteFramebuffer(frame);
}
/**
 * Copies pieces to a texture that is only as high as it has to be, in the place of the one before. They come from the store, or from
 * that one: somebody can ask for yet another look on the way.
 */
function keepPieces(gl: WebGL2RenderingContext, list: Uint32Array, all: readonly number[]): void {
  const [store, before] = [textureOn(gl, STORE), textureOn(gl, BESIDE)];
  const shelves = new Shelves(ASIDE, ASIDE);
  const pieces = all.map((at) => {
    const [from = 0, , size = 0] = list.subarray(at);
    const { piece } = shelves.add(size & 0xffff, size >>> 16);
    list[at] = pair(piece.u, piece.v + ASIDE);
    return { ...piece, from };
  });
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  const rows = Math.max(1, ...pieces.map(({ v, high }) => v + high));
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, ASIDE, rows);
  for (const { u, v, wide, high, from } of pieces) {
    const row = from >>> 16;
    const texture = row < ASIDE ? store : before;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, u, v, from & 0xffff, row % ASIDE, wide, high);
  }
  gl.deleteFramebuffer(frame);
  gl.deleteTexture(before);
}
function takePieces(
  gl: WebGL2RenderingContext,
  store: HTMLCanvasElement,
  fresh: readonly Piece[],
): void {
  if (fresh.length === 0) {
    return;
  }
  gl.activeTexture(gl.TEXTURE0 + STORE);
  // For pictures only. It would multiply the table of places by its fourth number as well.
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  // However small a piece is, Firefox takes all of the canvas along, and needs many milliseconds for that. The few pixels
  // alone take less than one. In other browsers, it's the other way round.
  const context = isFirefox() ? store.getContext("2d") : null;
  for (const { u, v, wide, high } of fresh) {
    if (context) {
      const { data } = context.getImageData(u, v, wide, high);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, u, v, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, data);
    } else {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, u);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, v);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, u, v, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, store);
    }
  }
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

const isFirefox = (): boolean => /Firefox\//.test(navigator.userAgent);
let hides: boolean | undefined;
/**
 * People can let Firefox hide what a canvas contains, because that says something about their device. Then the graphics card
 * gets something else than what was drawn, too, and each word would be a black bar. So there, a page has to stay HTML.
 */
export function isHidden(): boolean {
  hides ??= isFirefox() && !isReadRight();
  return hides;
}
/** Draws something small and looks whether it's still that. */
function isReadRight(): boolean {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [2, 1];
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return false;
  }
  context.fillStyle = "#f80";
  context.fillRect(0, 0, 1, 1);
  const { data } = context.getImageData(0, 0, 2, 1);
  return [255, 136, 0, 255, 0, 0, 0, 0].every((color, k) => Math.abs(color - (data[k] ?? 0)) < 3);
}

/** A color as light. What one can see through has less of it. */
function lightOf(color: Color): [red: number, green: number, blue: number, alpha: number] {
  const [red, green, blue, alpha] = [24, 16, 8, 0].map((by) => ((color >>> by) & 255) / 255) as [
    ...[number, number, number, number],
  ];
  return [red * alpha, green * alpha, blue * alpha, alpha];
}
