// A picture of a scene is made of layers, from the back to the front. Each says what it's made of, and has a list of shapes that
// stays as it is for as long as that does. So while only the camera moves, or a single tower grows, all others are only copied.
import { Lights } from "#engine/lights";
import type { SpacePen } from "#scene/pen";

export interface Layer {
  readonly kept: Kept;
  /** When none of this is another one, neither is what one sees. */
  readonly of: readonly unknown[];
  readonly draw: (pen: SpacePen) => void;
}
export class Kept {
  private readonly shapes = new Lights();
  private of: readonly unknown[] | undefined;
  /** `tag` is the number of the box that all of it belongs to. */
  make({ of, draw }: Pick<Layer, "of" | "draw">, tag: number): Lights {
    const { shapes, of: last } = this;
    const isSame =
      last?.length === of.length && shapes.tag === tag && of.every((one, k) => one === last[k]);
    if (!isSame) {
      this.of = of;
      shapes.clear();
      shapes.tag = tag;
      draw(shapes);
    }
    return shapes;
  }
}
