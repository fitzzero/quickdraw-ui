// The painter for the web: WebGL2, one program, and one call for everything flat. It gets numbers and
// knows nothing about pages.
import type { Frame, Painter } from "#engine/frame";
import { PLACE } from "#engine/places";
import { FRAGMENT, VERTEX } from "#engine/shader";
import { type Piece, SHAPE } from "#engine/shape";
import type { Color } from "#skin/skin";
import { onDensity } from "#web/density";

export interface WebPainter extends Painter {
  /** Takes over the pieces of a store that it doesn't have yet. Another store takes the place of the first. */
  readonly take: (store: HTMLCanvasElement, fresh: Piece[]) => void;
  /** Gives its memory back. */
  readonly close: () => void;
}
/** From KHR_parallel_shader_compile: whether a program is done. */
const DONE = 0x91b1;
const STORE = 0;
const PLACES = 1;

/**
 * Gives nothing back where there is no WebGL2. When it's clear, one sees what lies behind the canvas.
 */
export function newPainter(
  canvas: HTMLCanvasElement,
  {
    isClear = false,
    onScreen,
  }: { readonly isClear?: boolean; readonly onScreen?: () => void } = {},
): WebPainter | undefined {
  const gl = canvas.getContext("webgl2", {
    ...{ alpha: isClear, antialias: false, depth: false, stencil: false },
    powerPreference: "low-power",
  });
  if (!gl || gl.isContextLost()) {
    return undefined;
  }
  const over = new AbortController();
  if (onScreen) {
    onDensity(onScreen, over.signal);
    canvas.addEventListener("webglcontextlost", () => over.abort(), {
      once: true,
      signal: over.signal,
    });
  }
  const program = newProgram(gl);
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  let screen: WebGLUniformLocation | null = null;
  let isLinked = false;
  let bytes = 0;
  let rows = 0;
  let taken: HTMLCanvasElement | undefined;
  bindShapes(gl);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    // Asking for the result waits for it, so that comes last.
    isReady: () => isLinked || !parallel || gl.getProgramParameter(program, DONE) === true,
    take: (store, fresh) => {
      if (store !== taken) {
        newTexture(gl, STORE, { format: gl.RGBA8, wide: store.width, high: store.height });
        taken = store;
      }
      takePieces(gl, store, fresh);
      fresh.length = 0;
    },
    paint: ({ shapes, places, wide, high, ground }: Frame) => {
      if (!isLinked) {
        screen = link(gl, program);
        isLinked = true;
      }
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
        gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, shapes.words, 0, numbers);
      gl.viewport(0, 0, wide, high);
      gl.clearColor(...lightOf(ground));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(screen, wide, high);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shapes.count);
    },
    close: () => {
      over.abort();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

function newProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  const sources = [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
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

/** Tells the shader where the numbers of a shape are. They're in the order of `SHAPE`. */
function bindShapes(gl: WebGL2RenderingContext): void {
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const stride = SHAPE * 4;
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
  for (const [k, at] of [16, 20, 24].entries()) {
    gl.vertexAttribIPointer(k + 1, 2, gl.UNSIGNED_SHORT, stride, at);
  }
  gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, stride, 28);
  gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, stride, 32);
  for (let input = 0; input < 6; input++) {
    gl.enableVertexAttribArray(input);
    gl.vertexAttribDivisor(input, 1);
  }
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
  for (const { u, v, wide, high } of fresh) {
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, u);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, v);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, u, v, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, store);
  }
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

/** A color as light. What one can see through has less of it. */
function lightOf(color: Color): [red: number, green: number, blue: number, alpha: number] {
  const [red, green, blue, alpha] = [24, 16, 8, 0].map((by) => ((color >>> by) & 255) / 255) as [
    ...[number, number, number, number],
  ];
  return [red * alpha, green * alpha, blue * alpha, alpha];
}
