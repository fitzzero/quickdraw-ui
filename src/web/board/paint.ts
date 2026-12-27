// What a board is painted with. It's another one when the light changes, or when the window goes to another
// screen.
import { type BoardRuler, newRuler, type Widths } from "#board/letters";
import { type Color, inDark, inLight, type Skin } from "#skin/skin";
import type { Measure } from "#web/board/aim";
import { boardSkin, colorsIn, type Tint, tintOf } from "#web/board/tint";
import { titleLetters } from "#web/board/titles";
export { onDensity } from "#web/density";
import { newWidths } from "#web/widths";

/** Smaller than this on the screen, nobody can read a line of words, and it becomes a gray bar. */
export const READABLE = 5;

export interface Paint {
  readonly skin: Skin;
  readonly tint: Tint;
  /** Those of whoever else is there. */
  readonly colors: readonly Color[];
  readonly ruler: BoardRuler;
  readonly wideOf: Widths;
  /**
   * How many rings make a shadow. In the light, each may only be a bit darker than the next one, or one sees
   * their edges. In the dark, the ground has only a few steps left down to black.
   */
  readonly rings: number;
  /** How many pixels of the screen one of the window has. */
  readonly density: number;
  /** Pictures of letters measure themselves in here. */
  readonly gauge: HTMLElement;
}
export function newPaint(skin: Skin, isDark: boolean, gauge: HTMLElement): Paint {
  const own = boardSkin(isDark ? inDark(skin) : inLight(skin));
  const wideOf = newWidths();
  return {
    ...{ skin: own, tint: tintOf(own, isDark), colors: colorsIn(isDark), rings: isDark ? 6 : 14 },
    ...{ gauge, wideOf },
    ...{ ruler: newRuler(wideOf), density: window.devicePixelRatio },
  };
}
/** How large words are, for whatever a hand could take by them. */
export const measureOf = ({ skin, wideOf }: Paint, zoom: number): Measure => ({
  lettering: { letters: { ...skin.words, ...skin.names }, zoom, wideOf },
  titles: titleLetters(skin.words),
});
