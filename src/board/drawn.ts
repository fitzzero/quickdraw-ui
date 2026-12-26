// What somebody draws or carries, and one place that it could take.
import type { Way } from "#bones/place";
import type { Box } from "#bones/tree";
import type { Laid } from "#board/lay";
import type { Names } from "#board/names";
import type { Reading } from "#board/reading";
import type { Rect } from "#board/rect";

/** What a hand aims at: a rectangle on a page. */
export interface Aim {
  readonly laid: Laid;
  readonly rect: Rect;
  /** How far off a hand may be. */
  readonly slack: number;
}
export interface Drawn extends Aim {
  /** The new box, before anything is known about its size and its place. */
  readonly what: Box;
  readonly names: Names;
  /** Nothing is to be seen where it was drawn. */
  readonly isFree: boolean;
}

/** One place, and what it takes to get there. */
export interface Try extends Pick<Reading, "how" | "changes" | "box"> {
  /** How the box and its neighbors follow each other there. */
  readonly along: Way;
  /** What speaks for it or against it from the start, in pixels. */
  readonly extra: number;
  /** It goes up to the others through free room. How far, that matters little. */
  readonly isLoose?: boolean;
}
