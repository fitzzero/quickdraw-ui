// How things look. A skin is plain data, one typed object for a whole app. It never says what is
// there, so a page in another skin is the same page. The twin's CSS and the engine's own layout
// both read it, so no distance is written down twice.
import type { Box, Kind } from "#bones/tree";

/** 0xRRGGBBAA */
export type Color = number;

/** Type without its color. All sizes in a skin are pixels. */
export interface Letters {
  readonly font: string;
  readonly size: number;
  readonly weight: number;
  /** How high a line is. */
  readonly line: number;
}

/** The colors of a box in another state. */
export interface Off {
  readonly fill: Color;
  readonly edge: Color;
  readonly ink: Color;
}
/** The colors of one kind of box. */
export interface Colors {
  readonly fill?: Color;
  readonly edge?: Color;
  /** Its words. */
  readonly ink?: Color;
  /** Its fill while somebody holds it down. For a toggle, the fill of its switch while it's on. */
  readonly pressed?: Color;
  /** Nobody can use it right now. */
  readonly off?: Off;
  /** It's the button or the link that somebody has chosen, such as the tab one is on. */
  readonly on?: Off;
}
/** How one kind of box looks. */
export interface Look extends Colors {
  /** Room inside: the same on all sides, or one number for above and below and one for the sides. */
  readonly pad?: number | readonly [updown: number, sides: number];
  /** Room between the boxes in it. */
  readonly gap?: number;
  /** How thick its edge is. It's drawn inside of the box and takes no room. */
  readonly line?: number;
  /** How round its corners are. */
  readonly round?: number;
  /** The least it gets when the drawing gives it no size. */
  readonly wide?: number;
  readonly high?: number;
  readonly words?: Partial<Letters>;
  /** Its words stand in the middle and not at the left. */
  readonly middle?: boolean;
  /** A cross from corner to corner: a picture goes here. */
  readonly crossed?: boolean;
}

/** What a box is for a skin. A kind that isn't in there looks like a plain box, or like what it holds. */
type Sort = Kind | "box" | "row" | "column";
/** What a skin says about boxes. Where two of these fit a box, the one further down counts. */
export interface Looks<L> {
  readonly kinds: Partial<Readonly<Record<Sort, L>>>;
  /** One of many. */
  readonly many?: L;
  /** What holds others inside of a low row, such as one that is 72 high. There's little room. */
  readonly low?: L;
  /** What is inside of something that lies over something else. */
  readonly inOver?: L;
  /** What lies over something. */
  readonly over?: L;
  /** A single box, by its whole address. */
  readonly boxes?: Readonly<Record<string, L>>;
}
/** What is around the pages of a board. */
export interface Ground {
  /** What the pages lie on, and its dots. */
  readonly fill: Color;
  readonly dots: Color;
  /** The shadow of a page, where it's darkest. */
  readonly shadow: Color;
  /** Whatever belongs to one's own hand: what it draws, and what it has selected. */
  readonly hand: Color;
  /** The arrows, and what they do. Without it, they're as quiet as names. */
  readonly arrows?: Color;
}
/** The colors of a page that belong to no box. */
export interface Paper {
  /** What lies behind the page. */
  readonly ground: Color;
  /** Without it, a board takes the colors of its pages for that. */
  readonly board?: Ground;
  /** What lies between a dialog and the page below it. */
  readonly shade: Color;
  readonly ink: Color;
  /** What a field says while it's empty. */
  readonly hint: Color;
  /** The ring around whatever has the focus. */
  readonly ring: Color;
  /** What lies over marked words, so it has to be see-through. */
  readonly mark: Color;
  /** The names of boxes. */
  readonly names: Color;
  /** The fill of a box that has none of its own: how many boxes lie around it says which. */
  readonly depths: readonly Color[];
}
export interface Skin extends Looks<Look> {
  readonly name: string;
  readonly paper: Paper;
  readonly words: Letters;
  /** Every box shows its name, in these letters. Without them, none does. */
  readonly names?: Partial<Letters>;
  /** The same skin in the dark. It holds only colors, so nothing moves when the light changes. */
  readonly dark?: Looks<Colors> & { readonly paper: Paper };
}

/** Everything a skin says about one box, with nothing left open. */
export interface Full {
  readonly padY: number;
  readonly padX: number;
  /** Room before its words: a toggle draws its switch there. */
  readonly lead: number;
  readonly gap: number;
  readonly line: number;
  readonly round: number;
  readonly wide: number;
  readonly high: number;
  readonly words: Letters;
  readonly middle: boolean;
  readonly crossed: boolean;
  readonly fill: Color;
  readonly edge: Color;
  readonly ink: Color;
  readonly pressed: Color;
  readonly off: Off;
  readonly on: Off;
}
/** What a skin has to know about a box. */
export interface Seen {
  readonly box: Box;
  /** Its whole address, and before it that of the part it repeats. */
  readonly addresses: readonly string[];
  /** Whether other boxes are inside of it. */
  readonly holds: boolean;
  /** It only puts those in order, and shows nothing itself. */
  readonly isBare: boolean;
  /** How many boxes lie around it, without those that show nothing. */
  readonly depth: number;
  readonly isInLow: boolean;
  readonly isInOver: boolean;
}

/** The switch of a toggle, and the room between it and the words. */
export const SWITCH = { wide: 36, high: 20, gap: 8 } as const;

