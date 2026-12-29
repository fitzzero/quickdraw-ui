// The colors of a chart. All of them come from the look, and light only shines where it's dark.
import type { ChartOptions } from "#chart/given";
import { mixColor } from "#skin/mix";
import { inksFor, inOrder, isDark, sumOf } from "#skin/shades";
import type { Color, Paper } from "#skin/skin";

/** The colors that belong to no lane, and how a look shows light. */
export interface Inks {
  /** Of the words, and so of the scale and of the plane. */
  readonly ink: Color;
  readonly ground: Color;
  /** Of all lanes together. */
  readonly sum: Color;
  /** Light only shines where it's dark. On paper there is none. */
  readonly isNight: boolean;
}
export const inksIn = (paper: Paper): Inks => ({
  ...{ ink: paper.ink, ground: paper.ground },
  ...{ sum: sumOf(paper), isNight: isDark(paper) },
});
/** So bright is the light right beside a line. */
export const SHINE = 0.22;
/** What shines is nearly white in its middle. */
export const brightOf = (ink: Color, isNight: boolean): Color =>
  isNight ? mixColor(ink, 0xffffffff, 0.14) : ink;
/** The kind of a lane says its color. Days have one after the other instead, from the light of today into dusk. */
export function inksOf(
  { lanes, depth = "each" }: Pick<ChartOptions, "lanes" | "depth">,
  paper: Paper,
): readonly Color[] {
  return depth === "each"
    ? inksFor(
        paper,
        lanes.map(({ kind = "rest" }) => kind),
      )
    : inOrder(paper, lanes.length);
}
