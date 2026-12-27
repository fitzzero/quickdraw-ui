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
  readonly press: Required<Omit<Colors, "off" | "on">>;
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
  const kinds = {
    ...{ row: drawn, column: drawn, box: drawn, picture: drawn, model: drawn },
    ...{ service: drawn, database: drawn, files: drawn, queue: drawn, job: drawn, external: drawn },
    button: { ...press, off, on: isOn },
    link: { fill: NONE, edge: press.edge, ink: press.ink, off: { ...off, fill: NONE }, on: isOn },
    field: open,
    toggle: { ...open, pressed: press.pressed },
  };
  const paper = { ground, board, shade, ink, hint: names, ring: hand, mark: pale(hand) };
  return {
    paper: { ...paper, names, depths, ...own.paper },
    kinds: { ...kinds, ...own.kinds },
    many: { pressed: press.pressed, ...own.many },
    inOver: { ...drawn, ...own.inOver },
    over: top,
  };
}
/** The bones in this ink, or another skin. All sizes stay, and whatever a skin says about single boxes. */
export const inked = (ink: Ink, skin: typeof bare & Pick<Skin, "dark"> = bare): Skin => {
  const boxes = skin.dark?.boxes;
  return {
    ...dyed(skin, sideOf(ink.day), true),
    dark: { ...sideOf(ink.night), ...(boxes && { boxes }) },
  };
};

