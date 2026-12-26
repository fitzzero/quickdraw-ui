import { FRAGMENT, VERTEX } from "#engine/shader";
import { type Shape, STRIDE, packShapes } from "#engine/shape";

export interface Player {
  /**
   * Draws these shapes once, in CSS pixels from the canvas's top left. Nothing runs
   * between two calls.
   */
  readonly draw: (shapes: readonly Shape[]) => void;
}

/** Draws on this canvas with WebGL2, and throws when the browser has none. */
export function createPlayer(canvas: HTMLCanvasElement): Player {
  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
  if (gl === null) {
    throw new Error("This browser has no WebGL2, and the player needs it.");
  }
  const program = buildProgram(gl);
  const view = gl.getUniformLocation(program, "view");
  gl.useProgram(program);
  bindList(gl);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    draw(shapes) {
      const list = packShapes(shapes);
      fitToScreen(canvas);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(view, canvas.clientWidth, canvas.clientHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, list.ints, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.count);
    },
  };
}

/** One canvas pixel for each pixel of the screen, so edges stay sharp on a dense one. */
function fitToScreen(canvas: HTMLCanvasElement): void {
  const width = Math.round(canvas.clientWidth * window.devicePixelRatio);
  const height = Math.round(canvas.clientHeight * window.devicePixelRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

/** Tells the shader where each shape's numbers are in the list that packShapes makes. */
function bindList(gl: WebGL2RenderingContext): void {
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // In the shader's order: rect, radius, color.
  const inputs = [
    { size: 4, type: gl.FLOAT, at: 0 },
    { size: 1, type: gl.FLOAT, at: 4 },
    { size: 4, type: gl.UNSIGNED_BYTE, at: 5 },
  ];
  for (const [location, { size, type, at }] of inputs.entries()) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, type, type === gl.UNSIGNED_BYTE, STRIDE * 4, at * 4);
    gl.vertexAttribDivisor(location, 1);
  }
}

function buildProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  const sources = [
    { type: gl.VERTEX_SHADER, source: VERTEX },
    { type: gl.FRAGMENT_SHADER, source: FRAGMENT },
  ];
  for (const { type, source } of sources) {
    const shader = gl.createShader(type);
    if (shader === null) {
      throw new Error("The browser took the graphics context away.");
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
      throw new Error(gl.getShaderInfoLog(shader) ?? "A shader doesn't compile.");
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    throw new Error(gl.getProgramInfoLog(program) ?? "The shaders don't link.");
  }
  return program;
}
