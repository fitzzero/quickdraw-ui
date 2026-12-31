// How things look. A skin is plain data, one typed object for a whole app. It never says what is
// there, so a page in another skin is the same page. The twin's CSS and the engine's own layout
// both read it, so no distance is written down twice.
import { type Box, isOpenChoice, type Kind, type Picks } from "#bones/tree";
import type { Flesh } from "#engine/flesh";
import { lightOf } from "#skin/lab";

/** 0xRRGGBBAA */
export type Color = number;

/** Type without its color. All sizes in a skin are pixels. */
export interface Letters {
  readonly font: string;
  readonly size: number;
  readonly weight: number;
  /** How high a line is. */
  readonly line: number;
  /** So much more room between two letters, or less with a number below 0. */
  readonly track?: number;
  /** All of them are capitals. */
  readonly caps?: boolean;
}

/** How words look that stand out in a text. What a look doesn't say about them is as in the text around them. */
export interface Mark {
  readonly font?: string;
  /** As large as beside the words of the page. In a larger title, they are as much larger. */
  readonly size?: number;
  readonly weight?: number;
  readonly ink?: Color;
  /** What they lie on, how round its corners are, and so many pixels it has more than the words on both sides. */
  readonly fill?: Color;
  readonly round?: number;
  readonly pad?: number;
}
/** What a link in a text looks like. Without a word about it, it has the color of the words around it. */
export interface LinkMark extends Mark {
  /** Whether there is a line below its words. It's there unless a look says `false`, because not everybody can tell two colors apart. */
  readonly under?: boolean;
  /** While the mouse is on it, or a finger. */
  readonly hover?: Pick<Mark, "ink" | "fill"> & Pick<LinkMark, "under">;
}
/** The words of a text that code lets stand out. Without a word about them, bold ones are bold, and code lies on a quiet ground. */
export interface Marks {
  readonly bold?: Mark;
  readonly code?: Mark;
  readonly link?: LinkMark;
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
  /** Its fill while somebody holds it down. For a toggle, the fill of its switch while it's on, and for a slider, that of its line. */
  readonly pressed?: Color;
  /** Nobody can use it right now. */
  readonly off?: Off;
  /**
   * It's the button or the link that somebody has chosen, such as the tab one is on. For a slider, the edge is the color of its knob, and
   * the fill that of the line up to there.
   */
  readonly on?: Off;
  /**
   * Something is wrong with what somebody has typed there. Its edge is always thicker then, so nobody has to tell colors apart for
   * that. Without a word about it, that edge has the color of an alarm, or of the words. A switch only takes the edge of this.
   */
  readonly wrong?: Off;
}
/** How one kind of box looks. */
export interface Look extends Colors {
  /** Room inside: the same on all sides, or one number for above and below and one for the sides. */
  readonly pad?: number | readonly [updown: number, sides: number];
  /** Room between the boxes in it. */
  readonly gap?: number;
  /** Room between it and the box that it stands at, such as a menu and its button. */
  readonly apart?: number;
  /** How thick its edge is. It's drawn inside of the box and takes no room. */
  readonly line?: number;
  /** How round its corners are. */
  readonly round?: number;
  /** The least it gets when the drawing gives it no size. */
  readonly wide?: number;
  readonly high?: number;
  /**
   * For one of many: in so many milliseconds it gets to its new place when its list changes, and comes or goes. With 0,
   * all of that is at once.
   */
  readonly moves?: number;
  readonly words?: Partial<Letters>;
  /** Those of its words that stand out, where they look otherwise than on the rest of the page. */
  readonly marks?: Marks;
  /** Its words stand in the middle and not at the left. */
  readonly middle?: boolean;
  /** A cross from corner to corner: a picture goes here. */
  readonly crossed?: boolean;
  /** What a dressed skin says beyond that. Only `dress` writes it. */
  readonly more?: More;
}

