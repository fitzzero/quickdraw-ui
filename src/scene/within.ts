// What lies behind a page takes the room of one of its boxes there, such as the middle between two panels. Whoever draws doesn't
// have to know: they count from the corner of that room, and here all of it is brought to the page and back.
import type { Camera } from "#engine/places";
import type { Point, Rect } from "#engine/shape";
import type { Heard, Passing, SketchRoom } from "#engine/sketch";

/** The room of the box with this name, or all of it. Nothing comes back while nobody knows where that box lies. */
export const areaIn = (
  { wide, high, rectOf }: SketchRoom,
  within: string | undefined,
): Rect | undefined => (within === undefined ? { x: 0, y: 0, wide, high } : rectOf(within));
const minus = ([x, y]: Point, area: Rect): Point => [x - area.x, y - area.y];
/** The same room as if there were nothing else. */
export function innerRoom(room: SketchRoom, area: Rect): SketchRoom {
  const { place, passing } = room;
  const inner = passing && ({ ...passing, middle: minus(passing.middle, area) } satisfies Passing);
  return {
    ...{ ...room, wide: area.wide, high: area.high, passing: inner },
    place: (name, [x, y], how) => place(name, [x + area.x, y + area.y], how),
  };
}
/** What a hand does, from the corner of that room. */
export function innerHeard(heard: Heard, area: Rect): Heard {
  if (heard.does === "key" || heard.does === "told") {
    return heard;
  }
  const { at } = heard;
  return { ...heard, at: at && minus(at, area) } as Heard;
}
/** A camera whose picture lies so far to the right and further down. */
export function movedBy(camera: Camera, { x, y }: Pick<Rect, "x" | "y">): Camera {
  const away = camera.slice(8);
  return camera.map((one, k) => (k < 8 ? one + (k < 4 ? x : y) * (away[k % 4] ?? 0) : one));
}
