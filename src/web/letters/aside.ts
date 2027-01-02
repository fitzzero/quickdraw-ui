// Draws whatever somebody sees from the side: first what is below the board, then what lies flat on it, then the pages from the
// board up, with whatever lies flat between their layers, and last what lies over all of it.
import type { Color } from "#skin/skin";
import type { Layer } from "#web/letters/blocks";
import type { Block, BlockBuilder } from "#web/letters/compile";
import { DEEP_FRAGMENT, DEEP_VERTEX } from "#web/letters/deep-shader";
import { compileProgram, lightOf, linkProgram, type Uniforms } from "#web/letters/gl";
import { below, type Floor, Stack } from "#web/letters/stack";
import type { Table } from "#web/letters/table";

type Step = readonly [across: number, down: number, away: number];
/** From where one looks at something flat: at the board, or at a box that stands turned. All of it in pixels of the screen. */
export interface Eye {
  /**
   * Where a pixel goes in the window: one to the right on the flat board, one down, and one up from it. The third number
   * is how much further away that is.
   */
  readonly right: Step;
  readonly down: Step;
  readonly up: Step;
  /** Where the middle of the flat board goes. */
  readonly from: Step;
  /** Above which point of the board the eye is, counted from its middle, and how high. */
  readonly eye: Step;
  /** How much of its height one sees of whatever stands on it. */
  readonly rise: number;
  /** So far to the right of the middle its own middle is. */
  readonly around: number;
}
/** A box that stands turned, with all that is on it. It's drawn as a whole. */
export interface Standing {
  /** The number of the layer with its page, and its own number there. */
  readonly layer: number;
  readonly nth: number;
  /** It comes before whatever has this number, or a higher one, among all that lies around it. `below` says what they mean. */
  readonly key: number;
  readonly eye: Eye;
  /** One sees nothing of it but its back. */
  readonly isBack: boolean;
  /** Those that stand on it themselves, in the order in which they're drawn. */
  readonly inside: readonly Standing[];
}
/** What the painter has to know of whoever looks from the side. */
export interface Aside extends Eye {
  /** How large the flat board is. Its middle is the middle of the window. */
  readonly wide: number;
  readonly high: number;
  /** How much one sees of the names on edges. */
  readonly labels: number;
  /** The color of the sides of a slab, and how light each of them is. */
  readonly side: Color;
  readonly shades: readonly [left: number, right: number, top: number, bottom: number];
  /** All boxes that stand turned on the board, or on a page that lies flat, in the order in which they're drawn. */
  readonly turned: readonly Standing[];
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
  prepare(
    layers: readonly Layer[],
    blocks: readonly Block[],
    builder: BlockBuilder,
    budgetMs: number,
  ): boolean {
    return this.stack.prepare(floorsIn(layers, blocks), builder, budgetMs);
  }
  /** Before anything is drawn: puts the pages in order, if there are others than in the last picture. */
  begin(layers: readonly Layer[], blocks: readonly Block[], builder: BlockBuilder): Uniforms {
    this.uniforms ??= linkProgram(this.gl, this.program);
    this.stack.of(floorsIn(layers, blocks), builder);
    return this.uniforms;
  }
  /** `drawFlat` draws one that is no page, by its number. */
  draw(aside: Aside, layers: readonly Layer[], drawFlat: (k: number) => void): void {
    const { gl, stack } = this;
    const uniforms = this.uniforms as Uniforms;
    const look = (eye: Eye): void => setEye(gl, uniforms, aside, eye);
    setAside(gl, uniforms, aside);
    look(aside);
    stack.turn(aside, aside.turned, look);
    const lastPage = layers.map(({ isPage }) => isPage === true).lastIndexOf(true);
    const drawPages = (height?: number): void => {
      gl.uniform2i(uniforms.uFrom, -1, 0);
      stack.draw(height === undefined ? undefined : below(height));
    };
    // One sees through the board to whatever is below it.
    drawPages(0);
    for (const [k, { isPage, height, eye }] of layers.entries()) {
      if (!isPage) {
        if (k > lastPage) {
          drawPages(height);
        }
        if (eye) {
          look(eye);
        }
        drawFlat(k);
        if (eye) {
          look(aside);
        }
      }
    }
  }
  close(): void {
    this.stack.close();
  }
}
const NONE: NonNullable<Layer["turned"]> = [];
const floorsIn = (layers: readonly Layer[], blocks: readonly Block[]): readonly Floor[] =>
  layers.flatMap(({ isPage, place, floor = 0, turned = NONE }, layer) =>
    isPage ? { block: blocks[layer] as Block, place, floor, turned, layer } : [],
  );

function setAside(
  gl: WebGL2RenderingContext,
  u: Uniforms,
  { wide, high, labels, side, shades }: Aside,
): void {
  gl.uniform2f(u.uMiddle, wide / 2, high / 2);
  gl.uniform1f(u.uLabels, labels);
  gl.uniform4f(u.uSide, ...lightOf(side));
  gl.uniform4f(u.uShades, ...shades);
}
function setEye(
  gl: WebGL2RenderingContext,
  u: Uniforms,
  { wide, high }: Pick<Aside, "wide" | "high">,
  own: Eye,
): void {
  const { right, down, up, from, eye, rise } = own;
  gl.uniformMatrix3fv(u.uTurn, false, [...right, ...down, ...up]);
  gl.uniform3f(u.uFirst, from[0], from[1], 1 + from[2]);
  gl.uniform3f(u.uEye, eye[0] + wide / 2, eye[1] + high / 2, eye[2]);
  gl.uniform1f(u.uRise, rise);
  gl.uniform2f(u.uSoft, ...softOf(own));
}
/** Whatever is seen right from its edge would need all the room there is for a soft one. */
const LEAST = 1e-3;
/** How many pixels of the board one of the window covers in its middle: across, and down. Further away, it's more of them. */
export function softOf({ right, down, from, around }: Eye): [across: number, along: number] {
  const sum = (way: 0 | 1 | 2): number => from[way] + right[way] * around;
  const away = 1 + sum(2);
  const stepOf = (one: Step): readonly [across: number, along: number] => [
    one[0] - (sum(0) / away) * one[2],
    one[1] - (sum(1) / away) * one[2],
  ];
  const [across, along] = [stepOf(right), stepOf(down)];
  const size = Math.max(LEAST, Math.abs(across[0] * along[1] - across[1] * along[0]));
  return [Math.hypot(...along) / size, Math.hypot(...across) / size];
}
