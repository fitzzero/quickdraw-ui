// A table of 16-byte entries on the graphics card (four 32-bit words each, 1,024 entries a row).
// Only rows that changed are sent across.

const ROW = 1024;
const MERGE_GAP = 96;
const SCRATCH_UNIT = 7;

export class Table {
  u32: Uint32Array<ArrayBuffer>;
  f32: Float32Array;
  texture: WebGLTexture;
  private readonly gl: WebGL2RenderingContext;
  private rows: number;
  private dirty: number[] = [];
  private hasDirty = false;

  constructor(gl: WebGL2RenderingContext, rows: number) {
    this.gl = gl;
    this.rows = rows;
    this.u32 = new Uint32Array(rows * ROW * 4);
    this.f32 = new Float32Array(this.u32.buffer);
    this.texture = this.allocate();
  }

  /** How many entries there is room for. */
  get size(): number {
    return this.rows * ROW;
  }
  get bytes(): number {
    return this.size * 16;
  }

  room(entries: number): void {
    if (entries <= this.rows * ROW) {
      return;
    }
    const before = this.u32;
    while (this.rows * ROW < entries) {
      this.rows *= 2;
    }
    this.u32 = new Uint32Array(this.rows * ROW * 4);
    this.u32.set(before);
    this.f32 = new Float32Array(this.u32.buffer);
    this.dirty = [];
    this.gl.deleteTexture(this.texture);
    this.texture = this.allocate();
    this.touch(0, before.length / 4);
  }

  touch(from: number, count: number): void {
    if (count > 0) {
      this.dirty.push(from, from + count);
      this.hasDirty = true;
    }
  }

  flush(): void {
    if (!this.hasDirty) {
      return;
    }
    this.hasDirty = false;
    const { gl, dirty } = this;
    this.dirty = [];
    const starts: number[] = [];
    for (let at = 0; at < dirty.length; at += 2) {
      starts.push(at);
    }
    starts.sort((one, other) => (dirty[one] ?? 0) - (dirty[other] ?? 0));

    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    const first = starts[0] ?? 0;
    let from = dirty[first] ?? 0;
    let to = dirty[first + 1] ?? 0;
    for (let idx = 1; idx < starts.length; idx++) {
      const pairAt = starts[idx] ?? 0;
      const nextFrom = dirty[pairAt] ?? 0;
      const nextTo = dirty[pairAt + 1] ?? 0;
      if (nextFrom <= to + MERGE_GAP) {
        to = Math.max(to, nextTo);
      } else {
        this.sendSpan(from, to);
        from = nextFrom;
        to = nextTo;
      }
    }
    this.sendSpan(from, to);
  }

  close(): void {
    this.gl.deleteTexture(this.texture);
  }

  private allocate(): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, ROW, this.rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
  }

  private sendSpan(start: number, end: number): void {
    const { gl, u32 } = this;
    let at = start;
    while (at < end) {
      const row = at >> 10;
      const col = at & 1023;
      const isFullRows = col === 0 && end - at >= ROW;
      const high = isFullRows ? (end - at) >> 10 : 1;
      const wide = isFullRows ? ROW : Math.min(ROW - col, end - at);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        col,
        row,
        wide,
        high,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_INT,
        u32,
        at * 4,
      );
      at += wide * high;
    }
  }
}
