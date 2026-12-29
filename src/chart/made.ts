// Puts a composed chart onto the list of the engine, or into an SVG. The list stays as it is for as long as everything that it
// was made of does, and while somebody only looks around it, that's all of it.
import type { Composed } from "#chart/compose";
import { drawChart, type Scene } from "#chart/draw";
import { penThrough, type SpacePen } from "#scene/pen";
import { drawSmall } from "#chart/small";
import type { Lights } from "#engine/lights";
import type { SketchRoom } from "#engine/sketch";
import { SvgPencil } from "#sketch/svg";

function drawInto(pen: SpacePen, { scene }: Composed, lifts: Scene["lifts"]): void {
  const draw = scene.side.given.isSmall ? drawSmall : drawChart;
  draw({ ...scene, pen, lifts });
}
/** All that a list of shapes is made of. */
const madeOf = ({ scene }: Composed, lifts: Scene["lifts"]): readonly unknown[] => {
  const { side, pose, stage, high, much, chosen, plane, lane, times } = scene;
  return [
    ...[side, high, much, chosen, plane, lane?.much, stage.wide, stage.gap, stage.edge],
    ...[pose.apart, pose.stacked, pose.front, pose.others, scene.ink, scene.ground, scene.sum],
    ...times,
    ...lifts.map((lift) => Math.round(lift * 4)),
  ];
};
export class Made {
  private of: readonly unknown[] = [];
  draw(shapes: Lights, composed: Composed, lifts: Scene["lifts"]): void {
    const next = madeOf(composed, lifts);
    const isSame = next.length === this.of.length && next.every((one, k) => one === this.of[k]);
    if (!isSame || shapes.count === 0) {
      this.of = next;
      const { tag } = shapes;
      shapes.clear();
      shapes.tag = tag;
      drawInto(shapes, composed, lifts);
    }
    shapes.camera = composed.camera;
  }
}
export function htmlOf(
  composed: Composed,
  lifts: Scene["lifts"],
  room: Pick<SketchRoom, "wide" | "high">,
): string {
  const pen = new SvgPencil();
  drawInto(penThrough(pen, composed.camera), composed, lifts);
  return pen.html(room);
}
