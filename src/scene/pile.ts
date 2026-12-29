// All layers of a picture together: as one list for the engine, or as an SVG for a browser. The engine only copies them, and only
// when one of them is another one, or when they lie in another order.
import type { Lights } from "#engine/lights";
import type { Camera } from "#engine/places";
import type { SketchRoom } from "#engine/sketch";
import type { Layer } from "#scene/kept";
import { penThrough } from "#scene/pen";
import { SvgPencil } from "#sketch/svg";

export class Pile {
  private last: readonly (readonly [shapes: Lights, turn: number])[] = [];
  into(shapes: Lights, layers: readonly Layer[]): void {
    const [{ tag }, { last }] = [shapes, this];
    const all = layers.map((layer) => layer.kept.make(layer, tag));
    const isSame =
      shapes.count > 0 &&
      all.length === last.length &&
      all.every((one, k) => last[k]?.[0] === one && last[k]?.[1] === one.turn);
    if (!isSame) {
      this.last = all.map((one) => [one, one.turn]);
      shapes.clear();
      shapes.tag = tag;
      for (const one of all) {
        shapes.copy(one, 0, one.count, 0);
      }
    }
  }
}
/** An SVG has no camera. So each point goes where one sees it. */
export function svgOf(
  layers: readonly Layer[],
  camera: Camera,
  room: Pick<SketchRoom, "wide" | "high">,
): string {
  const pencil = new SvgPencil();
  const pen = penThrough(pencil, camera);
  for (const { draw } of layers) {
    draw(pen);
  }
  return pencil.html(room);
}
