// A field for many lines: which one that is, and how high that makes it. Both twins ask here, the browser's and the
// engine's.
import { hasOneLine } from "#bones/takes";
import { type Box, mostOf } from "#bones/tree";
import type { Full } from "#skin/skin";

/** Nobody draws a field higher than this for one line. */
const ONE_LINE = 64;
/** What the drawing says about the height of a field for many lines. */
export interface Long {
  /** It's always so many lines high. */
  readonly lines?: number;
  /** It's one line high, and grows with what somebody writes, up to so many. */
  readonly upTo?: number;
}
/**
 * Without either of these, its height comes from a size or from what is around it. Nothing comes back for a field with
 * one line, which a password always has, or for any other box. `isInRow` says that the boxes around it go from left to right.
 */
export function longOf(box: Box, isInRow: boolean): Long | undefined {
  const { kind, takes, rest, over, high, lines } = box;
  if (kind !== "field" || hasOneLine(takes)) {
    return undefined;
  }
  // A part used again can say several of these. On a page, the rest comes before a size, and a size before lines.
  if (rest && !isInRow && over === undefined) {
    return {};
  }
  if (high !== undefined) {
    return high > ONE_LINE ? {} : undefined;
  }
  if (lines === undefined || mostOf(lines) < 2) {
    return undefined;
  }
  return typeof lines === "number" ? { lines } : lines;
}
/** Its first line stands where the only one of another field does, and each one more makes it higher by just that. */
export function forLong(look: Full): Full {
  const padY = Math.max(look.padY, (look.high - look.words.line) / 2);
  return padY === look.padY ? look : { ...look, padY };
}
/** How high a field is with so many lines. */
export const highWith = (lines: number, { padY, words }: Full): number =>
  padY * 2 + lines * words.line;
