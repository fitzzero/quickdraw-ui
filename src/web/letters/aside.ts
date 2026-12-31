// Draws whatever somebody sees from the side: first what is below the board, then what lies flat on it, then the pages from the
// board up, with whatever lies flat between their layers, and last what lies over all of it.
import type { Color } from "#skin/skin";
import type { Layer } from "#web/letters/blocks";
import type { Block, BlockBuilder } from "#web/letters/compile";
import { DEEP_FRAGMENT, DEEP_VERTEX } from "#web/letters/deep-shader";
import { compileProgram, lightOf, linkProgram, type Uniforms } from "#web/letters/gl";
import { below, Stack } from "#web/letters/stack";
import type { Table } from "#web/letters/table";

type Step = readonly [across: number, down: number, away: number];
/** What the painter has to know of whoever looks from the side. All of it in pixels of the screen. */
export interface Aside {
  /**
   * Where a pixel goes in the window: one to the right on the flat board, one down, and one up from it. The third number
   * is how much further away that is.
   */
  readonly right: Step;
  readonly down: Step;
  readonly up: Step;
  /** Above which point of the board the eye is, counted from its middle, and how high. */
  readonly eye: Step;
  /** How large the flat board is. Its middle is the middle of the window. */
  readonly wide: number;
  readonly high: number;
  /** How much of its height one sees of whatever stands on the board, and how much of the names on edges. */
  readonly rise: number;
  readonly labels: number;
  /** The color of the sides of a slab, and how light each of them is. */
  readonly side: Color;
  readonly shades: readonly [left: number, right: number, top: number, bottom: number];
}

export class AsidePainter {
  private readonly gl: WebGL2RenderingContext;
  readonly program: WebGLProgram;
  private readonly stack: Stack;
  private uniforms: Uniforms | undefined;

  constructor(gl: WebGL2RenderingContext, instances: Table, boxes: Table) {
    this.gl = gl;
    this.program = compileProgram(gl, DEEP_VERTEX, DEEP_FRAGMENT);
    this.stack = new Stack(gl, instances, boxes);
    // Whatever lies flat comes without a list of entries. Then the shader still wants two whole numbers for it.
    gl.vertexAttribI4ui(0, 0, 0, 0, 0);
  }
  /** While there is nothing else to do: these pages are going to be drawn once somebody looks from the side. */
  prepare(blocks: readonly Block[], builder: BlockBuilder, budgetMs: number): boolean {
    return this.stack.prepare(blocks, builder, budgetMs);
  }
  /** Before anything is drawn: puts the pages in order, if there are others than in the last picture. */
  begin(layers: readonly Layer[], blocks: readonly Block[], builder: BlockBuilder): Uniforms {
    this.uniforms ??= linkProgram(this.gl, this.program);
    const floors = layers.flatMap(({ isPage, place, floor = 0 }, k) =>
      isPage ? { block: blocks[k] as Block, place, floor } : [],
    );
    this.stack.of(floors, builder);
    return this.uniforms;
  }
  /** `drawFlat` draws one that is no page, by its number. */
  draw(aside: Aside, layers: readonly Layer[], drawFlat: (k: number) => void): void {
    const { gl, stack } = this;
    const uniforms = this.uniforms as Uniforms;
    setAside(gl, uniforms, aside);
    const lastPage = layers.map(({ isPage }) => isPage === true).lastIndexOf(true);
    const drawPages = (height?: number): void => {
      gl.uniform2i(uniforms.uFrom, -1, 0);
      stack.draw(height === undefined ? undefined : below(height));
    };
    // One sees through the board to whatever is below it.
    drawPages(0);
    for (const [k, { isPage, height }] of layers.entries()) {
      if (!isPage) {
        if (k > lastPage) {
          drawPages(height);
        }
        drawFlat(k);
      }
    }
  }
  close(): void {
    this.stack.close();
  }
}

function setAside(
  gl: WebGL2RenderingContext,
  u: Uniforms,
  { right, down, up, eye, wide, high, rise, labels, side, shades }: Aside,
): void {
  gl.uniformMatrix3fv(u.uTurn, false, [...right, ...down, ...up]);
  gl.uniform2f(u.uMiddle, wide / 2, high / 2);
  gl.uniform3f(u.uEye, eye[0] + wide / 2, eye[1] + high / 2, eye[2]);
  gl.uniform1f(u.uRise, rise);
  gl.uniform1f(u.uLabels, labels);
  // How many pixels of the board one of the window covers in the middle: across, and down.
  const size = right[0] * down[1] - right[1] * down[0];
  const [across, along] = [Math.hypot(down[0], down[1]), Math.hypot(right[0], right[1])];
  gl.uniform2f(u.uSoft, across / size, along / size);
  gl.uniform4f(u.uSide, ...lightOf(side));
  gl.uniform4f(u.uShades, ...shades);
}
