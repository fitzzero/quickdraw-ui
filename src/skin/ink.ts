// An ink draws everything: the lines, the words, and what one's own hand does. It's a few numbers for the day and as
// many for the night, and no skin of its own, because `inked` gives them to the bones. So a color never says what a
// box is. What somebody can press has a bright edge, and on a board, a color means that it's somebody.
import { bare } from "#skin/bare";
import {
  type Color,
  type Colors,
  dyed,
  type Ground,
  type Off,
  type Paper,
  type Side,
  type Skin,
} from "#skin/skin";

export interface Ink {
  /** By this name, an app can keep which one somebody has chosen. */
  readonly name: string;
  readonly day: Shades;
  readonly night: Shades;
}
/** An ink by day, or at night. */
export interface Shades {
  /** What is around the pages of a board, and one's own hand there. */
  readonly board: Ground;
  /** A page, and the boxes that lie one, two and three deep in it. */
  readonly depths: Paper["depths"];
  /** What lies between a dialog and the page below it. */
  readonly shade: Color;
  /** The lines of a drawing, and the names of its boxes. */
  readonly line: Color;
  readonly names: Color;
  readonly ink: Color;
  /** What somebody can press. Its edge is all that says so. */
  readonly press: Required<Omit<Colors, "off" | "on" | "wrong">>;
  /** The tab that one is on. */
  readonly on: Omit<Off, "edge">;
  /** What nobody can use right now. */
  readonly off: Off;
  /** What lies on top of something. */
  readonly top: Omit<Off, "ink">;
  /** Where this ink goes a way of its own. What it says about a kind is all that counts for that one. */
  readonly own?: Partial<Omit<Side, "paper">> & { readonly paper?: Partial<Paper> };
}

const NONE: Color = 0;
/** The same color, but one sees only a quarter of it. */
const pale = (color: Color): Color => ((color & 0xffffff00) | 0x40) >>> 0;

/** What these numbers say about each kind of box. */
function sideOf({ own = {}, ...shades }: Shades): Side {
  const { board, depths, shade, line, names, ink, press, on, off, top } = shades;
  const { hand } = board;
  const ground = depths[0] ?? board.fill;
  const drawn = { edge: line };
  const isOn = { ...on, edge: on.fill };
  /** Somebody fills it, or turns it. So it's as empty as the page. */
  const open = { fill: ground, edge: press.edge, off };
  /** There's no color for what is wrong. So its thicker edge is as strong as the words. */
  const wrong = { fill: ground, edge: ink, ink };
  const kinds = {
    ...{ row: drawn, column: drawn, box: drawn, picture: drawn, model: drawn },
    ...{ service: drawn, database: drawn, files: drawn, queue: drawn, job: drawn, external: drawn },
    button: { ...press, off, on: isOn },
    link: { fill: NONE, edge: press.edge, ink: press.ink, off: { ...off, fill: NONE }, on: isOn },
    field: { ...open, wrong },
    toggle: { ...open, pressed: press.pressed },
    tick: { ...open, pressed: press.pressed },
    // Its knob, and the line up to that, are as strong as the edge of what one can press.
    slider: { ...open, wrong, on: { fill: press.edge, edge: press.edge, ink } },
  };
  const paper = { ground, board, shade, ink, hint: names, ring: hand, mark: pale(hand) };
  return {
    paper: { ...paper, names, depths, ...own.paper },
    kinds: { ...kinds, ...own.kinds },
    many: { pressed: press.pressed, ...own.many },
    placed: { fill: NONE, ...own.placed },
    inOver: { ...drawn, ...own.inOver },
    over: top,
  };
}
/** The bones in this ink, or another skin. All sizes stay, and whatever a skin says about single boxes and about words that stand out. */
export const inked = (ink: Ink, skin: typeof bare & Pick<Skin, "dark"> = bare): Skin => {
  const { boxes, marks } = skin.dark ?? {};
  return {
    ...dyed(skin, sideOf(ink.day), true),
    dark: { ...sideOf(ink.night), ...(boxes && { boxes }), ...(marks && { marks }) },
  };
};

/** Off-black on off-white, and off-white on off-black. */
export const bone: Ink = {
  name: "bone",
  day: {
    board: { fill: 0xebe8e1ff, dots: 0xcfcbc1ff, shadow: 0x2a271f14, hand: 0x17181bff },
    depths: [0xfcfbf8ff, 0xf6f4efff, 0xefece5ff, 0xf6f4efff],
    shade: 0x1b1b1b30,
    line: 0xc6c2b8ff,
    names: 0x6a675fff,
    ink: 0x17181bff,
    press: { fill: 0xffffffff, edge: 0x3a3a3cff, ink: 0x17181bff, pressed: 0xc4c0b5ff },
    on: { fill: 0x17181bff, ink: 0xfcfbf8ff },
    off: { fill: NONE, edge: 0xd9d5cbff, ink: 0x94918aff },
    top: { fill: 0xffffffff, edge: 0x77746cff },
  },
  night: {
    board: { fill: 0x0a0b0dff, dots: 0x2a2c32ff, shadow: 0x00000080, hand: 0xeceae3ff },
    depths: [0x121316ff, 0x17181cff, 0x1c1e23ff, 0x17181cff],
    shade: 0x00000090,
    line: 0x3b3e46ff,
    names: 0x898d97ff,
    ink: 0xeceae3ff,
    press: { fill: 0x24262cff, edge: 0xa9a8a2ff, ink: 0xf7f5eeff, pressed: 0x4e515aff },
    on: { fill: 0xeceae3ff, ink: 0x121316ff },
    off: { fill: NONE, edge: 0x2c2e35ff, ink: 0x6f727bff },
    top: { fill: 0x202228ff, edge: 0x8d9099ff },
  },
};
