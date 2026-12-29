// A color as a number, 0xRRGGBBAA: how much of it one sees, and what is between two of them.
import type { Color } from "#skin/skin";

/** How much of a color one sees, from 0 to 255. */
export const seenOf = (color = 0): number => color & 255;
/** Only so much of it, from 0 to 1. */
export const faded = (color: Color, part: number): Color =>
  ((color & 0xffffff00) | Math.round(seenOf(color) * part)) >>> 0;

/** Between two colors, as a browser does it: of what one sees less, less comes through. */
export function mixColor(from: Color, to: Color, part: number): Color {
  if (from === to) {
    return from;
  }
  const [a, b] = [seenOf(from) * (1 - part), seenOf(to) * part];
  const seen = Math.round(a + b);
  if (seen === 0) {
    return 0;
  }
  const mixed = [24, 16, 8].reduce((all, by) => {
    const light = (((from >>> by) & 255) * a + ((to >>> by) & 255) * b) / (a + b);
    return all | (Math.round(light) << by);
  }, seen);
  return mixed >>> 0;
}
