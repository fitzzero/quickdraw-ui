// What a place such as "top right" says in each direction.
import type { Kind, Place } from "#bones/tree";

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

/** What one presses or looks at. In a row, nobody means a tower as high as the row. */
const SMALL = new Set<Kind | undefined>(["button", "field", "toggle", "link", "picture", "model"]);
/**
 * Whether a box stands in the middle of the height of a row when it says nothing about that, and is only as
 * high as it is by itself. One with others in it fills that height, and so do words and plain boxes.
 */
export const isSmall = (
  { kind, over }: { readonly kind?: Kind | undefined; readonly over?: string | undefined },
  holds: boolean,
): boolean => !holds && over === undefined && SMALL.has(kind);
