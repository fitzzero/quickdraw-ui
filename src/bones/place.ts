// What a place such as "top right" says in each direction, and how big a page is.
import { type Box, isPart, type Kind, type Place } from "#bones/tree";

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

/** No page or part of a back end is narrower than this. */
export const PART_WIDE = 200;
/** How big a page is at least. A screen without a size is a phone. */
export const leastOf = ({
  kind,
  wide = isPart(kind) ? PART_WIDE : 390,
  high = kind === "screen" ? 844 : 0,
}: Box): { readonly wide: number; readonly high: number } => ({ wide, high });

/** What one presses or pulls. In a row, nobody means a tower as high as the row. */
const PRESSED = new Set<Kind | undefined>([
  ...(["button", "field", "choice", "toggle", "tick", "slider", "link"] as const),
]);
/** It has no height by itself. So without one it fills that of a row, and stands in the middle with one. */
export const isPicture = (kind: Kind | undefined): boolean =>
  kind === "picture" || kind === "model";
/**
 * Whether a box stands in the middle of the height of a row when it says nothing about that, and is only as
 * high as it is by itself. One with others in it fills that height, and so do words and plain boxes.
 */
export const isSmall = ({ kind, over, high }: Sized, holds: boolean): boolean =>
  !holds && over === undefined && (PRESSED.has(kind) || (isPicture(kind) && high !== undefined));
interface Sized {
  readonly kind?: Kind | undefined;
  readonly over?: string | undefined;
  readonly high?: number | undefined;
}
