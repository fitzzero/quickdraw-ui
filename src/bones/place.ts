// What a place such as "top right" says in each direction.
import type { Place } from "#bones/tree";

/** 0 is across the screen, 1 is down. */
export type Way = 0 | 1;
/** Where a box sits in one direction. "fill": nothing is said about it, so it fills what is there. */
export type Sits = "fill" | "start" | "middle" | "end";

/** `middle` counts only for the direction that the other word leaves open. */
export function sitsAt(place: Place | undefined, way: Way): Sits {
  const words = place?.split(" ") ?? [];
  const [start, end] = way === 0 ? ["left", "right"] : ["top", "bottom"];
  if (words.includes(start)) {
    return "start";
  }
  if (words.includes(end)) {
    return "end";
  }
  return words.includes("middle") ? "middle" : "fill";
}