/** What a box is for a skin. A kind that isn't in there looks like a plain box, or like what it holds. */
type Sort = Kind | "box" | "row" | "column";
/** What a skin says about boxes. Where two of these fit a box, the one further down counts. */
export interface Looks<L> {
  readonly kinds: Partial<Readonly<Record<Sort, L>>>;
  /** One of many. */
  readonly many?: L;
  /** A word that code gives a place, such as the name of a line in a chart. */
  readonly placed?: L;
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
  /**
   * For whatever code draws: which color each kind of things has, by the name that an app gives it. `rest` is for all others.
   * A test holds the looks in `garden/` against what everybody can tell apart (`src/skin/apart.ts`).
   */
  readonly things?: Readonly<Record<string, Color>>;
  /** For what has an order, such as days: the first color, the last one, and any number between them. */
  readonly order?: readonly Color[];
  /** All of it together. Without it, that's the color of the words. */
  readonly sum?: Color;
  /** Somebody should look at this. Nothing else has this color. */
  readonly alarm?: Color;
  /** The same as `ground`, and the color of all shadows, for a skin that is dressed. */
  readonly behind?: Behind;
  readonly shadow?: Color;
}
export interface Skin extends Looks<Look> {
  readonly name: string;
  readonly paper: Paper;
  readonly words: Letters;
  /** Where a browser finds the letters that it doesn't have itself, each by its family. */
  readonly fonts?: Readonly<Record<string, string>>;
  /** Every box shows its name, in these letters. Without them, none does. */
  readonly names?: Partial<Letters>;
  /** Words that stand out in a text. */
  readonly marks?: Marks;
  /**
   * The same skin in the dark. It holds only colors, so nothing moves when the light changes. But `marks` are whole there: their colors
   * stand beside their sizes, and those have to be the same.
   */
  readonly dark?: Looks<Colors & Pick<Look, "more" | "marks">> & {
    readonly paper: Paper;
    readonly marks?: Marks;
  };
  /** How much larger its words are than it says itself. */
  readonly larger?: number;
  /** Who draws what goes beyond flat colors. The bones need nobody for that. */
  readonly flesh?: Flesh;
}

// --- what a look can say on top of that. `dress` in src/flesh takes it, and holds it against the drawing.

/** Two or three colors that run into each other. */
export interface Run {
  readonly from: Color;
  /** The one in the middle. */
  readonly via?: Color;
  readonly to: Color;
  /** Which way it goes. Without it, that's down. */
  readonly goes?: "down" | "right" | "down right" | "up right";
}
/** A shadow, or light around something. */
export interface Halo {
  /** A shadow falls so far down. Light reaches so far on all sides before it gets weaker. */
  readonly far?: number;
  /** Over so many pixels, nothing is left of it. */
  readonly soft: number;
  /** From 0 to 1. */
  readonly strong: number;
}
/** What a box can change while it stays in its place. */
export interface StateLook {
  readonly fill?: Color | Run;
  readonly edge?: Color | Run;
  /** Its words. */
  readonly ink?: Color;
  readonly shadow?: Halo | "none";
  /** Light that it gives to what is around it. */
  readonly glow?: Halo | "none";
  /** The color of that light. Without it, the light has the color of the edge, or else of the fill. */
  readonly light?: Color;
}
/** What is different for a while. */
export interface TouchLook extends StateLook {
  /** In so many milliseconds it gets there. */
  readonly ms?: number;
  /** So far it comes toward the hand, in pixels. Below zero, it goes into the page. */
  readonly rises?: number;
  /** By so many degrees at most, it leans toward the mouse. */
  readonly leans?: number;
}
/** What is different while nobody can use it. It never leans, because no hand can press it. */
export interface OffLook extends StateLook {
  /** So far it lies lower than at rest: in pixels, and below zero. As soon as one can use it, it comes up by itself. */
  readonly rises?: number;
}
/** What `dress` keeps for whoever draws more than flat colors. */
export interface More extends StateLook {
  /** While the mouse is on it. */
  readonly hover?: TouchLook;
  /** While somebody holds it down. */
  readonly press?: TouchLook;
  /** While nobody can use it. */
  readonly off?: OffLook;
  /** It's the button or the link that somebody has chosen, such as the place one is at. */
  readonly on?: StateLook;
  /** Something is wrong with what somebody has typed there. Its edge is always thicker then. */
  readonly wrong?: StateLook;
}
/** How one kind of box looks, with everything that a look can say. */
export interface BoxLook extends Omit<Look, keyof Colors | "more">, More {
  /** So many pixels one sees of its side, below its lower edge. */
  readonly thick?: number;
}
/** By so many degrees something can stand turned. With more, nobody reads what is on it. */
export type Degrees =
  | (1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10)
  | (11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20);
