// The colors of a board: those of its skin, and one for each of the others who are there. Nothing else on it has a
// color, so whoever is there stands out.
import type { Color, Skin } from "#skin/skin";
import { css } from "#twin/color";

export interface Tint {
  /** What the pages lie on, and its dots. */
  readonly ground: Color;
  readonly dots: Color;
  /** A page has an edge of its own, or nobody would see where it ends. */
  readonly edge: Color;
  /** The shadow of a page, where it's darkest. */
  readonly shadow: Color;
  /** What isn't said by a page: names, hints and the bar. */
  readonly raised: Color;
  readonly ink: Color;
  readonly soft: Color;
  /** Whatever belongs to the hand: what it draws, and what it has selected. */
  readonly hand: Color;
  /** The arrows, and what they do. One that the hand means is in its color. */
  readonly arrows: Color;
  /** What lies on top of a page, and its edge. */
  readonly top: Color;
  readonly rim: Color;
}
export function tintOf({ paper, kinds, over }: Skin, isDark: boolean): Tint {
  const { ground, depths, ink, names, ring, shade } = paper;
  const edge = kinds.box?.edge ?? names;
  const { fill, ...around } = paper.board ?? {
    ...{ fill: ground, dots: edge, shadow: shade, hand: ring },
  };
  return {
    ...{ arrows: names, ...around, ground: fill, edge, ink, soft: names },
    raised: depths[isDark ? 1 : 0] ?? ground,
    ...{ top: over?.fill ?? ground, rim: over?.edge ?? ring },
  };
}
/** What one sees of a slab from the side: its color, and how light each of its sides is. */
export interface Sides {
  readonly side: Color;
  readonly shades: readonly [left: number, right: number, top: number, bottom: number];
}
/** The sides are in the color of the lines, or nearly. The light comes from above and a bit from the left. */
export const sidesOf = ({ edge, soft, raised }: Tint, isDark: boolean): Sides =>
  isDark
    ? { side: mixed(edge, soft, 0.22), shades: [0.9, 0.62, 1.25, 0.92] }
    : { side: mixed(edge, raised, 0.16), shades: [0.96, 0.86, 1.06, 0.84] };
/**
 * The colors of whoever else is there. In the light they're dark enough for light letters on them, and in the dark the
 * other way round.
 */
const PEOPLE = {
  day: [
    ...[0xb3215aff, 0x0a6c7dff, 0xb0430cff, 0x23702fff],
    ...[0x1864abff, 0x765800ff, 0xb42323ff, 0x5f3dc4ff],
  ],
  night: [
    ...[0xf783acff, 0x3bc9dbff, 0xffa94dff, 0x69db7cff],
    ...[0x74c0fcff, 0xffd43bff, 0xff8787ff, 0xb197fcff],
  ],
} as const;
/** Nobody gets one that looks like one's own hand. There is a 0 in its place, so all others keep theirs. */
export const colorsIn = (isDark: boolean, hand: Color): readonly Color[] =>
  PEOPLE[isDark ? "night" : "day"].map((color) => (isAlike(color, hand) ? 0 : color));

/** So near to each other on the wheel of colors, two of them have the same name. It goes round in 6. */
const NEAR = 0.45;
/** With less color in it than that, it's a gray, and looks like none of them. */
const GRAY = 0.2;
function isAlike(one: Color, two: Color): boolean {
  const [[a, isGray], [b, isOtherGray]] = [wheelOf(one), wheelOf(two)];
  const far = Math.abs(a - b);
  return !isGray && !isOtherGray && Math.min(far, 6 - far) < NEAR;
}
/** Where a color stands on that wheel, from red over green and blue to red again. */
function wheelOf(color: Color): readonly [at: number, isGray: boolean] {
  const [red, green, blue] = [24, 16, 8].map((by) => (color >>> by) & 255) as [
    ...[number, number, number],
  ];
  const most = Math.max(red, green, blue);
  const far = most - Math.min(red, green, blue);
  const at =
    most === red
      ? (green - blue) / far
      : most === green
        ? 2 + (blue - red) / far
        : 4 + (red - green) / far;
  return [(at + 6) % 6, far <= most * GRAY];
}
/** The same color, but one sees only so much of it. */
export const faded = (color: Color, part: number): Color =>
  ((color & 0xffffff00) | Math.round((color & 255) * part)) >>> 0;
/** So much of a color over another one. Nothing shines through that. */
export const mixed = (under: Color, over: Color, part: number): Color =>
  [24, 16, 8].reduce((color, by) => {
    const [from, to] = [(under >>> by) & 255, (over >>> by) & 255];
    return color | (Math.round(from + (to - from) * part) << by);
  }, 255) >>> 0;
/** The same for the parts of a board that are HTML. */
export const writeTint = (element: HTMLElement, tint: Tint): void => {
  for (const [name, color] of Object.entries(tint)) {
    element.style.setProperty(`--${name}`, css(color));
  }
};
/** The skin as a board uses it: a page has an edge, because there is more than one. */
export const boardSkin = (skin: Skin): Skin => ({
  ...skin,
  kinds: {
    ...skin.kinds,
    screen: { ...skin.kinds.screen, line: 1, round: 8, edge: skin.kinds.box?.edge ?? 0 },
  },
});
