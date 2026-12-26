// WebGL2 program setup, `Places` texture uploads, and screen-space chunk/line culling for
// `BoardPainter`.
import { PLACE, type Places } from "#engine/places";
import type { Color } from "#skin/skin";
import type { Chunk, CompiledLine } from "#web/letters/compile";
import { BOARD_FRAGMENT, BOARD_VERTEX } from "#web/letters/shader";

export const DONE = 0x91b1;

export const UNIT_L = 0;
export const UNIT_R = 1;
export const UNIT_E = 2;
export const UNIT_STYLES = 3;
export const UNIT_BOXES = 4;
export const UNIT_PLACES = 5;
export const UNIT_MASK = 6;
export const UNIT_COLOR = 8;

export interface Uniforms {
  readonly uBase: WebGLUniformLocation | null;
  readonly uTok: WebGLUniformLocation | null;
  readonly uView: WebGLUniformLocation | null;
  readonly uPersp: WebGLUniformLocation | null;
  readonly uFiner: WebGLUniformLocation | null;
  readonly uBarPx: WebGLUniformLocation | null;
  readonly uTaps: WebGLUniformLocation | null;
}

export function inspectPlaces(places: Places): { isMoving: boolean; primaryScale: number } {
  const { data, count } = places;
  let isMoving = false;
  let primaryScale = 0;
  for (let row = 0; row < count; row++) {
    const signedScale = data[row * PLACE + 3] ?? 0;
    if (signedScale < 0) {
      isMoving = true;
    }
    if (primaryScale === 0 && signedScale !== 0) {
      primaryScale = Math.abs(signedScale);
    }
  }
  return { isMoving, primaryScale };
}

export function tiltBounds(
  wide: number,
  high: number,
  tilt: number,
): readonly [lo: number, hi: number] {
  if (tilt === 0) {
    return [1, 1];
  }
  const persp = 1.35 * Math.max(wide, high);
  const [sinT, cosT] = [Math.sin(tilt), Math.cos(tilt)];
  const projectY = (sy: number): number => sy / (cosT + (sy * sinT) / persp);
  const top = projectY(-high / 2);
  const bot = projectY(high / 2);
  return [1 / (1 - (top * sinT) / persp), 1 / (1 - (bot * sinT) / persp)];
}

export function findVisibleChunks(
  chunks: readonly Chunk[],
  places: Places,
  wide: number,
  high: number,
  isTilted: boolean,
): readonly Chunk[] {
  if (isTilted) {
    return chunks;
  }
  const { data, count } = places;
  const visible: Chunk[] = [];
  for (const chunk of chunks) {
    if (chunk.place >= count) {
      continue;
    }
    const base = chunk.place * PLACE;
    const [px, py] = [data[base] ?? 0, data[base + 1] ?? 0];
    const scale = Math.abs(data[base + 3] ?? 0);
    const left = Math.max(0, data[base + 4] ?? 0);
    const top = Math.max(0, data[base + 5] ?? 0);
    const right = Math.min(wide, data[base + 6] ?? wide);
    const bottom = Math.min(high, data[base + 7] ?? high);
    if (
      px + chunk.x1 * scale >= left &&
      px + chunk.x0 * scale <= right &&
      py + chunk.y1 * scale >= top &&
      py + chunk.y0 * scale <= bottom
    ) {
      visible.push(chunk);
    }
  }
  return visible;
}

export function isLineVisible(
  line: CompiledLine,
  data: Float32Array,
  base: number,
  wide: number,
  high: number,
): boolean {
  const [px, py] = [data[base] ?? 0, data[base + 1] ?? 0];
  const scale = Math.abs(data[base + 3] ?? 0);
  const left = Math.max(0, data[base + 4] ?? 0);
  const top = Math.max(0, data[base + 5] ?? 0);
  const right = Math.min(wide, data[base + 6] ?? wide);
  const bottom = Math.min(high, data[base + 7] ?? high);
  const pad = line.size * scale;
  return (
    px + (line.x + line.wide) * scale >= left - pad &&
    px + line.x * scale <= right + pad &&
    py + (line.y + line.high) * scale >= top - pad &&
    py + line.y * scale <= bottom + pad
  );
}

export function mergeSpans(
  chunks: readonly Chunk[],
): readonly (readonly [start: number, count: number])[] {
  const spans: [number, number][] = [];
  for (const chunk of chunks) {
    const prev = spans.at(-1);
    if (prev && prev[0] + prev[1] === chunk.start) {
      prev[1] += chunk.count;
    } else {
      spans.push([chunk.start, chunk.count]);
    }
  }
  return spans;
}

export function uploadPlaces(
  gl: WebGL2RenderingContext,
  places: Places,
  currentRows: number,
  onNewTexture: (texture: WebGLTexture) => void,
): number {
  const { data } = places;
  let sent = Math.max(1, places.count);
  let rows = currentRows;
  gl.activeTexture(gl.TEXTURE0 + UNIT_PLACES);
  if (sent > rows) {
    rows = data.length / PLACE;
    sent = rows;
    gl.deleteTexture(gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PLACE / 4, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    onNewTexture(texture);
  }
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PLACE / 4, sent, gl.RGBA, gl.FLOAT, data, 0);
  return rows;
}

export function compileProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, BOARD_VERTEX],
    [gl.FRAGMENT_SHADER, BOARD_FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

export function linkProgram(gl: WebGL2RenderingContext, program: WebGLProgram): Uniforms {
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true && !gl.isContextLost()) {
    const shaders = gl.getAttachedShaders(program) ?? [];
    const logs = shaders.map((shader) => gl.getShaderInfoLog(shader)).join("\n");
    throw new Error(`Board shaders failed to link: ${gl.getProgramInfoLog(program)}\n${logs}`);
  }
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "uL"), UNIT_L);
  gl.uniform1i(gl.getUniformLocation(program, "uR"), UNIT_R);
  gl.uniform1i(gl.getUniformLocation(program, "uE"), UNIT_E);
  gl.uniform1i(gl.getUniformLocation(program, "uStyles"), UNIT_STYLES);
  gl.uniform1i(gl.getUniformLocation(program, "uBoxes"), UNIT_BOXES);
  gl.uniform1i(gl.getUniformLocation(program, "uPlaces"), UNIT_PLACES);
  gl.uniform1i(gl.getUniformLocation(program, "uMask"), UNIT_MASK);
  gl.uniform1i(gl.getUniformLocation(program, "uColor"), UNIT_COLOR);
  return {
    uBase: gl.getUniformLocation(program, "uBase"),
    uTok: gl.getUniformLocation(program, "uTok"),
    uView: gl.getUniformLocation(program, "uView"),
    uPersp: gl.getUniformLocation(program, "uPersp"),
    uFiner: gl.getUniformLocation(program, "uFiner"),
    uBarPx: gl.getUniformLocation(program, "uBarPx"),
    uTaps: gl.getUniformLocation(program, "uTaps"),
  };
}

export function bind2D(
  gl: WebGL2RenderingContext,
  unit: number,
  texture: WebGLTexture | null,
): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
}

export function bindArray(
  gl: WebGL2RenderingContext,
  unit: number,
  texture: WebGLTexture | null,
): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
}

export function lightOf(color: Color): [red: number, green: number, blue: number, alpha: number] {
  const [red, green, blue, alpha] = [24, 16, 8, 0].map((by) => ((color >>> by) & 255) / 255) as [
    ...[number, number, number, number],
  ];
  return [red * alpha, green * alpha, blue * alpha, alpha];
}