/** A box that stands at an angle: its front looks so many degrees to your left or right, and up or down. */
export type Turned = Readonly<Partial<Record<"left" | "right" | "up" | "down", Degrees>>>;
/** On a page that is narrower than this, everything lies flat. That's a phone. */
export const NARROW = 600;
/** From so many degrees on, the words on something have to lie on it. Below that, they stay as sharp as at rest. */
export const STEEP = 4;
export const isSteep = ({ turned = {} }: { readonly turned?: Turned | undefined }): boolean =>
  Object.values(turned).some((degrees) => degrees >= STEEP);
/** What a look can only say about a single box, by its address. */
export interface OwnLook extends BoxLook {
  /** Everything on it goes along. On a phone, on paper, and for whoever wants less motion, it lies flat. */
  readonly turned?: Turned;
}
type DarkMark = Pick<Mark, "ink" | "fill">;
/** Words that stand out, in the dark. */
export interface DarkMarks {
  readonly bold?: DarkMark;
  readonly code?: DarkMark;
  readonly link?: DarkMark & { readonly hover?: DarkMark };
}
/** The same in the dark, where nothing but colors is another one. */
export interface DarkLook extends DarkState {
  readonly marks?: DarkMarks;
  readonly hover?: DarkState;
  readonly press?: DarkState;
  readonly off?: DarkState;
  readonly on?: DarkState;
  readonly wrong?: DarkState;
}
type DarkState = Pick<StateLook, "fill" | "edge" | "ink" | "light">;

/** What the page lies on. */
export interface Behind {
  readonly fill: Color | Run;
  /** One every so many pixels, and so large from its middle to its edge. */
  readonly dots?: { readonly every: number; readonly size: number; readonly ink: Color };
  readonly far?: Far;
}
/**
 * Two soft lights far behind the page, as of a city at night: one a bit to the left of its middle, and one a bit to the right.
 * How much one sees of a color says how strong its light is.
 */
export interface Far {
  readonly from: Color;
  readonly to: Color;
}
/** The colors of a page that belong to no box. `behind` is the ground, and all shadows have one color. */
export type LookPaper = Omit<Paper, "ground" | "board" | "behind" | "shadow"> & {
  readonly shadow: Color;
};
/** A whole look: one file, and nothing in it says what is there. */
export interface WholeLook extends Looks<BoxLook> {
  /** A single box, by its address. */
  readonly boxes?: Readonly<Record<string, OwnLook>>;
  readonly name: string;
  readonly paper: LookPaper;
  readonly behind: Behind;
  readonly words: Letters;
  /** Where a browser finds the letters that it doesn't have itself, each by its family. */
  readonly fonts?: Readonly<Record<string, string>>;
  /** With it, every box shows its name, in these letters. */
  readonly names?: Partial<Letters>;
  /** Words that stand out in a text. */
  readonly marks?: Marks;
  readonly dark?: Partial<Looks<DarkLook>> & {
    readonly marks?: DarkMarks;
    readonly paper: LookPaper;
    readonly behind: { readonly fill: Color | Run; readonly dots?: Color; readonly far?: Far };
  };
}

