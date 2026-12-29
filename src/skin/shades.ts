// The colors for whatever code draws: charts, meters, whole scenes. A look says which ones it has for that, in its `paper`. A
// skin that says nothing about it has one ink, and gives shades of that.
import { colorOf, type Lab, labOf, lightOf } from "#skin/lab";
import type { Color, Paper } from "#skin/skin";

/**
 * From the front to the back: how light the first shade of a color is, and the last one, by day and at night. What is nearest
 * stands out most from the page, and even the last one still does.
 */
const [DAY, NIGHT] = [
  [0.36, 0.6],
  [0.86, 0.55],
] as const;
/** From where on a page is a light one. */
const LIGHT = 0.6;
const lightnessOf = (color: Color): number => labOf(lightOf(color))[0];
/** Light only shines on a dark page. On a bright one, whoever draws has to do without it. */
export const isDark = ({ ground }: Pick<Paper, "ground">): boolean => lightnessOf(ground) <= LIGHT;
/** Evenly from the first to the last. When there's only one, it's in the middle. */
const stepsTo = (count: number): readonly number[] =>
  Array.from({ length: count }, (_, k) => (count === 1 ? 0.5 : k / (count - 1)));

/** So many shades of a color, for the parts of one thing, by even steps. The first one stands out most from the page. */
export function shadesOf(
  color: Color,
  count: number,
  { ground }: Pick<Paper, "ground">,
): readonly Color[] {
  const [, red, yellow] = labOf(lightOf(color));
  const [front, back] = isDark({ ground }) ? NIGHT : DAY;
  return stepsTo(count).map((part) => colorOf([front + (back - front) * part, red, yellow]));
}
/**
 * For what has an order, such as the last seven days: so many colors, from the first to the last by even steps. Without an
 * `order` in the look, they're shades of its ink.
 */
export function inOrder(paper: Paper, count: number): readonly Color[] {
  const { order = [], ink } = paper;
  if (order.length < 2) {
    return shadesOf(ink, count, paper);
  }
  const all = order.map((color) => labOf(lightOf(color)));
  return stepsTo(count).map((part) => {
    const at = Math.min(order.length - 2, Math.floor(part * (order.length - 1)));
    const between = part * (order.length - 1) - at;
    const [from, to] = [all[at], all[at + 1]] as [Lab, Lab];
    const mixed = from.map((one, k) => one + ((to[k] ?? 0) - one) * between);
    return colorOf(mixed as unknown as Lab);
  });
}
/**
 * A color for each of these things, which are named by their kinds. Whatever is of one kind has shades of the same color, from
 * the front to the back. A kind that the look doesn't know has the color of its `rest`.
 */
export function inksFor(paper: Paper, kinds: readonly string[]): readonly Color[] {
  const { things, ink } = paper;
  const all = [...new Set(kinds)];
  const own = shadesOf(ink, all.length, paper);
  const known = all.map((kind, k) => things?.[kind] ?? things?.["rest"] ?? own[k] ?? ink);
  const made = known.map((color, k) => {
    const count = kinds.filter((kind) => kind === all[k]).length;
    return count > 1 ? shadesOf(color, count, paper) : [color];
  });
  const next = all.map(() => 0);
  return kinds.map((kind) => {
    const k = all.indexOf(kind);
    const nth = next[k] ?? 0;
    next[k] = nth + 1;
    return made[k]?.[nth] ?? ink;
  });
}
/** The color for all of them together, such as a line above a whole chart. */
export const sumOf = ({ sum, ink }: Paper): Color => sum ?? ink;
/** The color that says that somebody should look. A look without one has nothing louder than its words. */
export const alarmOf = ({ alarm, ink }: Paper): Color => alarm ?? ink;
