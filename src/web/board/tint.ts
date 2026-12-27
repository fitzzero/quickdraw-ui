// The colors of a board: those of its skin, and a few for what is around the pages.
import type { Color, Skin } from "#skin/skin";
import { css } from "#twin/color";

export interface Tint {
  /** What the pages lie on, and its dots. */
  readonly ground: Color;
  readonly dots: Color;
  /** A page has an edge of its own, or nobody would see where it ends. */
  readonly edge: Color;
  /** One ring of a page's shadow. There are many of them. */
  readonly shadow: Color;
  /** What isn't said by a page: names, hints and the bar. */
  readonly raised: Color;
  readonly ink: Color;
  readonly soft: Color;
  /** Whatever belongs to the hand: what it draws, and what it has selected. */
  readonly hand: Color;
  /** What lies on top of a page, and its edge. */
  readonly top: Color;
  readonly rim: Color;
}
export const tintOf = ({ paper, kinds, over }: Skin, isDark: boolean): Tint => ({
  ...(isDark
    ? { ground: 0x0c0b11ff, dots: 0x3a3357ff, shadow: 0x0000001c }
    : { ground: 0xe3e7f1ff, dots: 0xb4bdd3ff, shadow: 0x1b244003 }),
  edge: kinds.box?.edge ?? paper.names,
  raised: paper.depths[isDark ? 1 : 0] ?? paper.ground,
  ink: paper.ink,
  soft: paper.names,
  hand: isDark ? 0x9b87e6ff : paper.ring,
  top: over?.fill ?? paper.ground,
  rim: over?.edge ?? paper.ring,
});
/**
 * The colors of whoever else is there. Nobody gets violet, because that's one's own hand. In the light they're
 * dark enough for light letters on them, and in the dark the other way round.
 */
export const colorsIn = (isDark: boolean): readonly Color[] =>
  isDark
    ? [0xf783acff, 0x3bc9dbff, 0xffa94dff, 0x69db7cff, 0x74c0fcff, 0xffd43bff, 0xff8787ff]
    : [0xb3215aff, 0x0a6c7dff, 0xb0430cff, 0x23702fff, 0x1864abff, 0x765800ff, 0xb42323ff];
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