/** Everything a skin says about one box, with nothing left open. */
export interface Full {
  readonly padY: number;
  readonly padX: number;
  /** Room before its words: a toggle draws its switch there. */
  readonly lead: number;
  /** And behind them: there, a choice or a day has the sign by which one sees that it opens something, and a color shows itself. */
  readonly tail: number;
  readonly gap: number;
  readonly apart: number;
  readonly line: number;
  readonly round: number;
  readonly wide: number;
  readonly high: number;
  readonly moves: number;
  readonly words: Letters;
  /** All that is said about words that stand out in it, the strongest last. Their sizes are meant beside letters of this size. */
  readonly marks?: { readonly all: readonly Marks[]; readonly beside: number };
  readonly middle: boolean;
  readonly crossed: boolean;
  readonly fill: Color;
  readonly edge: Color;
  readonly ink: Color;
  readonly pressed: Color;
  readonly off: Off;
  readonly on: Off;
  /** With an edge that is so much thicker. */
  readonly wrong: Off & { readonly line: number };
  /** Everything beyond flat colors, for each state that the box can be in. */
  readonly states?: States | undefined;
  /** So far its shadow or its light goes beyond it. */
  readonly reach?: number;
  /** So much one sees of its side. */
  readonly thick?: number;
  /** By so many degrees it stands turned. */
  readonly turned?: Turned | undefined;
}
/** A halo with its color. How much of that one sees says how strong it is. */
export interface Shine {
  readonly far: number;
  readonly soft: number;
  readonly ink: Color;
}
/** What a box looks like in one state, with nothing left open. */
export interface Settled {
  readonly fill: Color | Run;
  readonly edge: Color | Run;
  readonly ink: Color;
  readonly shadow: Shine;
  readonly glow: Shine;
  readonly rises?: number;
  readonly leans?: number;
  /** How thick its edge is then, where that's another than at rest. */
  readonly line?: number;
}
export interface States {
  readonly rest: Settled;
  readonly off: Settled;
  readonly on: Settled;
  readonly wrong: Settled;
  /** Only a switch can be on, and wrong all the same. */
  readonly wrongOn: Settled;
  /** Without them, it looks the same under the mouse or held down. */
  readonly hover?: Settled | undefined;
  readonly press?: Settled | undefined;
  /** The mouse is on it, and holds it down. */
  readonly both?: Settled | undefined;
  /** How long it takes to get to `hover` and back, and to `press`. */
  readonly ms: readonly [hover: number, press: number];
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
  /** It's one of the options of a choice that lies open on the page. */
  readonly isOption?: boolean | undefined;
  /** What the device opens for this field. */
  readonly picks?: Picks | undefined;
}

/** The switch of a toggle, and the room between it and the words. */
export const SWITCH = { wide: 36, high: 20, gap: 8 } as const;
/** The circle of one out of a few, and the room between it and the words. */
export const RADIO = { size: 18, dot: 8, gap: 8 } as const;
/** The square of a tick, and the room between it and the words. */
export const TICK = { size: 18, round: 4, gap: 8 } as const;
/** The line of a slider, and the knob on it. Without a word about that in its look, it's so high that a finger can hit it. */
export const SLIDE = { line: 6, knob: 20, wide: 120, high: 44 } as const;
export type Sign = "radio" | "tick";
/** The sign at the end of a choice, a day or a time, in the same letters, and the room between its words and that. */
export const SIGN = { says: "▾", wide: 12, gap: 6 } as const;
/** What stands there. A field for files never shows what somebody has chosen, as a list would. So it says that one more can come. */
export const signFor = (picks: Picks | undefined): string => (picks === "file" ? "+" : SIGN.says);
/** The round at the end of a color, and the room between its words and that. So much one sees of the ink of the words in its edge. */
export const SWATCH = { size: 18, gap: 8, edge: 0.4 } as const;

const BAR_KEYS = ["pad", "round", "fill", "line", "middle", "on"] as const;
const BAR_OPTION: Look = { pad: [6, 12], high: 36, round: 7, fill: 0 };
/** Whether a look dresses the options of an open choice as boxes, such as the pieces of one bar. */
function isBarOption({ boxes }: Skin, { box, addresses, isOption }: Seen): boolean {
  if (!isOption || !boxes) {
    return false;
  }
  const own = addresses.map((address) => boxes[address]).filter((one) => one !== undefined);
  return box.kind === "tick"
    ? own.some((look) => look.middle === true)
    : own.some((look) =>
        BAR_KEYS.some((key) => key in look || (look.more !== undefined && key in look.more)),
      );
}
/** Which sign stands before the words of a box, when it isn't a toggle switch or a dressed bar option. */
export function signOf(skin: Skin, seen: Seen): Sign | undefined {
  const { box, holds, isOption } = seen;
  if (holds) {
    return undefined;
  }
  if (isOption) {
    return isBarOption(skin, seen) ? undefined : box.kind === "tick" ? "tick" : "radio";
  }
  return box.kind === "tick" ? "tick" : undefined;
}

