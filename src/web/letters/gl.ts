// WebGL2 program setup, `Places` texture uploads, and screen-space chunk/line culling for
// `BoardPainter`.
import { PLACE, type Places } from "#engine/places";
import type { Color } from "#skin/skin";
import type { Layer } from "#web/letters/blocks";
import type { Block, Chunk, CompiledLine } from "#web/letters/compile";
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

/** The second half is only for whoever looks from the side. The program for the front has none of those. */
const UNIFORMS = [
  ...["uFrom", "uTok", "uScreen", "uBarPx", "uLinePx"],
  ...["uTurn", "uFirst", "uMiddle", "uEye", "uRise", "uLabels", "uSoft", "uSide", "uShades"],
] as const;
export type Uniforms = Readonly<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>>;

export interface InspectedPlaces {
  readonly isMoving: boolean;
  readonly primaryScale: number;
  readonly scales: readonly number[];
}

/** A chunk that can be seen, and its row in the table of places. */
export interface SeenChunk {
  readonly chunk: Chunk;
  readonly row: number;
}

/** All chunks of these layers, from back to front. */
export function* chunksOf(
  layers: readonly Layer[],
  blocks: readonly Pick<Block, "chunks">[],
): Generator<SeenChunk> {
  for (const [at, { place }] of layers.entries()) {
    for (const chunk of blocks[at]?.chunks ?? []) {
      yield { chunk, row: place + chunk.place };
    }
  }
}

export function inspectPlaces(places: Places, chunks: Iterable<SeenChunk>): InspectedPlaces {
  const { data, count } = places;
  let isMoving = false;
  let primaryScale = 0;
  const scales: number[] = [];
  for (const { chunk, row } of chunks) {
    if (chunk.lines.length === 0 || row >= count) {
      continue;
    }
    const signedScale = data[row * PLACE + 3] ?? 0;
    const absScale = Math.abs(signedScale);
    if (signedScale < 0) {
      primaryScale = isMoving ? primaryScale : absScale;
      isMoving = true;
    } else if (primaryScale === 0) {
      primaryScale = absScale;
    }
    const key = Math.round(absScale * 10_000);
    if (key > 0 && !scales.includes(key)) {
      scales.push(key);
    }
  }
  return scales.length > 0 ? { isMoving, primaryScale, scales } : inspectRawPlaces(places);
}

function inspectRawPlaces({ data, count }: Places): InspectedPlaces {
  let isMoving = false;
  let primaryScale = 0;
  for (let row = 0; row < count; row++) {
    const signedScale = data[row * PLACE + 3] ?? 0;
    isMoving ||= signedScale < 0;
    if (primaryScale === 0 && signedScale !== 0) {
      primaryScale = Math.abs(signedScale);
    }
  }
  return { isMoving, primaryScale, scales: [] };
}

/** What can be seen of a place on the screen, intersected with any enclosing place in slot 10. */
export function clipOfRow(
  data: Float32Array,
  row: number,
  wide: number,
  high: number,
): readonly [left: number, top: number, right: number, bottom: number] {
  const base = row * PLACE;
  let left = Math.max(0, data[base + 4] ?? 0);
  let top = Math.max(0, data[base + 5] ?? 0);
  let right = Math.min(wide, data[base + 6] ?? wide);
  let bottom = Math.min(high, data[base + 7] ?? high);
  const around = data[base + 10] ?? 0;
  if (around > 0) {
    const outer = around * PLACE;
    left = Math.max(left, data[outer + 4] ?? 0);
    top = Math.max(top, data[outer + 5] ?? 0);
    right = Math.min(right, data[outer + 6] ?? wide);
    bottom = Math.min(bottom, data[outer + 7] ?? high);
  }
  return [left, top, right, bottom];
}

export function findVisibleChunks(
  chunks: Iterable<SeenChunk>,
  places: Places,
  wide: number,
  high: number,
): readonly SeenChunk[] {
  const { data, count } = places;
  const visible: SeenChunk[] = [];
  for (const seen of chunks) {
    const { chunk, row } = seen;
    if (row >= count) {
      continue;
    }
    const base = row * PLACE;
    const [px, py] = [data[base] ?? 0, data[base + 1] ?? 0];
    const scale = Math.abs(data[base + 3] ?? 0);
    const [left, top, right, bottom] = clipOfRow(data, row, wide, high);
    if (
      right > left &&
      bottom > top &&
      px + chunk.x1 * scale >= left &&
      px + chunk.x0 * scale <= right &&
      py + chunk.y1 * scale >= top &&
      py + chunk.y0 * scale <= bottom
    ) {
      visible.push(seen);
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
  const [left, top, right, bottom] = clipOfRow(data, base / PLACE, wide, high);
  const pad = line.size * scale;
  return (
    right > left &&
    bottom > top &&
    px + (line.x + line.wide) * scale >= left - pad &&
    px + line.x * scale <= right + pad &&
    py + (line.y + line.high) * scale >= top - pad &&
    py + line.y * scale <= bottom + pad
  );
}

/** Entries that can be drawn in one go: where they begin, how many they are, and the first row of their places. */
type Span = readonly [start: number, count: number, place: number];
export function mergeSpans(chunks: readonly SeenChunk[]): readonly Span[] {
  const spans: [start: number, count: number, place: number][] = [];
  for (const { chunk, row } of chunks) {
    const [prev, place] = [spans.at(-1), row - chunk.place];
    if (prev && prev[0] + prev[1] === chunk.start && prev[2] === place) {
      prev[1] += chunk.count;
    } else {
      spans.push([chunk.start, chunk.count, place]);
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

export function compileProgram(
  gl: WebGL2RenderingContext,
  vertex = BOARD_VERTEX,
  fragment = BOARD_FRAGMENT,
): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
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
  return Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Uniforms;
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