// --- the inks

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
const GRAY = {
  day: { fill: 0xf4f5f9ff, edge: 0xb4bccfff, ink: 0x6d768fff },
  night: { fill: 0x201d2bff, edge: 0x5a5273ff, ink: 0x9389adff },
};
/** As all drawings looked at first: violet can be pressed, yellow lies on top, and nobody can use what is gray. */
const violet: Ink = {
  name: "violet",
  day: {
    board: {
      fill: 0xe3e7f1ff,
      dots: 0xb4bdd3ff,
      shadow: 0x1b244014,
      hand: 0x5b50d6ff,
      arrows: 0x5b50d6ff,
    },
    depths: [0xffffffff, 0xf1f4fbff, 0xe5ebf7ff, 0xffffffff],
    shade: 0x1b244038,
    line: 0x8b9ac0ff,
    names: 0x56638aff,
    ink: 0x1b2440ff,
    press: { fill: 0xeeedfbff, edge: 0x5b50d6ff, ink: 0x3d33b8ff, pressed: 0xd3cff5ff },
    on: { fill: 0x5b50d6ff, ink: 0xffffffff },
    off: GRAY.day,
    top: { fill: 0xfff1cfff, edge: 0xc98a00ff },
    own: {
      paper: { hint: 0x5f6a86ff, mark: 0x5b50d64d },
      kinds: {
        field: { fill: 0xffffffff, edge: 0x8b9ac0ff, off: GRAY.day },
        link: {
          ...{ fill: NONE, ink: 0x3d33b8ff, off: { ...GRAY.day, fill: NONE } },
          on: { fill: 0xd9d5f7ff, edge: 0xd9d5f7ff, ink: 0x2c2495ff },
        },
      },
      many: { pressed: 0xcdd8f0ff },
      inOver: { edge: 0xc98a00ff },
    },
  },
  night: {
    board: {
      fill: 0x0c0b11ff,
      dots: 0x3a3357ff,
      shadow: 0x00000080,
      hand: 0x9b87e6ff,
      arrows: 0x9b87e6ff,
    },
    depths: [0x15141cff, 0x1b1926ff, 0x232031ff, 0x1b1926ff],
    shade: 0x07070b8c,
    line: 0x6d638fff,
    names: 0xa89fc6ff,
    ink: 0xe3def4ff,
    press: { fill: 0x3a3357ff, edge: 0xb7a5f2ff, ink: 0xf1edffff, pressed: 0x57498aff },
    on: { fill: 0xb7a5f2ff, ink: 0x15141cff },
    off: GRAY.night,
    top: { fill: 0x322818ff, edge: 0xe0a83aff },
    own: {
      paper: { hint: 0x9a90b8ff, ring: 0xe4dcffff, mark: 0x9b87e666 },
      kinds: {
        field: { fill: 0x15141cff, edge: 0x8f82bdff, off: GRAY.night },
        link: {
          ...{ fill: NONE, ink: 0xc5b6ffff, off: { ...GRAY.night, fill: NONE } },
          on: { fill: 0x3a3357ff, edge: 0x3a3357ff, ink: 0xf1edffff },
        },
      },
      many: { pressed: 0x3a3357ff },
      inOver: { edge: 0xe0a83aff },
    },
  },
};
const blue: Ink = {
  name: "blue",
  day: {
    board: { fill: 0xe3e9f1ff, dots: 0xbfcddfff, shadow: 0x131d2b14, hand: 0x1c62b6ff },
    depths: [0xf9fbfeff, 0xf0f5fbff, 0xe5edf8ff, 0xf0f5fbff],
    shade: 0x131d2b30,
    line: 0xacbfd9ff,
    names: 0x516580ff,
    ink: 0x131d2bff,
    press: { fill: 0xffffffff, edge: 0x2d6bbbff, ink: 0x184c8dff, pressed: 0xc2dbfeff },
    on: { fill: 0x1c62b6ff, ink: 0xf9fbfeff },
    off: { fill: NONE, edge: 0xcdd6e3ff, ink: 0x8892a1ff },
    top: { fill: 0xffffffff, edge: 0x59769dff },
  },
  night: {
    board: { fill: 0x080b10ff, dots: 0x212d3bff, shadow: 0x00000080, hand: 0x99c8fdff },
    depths: [0x0f1419ff, 0x131920ff, 0x171f27ff, 0x131920ff],
    shade: 0x00000090,
    line: 0x314356ff,
    names: 0x7e93acff,
    ink: 0xe3ecf7ff,
    press: { fill: 0x192b40ff, edge: 0x80b4edff, ink: 0xe3f0ffff, pressed: 0x264568ff },
    on: { fill: 0x99c8fdff, ink: 0x0f1419ff },
    off: { fill: NONE, edge: 0x252f3bff, ink: 0x667484ff },
    top: { fill: 0x1b2532ff, edge: 0x7e9bbdff },
  },
};
const amber: Ink = {
  name: "amber",
  day: {
    board: { fill: 0xeee7dfff, dots: 0xd8c8b7ff, shadow: 0x261a0d14, hand: 0x895603ff },
    depths: [0xfdfbf8ff, 0xf9f3edff, 0xf4ebe0ff, 0xf9f3edff],
    shade: 0x261a0d30,
    line: 0xd0baa1ff,
    names: 0x765e44ff,
    ink: 0x261a0dff,
    press: { fill: 0xffffffff, edge: 0x955e05ff, ink: 0x6c4300ff, pressed: 0xf1d4b2ff },
    on: { fill: 0x895603ff, ink: 0xfdfbf8ff },
    off: { fill: NONE, edge: 0xded3c8ff, ink: 0x9c8f81ff },
    top: { fill: 0xffffffff, edge: 0x8f6d46ff },
  },
  night: {
    board: { fill: 0x0e0a06ff, dots: 0x352a1bff, shadow: 0x00000080, hand: 0xebbb74ff },
    depths: [0x17120cff, 0x1d170fff, 0x241d13ff, 0x1d170fff],
    shade: 0x00000090,
    line: 0x4d3e29ff,
    names: 0xa28e73ff,
    ink: 0xf2eadeff,
    press: { fill: 0x37270eff, edge: 0xd4a764ff, ink: 0xfaecd9ff, pressed: 0x593e11ff },
    on: { fill: 0xebbb74ff, ink: 0x17120cff },
    off: { fill: NONE, edge: 0x362d20ff, ink: 0x7d705fff },
    top: { fill: 0x2c2315ff, edge: 0xae946fff },
  },
};
const green: Ink = {
  name: "green",
  day: {
    board: { fill: 0xe2ebe5ff, dots: 0xbdd2c3ff, shadow: 0x11211714, hand: 0x007745ff },
    depths: [0xf9fcfaff, 0xeff6f1ff, 0xe4f0e8ff, 0xeff6f1ff],
    shade: 0x11211730,
    line: 0xa9c6b3ff,
    names: 0x4c6c57ff,
    ink: 0x112117ff,
    press: { fill: 0xffffffff, edge: 0x03814bff, ink: 0x045d35ff, pressed: 0xbde5caff },
    on: { fill: 0x007745ff, ink: 0xf9fcfaff },
    off: { fill: NONE, edge: 0xcbd9d0ff, ink: 0x86968bff },
    top: { fill: 0xffffffff, edge: 0x518163ff },
  },
  night: {
    board: { fill: 0x070d09ff, dots: 0x1f3126ff, shadow: 0x00000080, hand: 0x87d9aaff },
    depths: [0x0e1511ff, 0x121b15ff, 0x16211aff, 0x121b15ff],
    shade: 0x00000090,
    line: 0x2f4839ff,
    names: 0x7a9a86ff,
    ink: 0xe2efe7ff,
    press: { fill: 0x143121ff, edge: 0x76c397ff, ink: 0xdff5e7ff, pressed: 0x1d4f35ff },
    on: { fill: 0x87d9aaff, ink: 0x0e1511ff },
    off: { fill: NONE, edge: 0x24322aff, ink: 0x64786cff },
    top: { fill: 0x19291fff, edge: 0x79a48aff },
  },
};

const inks = { bone, violet, blue, amber, green };
export type InkName = keyof typeof inks;
/** One of these, by its name. */
export const ink = (name: InkName): Ink => inks[name];
/** All of them, for whoever lets somebody choose one. */
export const INKS: readonly Ink[] = [bone, violet, blue, amber, green];