const fallbackOf = (kinds: Skin["kinds"], kind: Kind | undefined): Look | undefined =>
  kind === "choice" ? kinds.field : kind === "tick" ? kinds.toggle : undefined;
const optionLook = (skin: Skin, seen: Seen): Look | undefined =>
  isBarOption(skin, seen)
    ? BAR_OPTION
    : seen.box.kind === "tick"
      ? (skin.kinds.tick ?? skin.kinds.toggle)
      : skin.kinds.toggle;
/** What a kind says. A button that holds others has the room of a row or a column, and its own colors. */
function looksOfKind(skin: Skin, seen: Seen): readonly (Look | undefined)[] {
  const { kinds } = skin;
  const { box, holds, isOption } = seen;
  if (isOption) {
    return [optionLook(skin, seen)];
  }
  if (isOpenChoice(box) && !holds) {
    return [{ fill: 0, gap: box.row ? 10 : 4 }];
  }
  if (box.kind === "slider" && !holds) {
    // What a skin doesn't say about it is as with its switches. But how wide those are says nothing about a slider.
    return [{ high: SLIDE.high }, kinds.toggle, { wide: SLIDE.wide }, kinds.slider];
  }
  // As long as a skin says nothing about a choice, that looks like its fields. And a tick looks like a switch.
  const own = box.kind && (kinds[box.kind] ?? fallbackOf(kinds, box.kind));
  if (own && (!holds || box.kind === "screen")) {
    return [own];
  }
  const plain = kinds[holds ? (box.row ? "row" : "column") : "box"];
  return [plain, own && partOf(own, true)];
}
const COLORS: Record<keyof Colors | "more", 1> = {
  ...{ fill: 1, edge: 1, ink: 1, pressed: 1, off: 1, on: 1, wrong: 1 },
  more: 1,
};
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
    !seen.isOption && box.many && skin.many,
    box.placed && !holds && skin.placed,
    isInLow && holds && skin.low,
    isBare && { pad: 0, line: 0, fill: 0 },
    isInOver && !isPressed && skin.inOver,
    box.over !== undefined && !isPressed && skin.over,
    ...addresses.map((address) => skin.boxes?.[address]),
  ].filter((look): look is Look => typeof look === "object");
}