/** What a kind says. A button that holds others has the room of a row or a column, and its own colors. */
function looksOfKind({ kinds }: Skin, { box, holds }: Seen): readonly (Look | undefined)[] {
  const own = box.kind && kinds[box.kind];
  if (own && (!holds || box.kind === "screen")) {
    return [own];
  }
  const plain = kinds[holds ? (box.row ? "row" : "column") : "box"];
  return [plain, own && partOf(own, true)];
}
const COLORS: Record<keyof Colors, 1> = { fill: 1, edge: 1, ink: 1, pressed: 1, off: 1, on: 1 };
/** Only the colors of a look, or everything but them. */
const partOf = (look: Look, isColor: boolean): Look =>
  Object.fromEntries(Object.entries(look).filter(([name]) => name in COLORS === isColor));

/** What fits a box, the strongest last. */
function looksOf(skin: Skin, seen: Seen): readonly Look[] {
  const { box, addresses, holds, isBare, isInLow, isInOver } = seen;
  // Whatever can be pressed keeps its own colors, wherever it is.
  const isPressed = box.kind === "button" || box.kind === "link";
  return [
    ...looksOfKind(skin, seen),
    box.many && skin.many,
    isInLow && holds && skin.low,
    isBare && { pad: 0, line: 0, fill: 0 },
    isInOver && !isPressed && skin.inOver,
    box.over !== undefined && !isPressed && skin.over,
    ...addresses.map((address) => skin.boxes?.[address]),
  ].filter((look): look is Look => typeof look === "object");
}

/** Only these can stay open. They follow from the others. */
type Open = "pressed" | "off" | "on";
type Settled = Required<Omit<Look, Open>> & Pick<Look, Open>;
const PLAIN = {
  ...{ pad: 0, gap: 0, line: 0, round: 0, wide: 0, high: 0 },
  ...{ middle: false, crossed: false, edge: 0 },
};

const known = new WeakMap<Skin, Map<Kind | undefined, Full[]>>();
/** Everything the skin says about a box. Boxes of the same sort share one answer. */
export function lookOf(skin: Skin, seen: Seen): Full {
  const { box, addresses } = seen;
  if (addresses.some((address) => skin.boxes?.[address])) {
    return newLook(skin, seen);
  }
  const kinds = known.get(skin) ?? new Map<Kind | undefined, Full[]>();
  known.set(skin, kinds);
  const looks = kinds.get(box.kind) ?? [];
  kinds.set(box.kind, looks);
  return (looks[sortOf(skin, seen)] ??= newLook(skin, seen));
}
/** Everything that a look depends on beside the kind, as one number. */
function sortOf({ paper }: Skin, { box, holds, isBare, depth, isInLow, isInOver }: Seen): number {
  const marks =
    bit(holds, 1) +
    bit(box.row, 2) +
    bit(box.many, 4) +
    bit(box.over !== undefined, 8) +
    bit(isInLow, 16) +
    bit(isInOver, 32) +
    bit(isBare, 64);
  return marks + 128 * Math.min(depth, paper.depths.length);
}
const bit = (is: boolean | undefined, value: number): number => (is ? value : 0);
function newLook(skin: Skin, seen: Seen): Full {
  const { box, holds, depth } = seen;
  const { ink, depths } = skin.paper;
  const looks = looksOf(skin, seen);
  const start = { ...PLAIN, ink, fill: depths[Math.min(depth, depths.length - 1)] ?? 0 };
  const { pad, ...look } = Object.assign(start, ...looks) as Settled;
  const [padY, padX] = typeof pad === "number" ? [pad, pad] : pad;
  return {
    ...look,
    padY,
    padX,
    lead: box.kind === "toggle" && !holds ? SWITCH.wide + SWITCH.gap : 0,
    words: Object.assign({}, skin.words, ...looks.map(({ words }) => words)) as Letters,
    pressed: look.pressed ?? look.fill,
    off: look.off ?? look,
    on: look.on ?? { fill: look.pressed ?? look.fill, edge: look.edge, ink: look.ink },
  };
}

type Named<T> = Readonly<Record<string, T | undefined>>;
/** Each look with these colors. With `isAnew`, whatever they speak about has no other ones. */
function dye(
  looks: Named<Look> = {},
  colors: Named<Colors> = {},
  isAnew = false,
): Readonly<Record<string, Look>> {
  const names = new Set([...Object.keys(looks), ...Object.keys(colors)]);
  return Object.fromEntries(
    [...names].map((name) => {
      const [look = {}, own] = [looks[name], colors[name]];
      return [name, { ...(isAnew && own ? partOf(look, false) : look), ...own }];
    }),
  );
}
/** All colors of a skin, for the day or for the night. */
export type Side = NonNullable<Skin["dark"]>;
/** A skin with these colors. All of its sizes stay, and all colors that these say nothing about. */
export function dyed(skin: Omit<Skin, "paper" | "dark">, side: Side, isAnew = false): Skin {
  const { kinds, boxes, many = {}, low = {}, inOver = {}, over = {}, ...others } = skin;
  const { paper, kinds: ownKinds, boxes: ownBoxes, ...layers } = side;
  return {
    ...others,
    paper,
    ...dye({ many, low, inOver, over }, { ...layers }, isAnew),
    kinds: dye(kinds, ownKinds, isAnew),
    // Whoever lays out a page looks for the addresses of all boxes when there are any of these.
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
