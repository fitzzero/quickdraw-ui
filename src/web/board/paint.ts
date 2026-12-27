// What a board is painted with. It's another one when the light changes, or when the window goes to another
// screen.
import { type BoardRuler, newRuler, type Widths } from "#board/letters";
import { type Ink, inked } from "#skin/ink";
import { type Color, inDark, inLight, type Skin } from "#skin/skin";
import type { Measure } from "#web/board/aim";
import { boardSkin, colorsIn, type Sides, sidesOf, type Tint, tintOf } from "#web/board/tint";
import { widthsAbove } from "#web/board/titles";
import { newWidths } from "#web/widths";

export { Inks } from "#web/board/inks";
/** Smaller than this on the screen, nobody can read a line of words, and it becomes a gray bar. */
export const READABLE = 5;

export interface Paint {
  readonly isDark: boolean;
  readonly skin: Skin;
  /** The same for the light and for the dark, as a page wears it that somebody tries. */
  readonly both: Skin;
  /** What one sees of a slab from the side. */
  readonly sides: Sides;
  readonly tint: Tint;
  /** Those of whoever else is there. Nobody gets one that is 0. */
  readonly colors: readonly Color[];
  readonly ruler: BoardRuler;
  readonly wideOf: Widths;
  /** How many pixels of the screen one of the window has. */
  readonly density: number;
  /** Pictures of letters measure themselves in here. */
  readonly gauge: HTMLElement;
  /** The same by day, for paper. */
  readonly light: (density: number) => Paint;
}
/** A sheet is white already. So nothing is printed around the pages. */
const SHEET = { ground: 0xffffffff, dots: 0, shadow: 0 } satisfies Partial<Tint>;
const onSheet = (paint: Paint, density: number): Paint => ({
  ...paint,
  ...{ density, tint: { ...paint.tint, ...SHEET } },
});
/** Without an ink, the skin keeps its own colors. */
export function newPaint(skin: Skin, isDark: boolean, gauge: HTMLElement, ink?: Ink): Paint {
  const both = ink ? inked(ink, skin) : skin;
  const own = boardSkin(isDark ? inDark(both) : inLight(both));
  const wideOf = newWidths();
  const tint = tintOf(own, isDark);
  return {
    ...{ isDark, skin: own, both, tint, colors: colorsIn(isDark, tint.hand) },
    sides: sidesOf(tint, isDark),
    ...{ gauge, wideOf, light: (density) => onSheet(newPaint(skin, false, gauge, ink), density) },
    ...{ ruler: newRuler(wideOf), density: window.devicePixelRatio },
  };
}
/** How large words are, for whatever a hand could take by them. */
export const measureOf = (
  { skin, wideOf }: Pick<Paint, "skin" | "wideOf">,
  zoom: number,
): Measure => ({
  lettering: { letters: { ...skin.words, ...skin.names }, zoom, wideOf },
  titles: widthsAbove(skin.words, wideOf),
});