/** Only these can stay open. They follow from the others, or nobody asks for them. */
type Open = "pressed" | "off" | "on" | "wrong" | "more" | "marks";
type Said = Required<Omit<Look, Open>> & Pick<Look, Open>;
const PLAIN = {
  ...{ pad: 0, gap: 0, apart: 6, line: 0, round: 0, wide: 0, high: 0 },
  ...{ moves: 240, middle: false, crossed: false, edge: 0 },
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
function sortOf(
  { paper }: Skin,
  { box, holds, isBare, depth, isInLow, isInOver, isOption, picks }: Seen,
): number {
  const marks =
    bit(holds, 1) +
    bit(box.row, 2) +
    bit(box.many, 4) +
    bit(box.over !== undefined, 8) +
    bit(isInLow, 16) +
    bit(isInOver, 32) +
    bit(isBare, 64) +
    bit(box.placed, 128) +
    bit(isOpenChoice(box), 256) +
    bit(isOption, 512) +
    bit(picks !== undefined, 1024) +
    bit(picks === "color", 2048);
  return marks + 4096 * Math.min(depth, paper.depths.length);
}
const bit = (is: boolean | undefined, value: number): number => (is ? value : 0);
/** So thick the edge of a field is at least while something is wrong, and always thicker than at rest. */
const WRONG = 2;
const wrongOf = (
  { fill, ink, line, wrong }: Omit<Said, "pad">,
  { alarm = ink }: Paper,
): Full["wrong"] => ({
  ...(wrong ?? { fill, edge: alarm, ink }),
  line: Math.max(WRONG, line + 1),
});
/** The room that it takes to draw something beside the words of a box. */
function besideWords(skin: Skin, seen: Seen): Pick<Full, "lead" | "tail"> {
  const { box, holds, isOption } = seen;
  const sign = signOf(skin, seen);
  return {
    lead:
      sign === "radio"
        ? RADIO.size + RADIO.gap
        : sign === "tick"
          ? TICK.size + TICK.gap
          : box.kind === "toggle" && !holds && !isOption
            ? SWITCH.wide + SWITCH.gap
            : 0,
    tail: tailOf(seen),
  };
}
function tailOf({ box, holds, picks }: Seen): number {
  if (picks === "color") {
    return SWATCH.size + SWATCH.gap;
  }
  const isClosed = box.kind === "choice" && !isOpenChoice(box) && !holds;
  return picks || isClosed ? SIGN.wide + SIGN.gap : 0;
}
function newLook(skin: Skin, seen: Seen): Full {
  const { box, depth } = seen;
  const { ink, depths, mark } = skin.paper;
  // Somebody can choose one of these, and one has to see that. When a skin says nothing about it, it has the color of marked words.
  const isRow = (box.many === true && box.kind === undefined) || isBarOption(skin, seen);
  const looks = looksOf(skin, seen);
  const start = { ...PLAIN, ink, fill: depths[Math.min(depth, depths.length - 1)] ?? 0 };
  const { pad, more: _more, marks: _marks, ...look } = Object.assign(start, ...looks) as Said;
  const [padY, padX] = typeof pad === "number" ? [pad, pad] : pad;
  const marks = [skin, ...looks].flatMap((one) => one.marks ?? []);
  const full = {
    ...look,
    padY,
    padX,
    ...besideWords(skin, seen),
    words: Object.assign({}, skin.words, ...looks.map(({ words }) => words)) as Letters,
    // With larger letters, theirs are as much larger, so nobody has to touch what a look says about them.
    ...(marks.length > 0 && {
      marks: { all: marks, beside: skin.words.size / (skin.larger ?? 1) },
    }),
    pressed: look.pressed ?? look.fill,
    off: look.off ?? look,
    on: look.on ?? {
      fill: look.pressed ?? (isRow ? mark : look.fill),
      ...{ edge: look.edge, ink: look.ink },
    },
    wrong: wrongOf(look, skin.paper),
  };
  const made = skin.flesh?.settle(full, looks, skin.paper, isRow) ?? full;
  const { on, more } = skin.kinds.slider ?? {};
  const behind = start.fill % 256 > 0 ? start.fill : skin.paper.ground;
  return box.kind === "slider" && !(on ?? more?.on) ? asSlider(made, behind) : made;
}
/**
 * A slider in the colors of a switch that is on. The knob of that can be as light as the page, because it lies on something dark there. But
 * that of a slider lies on a thin line. So the knob and the bar up to it both have the color of what that one lies on. Only where one could
 * hardly see it, they have the other one.
 */
function asSlider(full: Full, behind: Color): Full {
  const { fill, on, states } = full;
  const strong = on.fill % 256 > 0 && standsOut(on.fill, behind) ? on.fill : on.edge;
  const own = { fill: strong, edge: strong };
  return {
    ...full,
    on: { ...on, ...own },
    // In flat colors, a switch calls what it looks like while it's on that. Nobody holds it down then.
    ...(states ? { states: { ...states, on: { ...states.on, ...own } } } : { pressed: fill }),
  };
}
/** Whether everybody can see something without words on that color. The numbers are those of WCAG. */
function standsOut(one: Color, behind: Color): boolean {
  const [a, b] = [one, behind].map((color) => {
    const [red, green, blue] = lightOf(color);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
  }) as [number, number];
  return Math.max(a, b) >= Math.min(a, b) * 3;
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
  const {
    kinds,
    boxes,
    many = {},
    placed = {},
    low = {},
    inOver = {},
    over = {},
    ...others
  } = skin;
  const { paper, marks, kinds: ownKinds, boxes: ownBoxes, ...layers } = side;
  return {
    ...others,
    ...(marks && { marks }),
    paper,
    ...dye({ many, placed, low, inOver, over }, { ...layers }, isAnew),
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
  const { words, names, kinds, boxes, ...others } = skin;
  const { many = {}, placed = {}, low = {}, inOver = {}, over = {} } = others;
  return {
    ...{ ...skin, words: grow(words), larger: (skin.larger ?? 1) * by },
    ...(names && { names: grow({ ...words, ...names }) }),
    ...{ kinds: all(kinds), boxes: all(boxes), ...all({ many, placed, low, inOver, over }) },
  };
}
