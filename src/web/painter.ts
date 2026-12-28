// The painter for the web: WebGL2, one program, and one call for everything flat. It gets numbers and
// knows nothing about pages.
import type { Frame, Painter } from "#engine/frame";
import { PLACE } from "#engine/places";
import { PLAIN, type Program } from "#engine/shader";
import { type Piece, SHAPE } from "#engine/shape";
import type { Color } from "#skin/skin";
import { onDensity } from "#web/density";

export interface WebPainter extends Painter {
  /** Takes over the pieces of a store that it doesn't have yet. Another store takes the place of the first. */
  readonly take: (store: HTMLCanvasElement, fresh: Piece[]) => void;
  /**
   * Draws with another program from here on. Before that it has to be ready again. With `goesOn`, it draws with the one that
   * it has until then, if the other one also draws everything that this one does.
   */
  readonly use: (program: Program | undefined, goesOn: boolean) => void;
  /** Whether it only draws until another program is ready. */
  readonly isWaiting: () => boolean;
  /** Gives its memory back. */
  readonly close: () => void;
}
/** From KHR_parallel_shader_compile: whether a program is done. */
const DONE = 0x91b1;
const STORE = 0;
const PLACES = 1;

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
  const { begin, ...programs } = newPrograms(gl, first);
  let bytes = 0;
  let rows = 0;
  let taken: HTMLCanvasElement | undefined;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    ...programs,
    take: (store, fresh) => {
      if (store !== taken) {
        newTexture(gl, STORE, { format: gl.RGBA8, wide: store.width, high: store.height });
        taken = store;
      }
      takePieces(gl, store, fresh);
      fresh.length = 0;
    },
    paint: ({ shapes, places, wide, high, ground }: Frame) => {
      const [screen, isFirst] = begin();
      bytes = isFirst ? 0 : bytes;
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
      gl.uniform2f(screen, wide, high);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shapes.count);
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

/** The program that draws. While a page glides from one look to another, a second one can be on its way. */
function newPrograms(
  gl: WebGL2RenderingContext,
  first: Program,
): Pick<WebPainter, "use" | "isReady" | "isWaiting"> & {
  /** Another picture begins. Says where its size goes, and whether it's the first one of this program. */
  readonly begin: () => readonly [screen: WebGLUniformLocation | null, isFirst: boolean];
} {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  // Asking for the result waits for it, so that comes last.
  const isDone = (one: WebGLProgram): boolean =>
    !parallel || gl.getProgramParameter(one, DONE) === true;
  let [says, program, letGo] = [first, newProgram(gl, first), bindShapes(gl, first)];
  let next: readonly [Program, WebGLProgram] | undefined;
  let screen: WebGLUniformLocation | null | undefined;
  const change = ([to, made]: readonly [Program, WebGLProgram]): void => {
    gl.deleteProgram(program);
    letGo();
    [says, program, letGo] = [to, made, bindShapes(gl, to)];
    [next, screen] = [undefined, undefined];
  };
  return {
    use: (to = PLAIN, goesOn) => {
      gl.deleteProgram(next?.[1] ?? null);
      next = undefined;
      if (says !== to && says.covers !== to) {
        const made = [to, newProgram(gl, to)] as const;
        if (goesOn && to.covers === says) {
          next = made;
        } else {
          change(made);
        }
      }
    },
    isReady: () => screen !== undefined || isDone(program),
    isWaiting: () => next !== undefined,
    begin: () => {
      if (next && isDone(next[1])) {
        change(next);
      }
      const isFirst = screen === undefined;
      screen = isFirst ? link(gl, program) : screen;
      return [screen ?? null, isFirst];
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
  gl.uniform1i(gl.getUniformLocation(program, "store"), STORE);
  gl.uniform1i(gl.getUniformLocation(program, "places"), PLACES);
  return gl.getUniformLocation(program, "screen");
}

/**
 * Tells the shader where the numbers of a shape are. They're in the order of `SHAPE`. What comes back gives the memory
 * for them back.
 */
function bindShapes(gl: WebGL2RenderingContext, { inputs: more = [] }: Program): () => void {
  const [list, buffer] = [gl.createVertexArray(), gl.createBuffer()];
  gl.bindVertexArray(list);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = SHAPE * 4;
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
  for (const [k, at] of [16, 20, 24].entries()) {
    gl.vertexAttribIPointer(k + 1, 2, gl.UNSIGNED_SHORT, stride, at);
  }
  gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, stride, 28);
  gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, stride, 32);
  for (const [k, [at, isColor]] of more.entries()) {
    if (isColor) {
      gl.vertexAttribPointer(k + 6, 4, gl.UNSIGNED_BYTE, true, stride, at);
    } else {
      gl.vertexAttribIPointer(k + 6, 2, gl.SHORT, stride, at);
    }
  }
  for (let input = 0; input < 6 + more.length; input++) {
    gl.enableVertexAttribArray(input);
    gl.vertexAttribDivisor(input, 1);
  }
  return () => {
    gl.deleteVertexArray(list);
    gl.deleteBuffer(buffer);
  };
}

/** A new texture in the place of the one before. */
function newTexture(
  gl: WebGL2RenderingContext,
  unit: number,
  { format, wide, high }: { format: number; wide: number; high: number },
): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.deleteTexture(gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null);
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
