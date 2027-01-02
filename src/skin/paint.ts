// What a look can say for a color: a number, one out of its palette, or a few that run into each other. And what its page lies on. A
// skin only has numbers, and `dress` in src/flesh makes them.
import type { Color, Colors, Letters, Look, Seen, Skin } from "#skin/skin";

/** In hundredths, so a quarter is 25. The compiler says so when somebody writes 0.25. */
type Hundredths<N extends number> = `${N}` extends `0.${string}`
  ? "these are hundredths, so a quarter is 25 and not 0.25"
  : N;
/** A color by day and at night, as `palette` in src/flesh makes it. */
export interface Tone {
  readonly day: Color;
  readonly night: Color;
  /** Only so much of it: with 25, three quarters of what lies below it shine through. */
  readonly at: <const N extends number>(much: Hundredths<N>) => Tone;
  /** So far on the way to another color. With the color of the words, that's darker by day and lighter at night. */
  readonly mix: <const N extends number>(other: Paint, much: Hundredths<N>) => Tone;
  /** So far on the way to white, or to black. */
  readonly lighter: <const N extends number>(much: Hundredths<N>) => Tone;
  readonly darker: <const N extends number>(much: Hundredths<N>) => Tone;
  /** What one can read on it, when nothing shines through: white, or black where nobody could read that. */
  readonly on: Tone;
}
/** What a look can say for a color: a number, or one out of its palette. */
export type Paint = Color | Tone;
/** Two or three colors that run into each other. */
export interface Run<C = Paint> {
  readonly from: C;
  /** The one in the middle. */
  readonly via?: C;
  readonly to: C;
  /** Which way it goes. Without it, that's down. */
  readonly goes?: "down" | "right" | "down right" | "up right";
}

/** What the page lies on. */
export interface Behind<C = Paint> {
  readonly fill: C | Run<C>;
  /** One every so many pixels, and so large from its middle to its edge. */
  readonly dots?: { readonly every: number; readonly size: number; readonly ink: C };
  readonly far?: Far<C>;
}
/**
 * Two soft lights far behind the page, as of a city at night: one a bit to the left of its middle, and one a bit to the right.
 * How much one sees of a color says how strong its light is.
 */
export interface Far<C = Paint> {
  readonly from: C;
  readonly to: C;
}

/** Whether a skin asks to draw the list of options of a closed choice itself. */
export const skinWantsOptions = ({ options, boxes }: Skin, addresses: readonly string[]): boolean =>
  options !== undefined ||
  addresses.some(
    (a) => boxes?.[`${a}.Options`] !== undefined || boxes?.[`${a}.Option`] !== undefined,
  );

export function optionsLooksOf(
  skin: Skin,
  { addresses, isOptions, isListOption }: Seen,
): readonly Look[] | undefined {
  if (isOptions) {
    const base: Look = { pad: 6, gap: 2, round: Math.min(skin.over?.round ?? 12, 16) };
    return [skin.over, base, skin.options, ...addresses.map((a) => skin.boxes?.[a])].filter(
      (look): look is Look => typeof look === "object",
    );
  }
  if (isListOption) {
    const base: Look = { pad: [8, 12], high: 44, round: 6, fill: 0, line: 0 };
    return [base, skin.many, ...addresses.map((a) => skin.boxes?.[a])].filter(
      (look): look is Look => typeof look === "object",
    );
  }
  return undefined;
}

const COLORS: Record<keyof Colors | "more", 1> = {
  ...{ fill: 1, edge: 1, ink: 1, pressed: 1, off: 1, on: 1, wrong: 1 },
  more: 1,
};
/** Only the colors of a look, or everything but them. */
export const partOfLook = (look: Look, isColor: boolean): Look =>
  Object.fromEntries(Object.entries(look).filter(([name]) => name in COLORS === isColor));

type Named<T> = Readonly<Record<string, T | undefined>>;
function dye(
  looks: Named<Look> = {},
  colors: Named<Colors> = {},
  isAnew = false,
): Readonly<Record<string, Look>> {
  const names = new Set([...Object.keys(looks), ...Object.keys(colors)]);
  return Object.fromEntries(
    [...names].map((name) => {
      const [look = {}, own] = [looks[name], colors[name]];
      return [name, { ...(isAnew && own ? partOfLook(look, false) : look), ...own }];
    }),
  );
}
/** All colors of a skin, for the day or for the night. */
export type Side = NonNullable<Skin["dark"]>;
/** A skin with these colors. All of its sizes stay, and all colors that these say nothing about. */
export function dyed(skin: Omit<Skin, "paper" | "dark">, side: Side, isAnew = false): Skin {
  const {
    kinds,
    boxes,
    many = {},
    placed = {},
    low = {},
    inOver = {},
    over = {},
    options,
    ...others
  } = skin;
  const { paper, marks, kinds: ownKinds, boxes: ownBoxes, options: ownOptions, ...layers } = side;
  const baseLayers = {
    many,
    placed,
    low,
    inOver,
    over,
    ...(options !== undefined && { options }),
  };
  const sideLayers = { ...layers, ...(ownOptions !== undefined && { options: ownOptions }) };
  return {
    ...others,
    ...(marks && { marks }),
    paper,
    ...dye(baseLayers, sideLayers, isAnew),
    kinds: dye(kinds, ownKinds, isAnew),
    ...((boxes ?? ownBoxes) && { boxes: dye(boxes, ownBoxes) }),
  };
}
/** The skin as it is in the dark, whatever the device says. */
export function inDark(skin: Skin): Skin {
  const { dark, ...light } = skin;
  return dark ? dyed(light, dark) : skin;
}
/** The skin as it is in the light, whatever the device says. */
export const inLight = ({ dark: _dark, ...light }: Skin): Skin => light;
/** The skin without the names of boxes. */
export const withoutNames = ({ names: _names, ...skin }: Skin): Skin => skin;
/**
 * The skin with larger words, for whoever has told their device that they want them. A box that holds words grows
 * with them, also where the drawing says how high it is.
 */
export function larger(skin: Skin, by: number): Skin {
  const grow = <L extends Partial<Letters>>(letters: L): L => {
    const { size, line, track } = letters;
    return {
      ...letters,
      ...(size !== undefined && { size: size * by }),
      ...(line !== undefined && { line: Math.round(line * by) }),
      ...(track !== undefined && { track: track * by }),
    };
  };
  const all = (looks: Named<Look> = {}): Readonly<Record<string, Look>> =>
    Object.fromEntries(
      Object.entries(looks).flatMap(([name, look]) => (look ? [[name, own(look)]] : [])),
    );
  const own = (look: Look): Look => (look.words ? { ...look, words: grow(look.words) } : look);
  const { words, names, kinds, boxes, options, ...others } = skin;
  const { many = {}, placed = {}, low = {}, inOver = {}, over = {} } = others;
  const layers = all({
    many,
    placed,
    low,
    inOver,
    over,
    ...(options !== undefined && { options }),
  });
  return {
    ...{ ...others, words: grow(words), larger: (skin.larger ?? 1) * by },
    ...(names && { names: grow({ ...words, ...names }) }),
    ...{ kinds: all(kinds), boxes: all(boxes), ...layers },
  };
}
