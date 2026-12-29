// A color as CSS writes it. It's apart from the style sheets of a page, so that a board, which has none of those,
// doesn't bring them along.
import type { Color } from "#skin/skin";

export const css = (color: Color): string => `#${(color >>> 0).toString(16).padStart(8, "0")}`;
