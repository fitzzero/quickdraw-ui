// Whoever draws a chart or a scene gives points in space, and one of these brings them onto the page.
import type { Beam, Lights, LightSheet } from "#engine/lights";
import type { Camera } from "#engine/places";
import type { Place } from "#engine/points";
import type { Point, Spot } from "#engine/shape";
import { seenAt } from "#scene/eye";
import type { Pencil } from "#sketch/pencil";

/** The list of the engine takes points in space as they are. */
export type SpacePen = Pick<Lights, "beam" | "line" | "sheet">;
/** Any other pencil gets the points where one sees them. */
export function penThrough(pen: Pencil, camera: Camera): SpacePen {
  const see = (spot: Place): Point => seenAt(camera, spot as Spot);
  const all = (spots: readonly (Place | undefined)[]): readonly (Point | undefined)[] =>
    spots.map((spot) => spot && see(spot));
  return {
    beam: (from: Place, to: Place, beam: Beam) => pen.beam(see(from), see(to), beam),
    line: (points: Parameters<Lights["line"]>[0], beam: Beam) => pen.line(all(points), beam),
    sheet: (upper: Parameters<Lights["sheet"]>[0], lower: typeof upper, sheet: LightSheet) =>
      pen.sheet(all(upper), all(lower), sheet),
  };
}
