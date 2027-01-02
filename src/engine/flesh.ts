// What a dressed skin brings along: somebody who draws more than flat colors. The engine, the twin and the
// player only know these words. So an app that has nothing but the bones loads nothing of src/flesh.
import type { Part, Spot } from "#engine/given";
import type { Cell, Cells } from "#engine/page";
import type { Places } from "#engine/places";
import type { Program } from "#engine/shader";
import type { Rect, Shapes } from "#engine/shape";
import type { Color, Full, Look, Paper, Skin } from "#skin/skin";

export type { Spot } from "#engine/given";

export interface Flesh {
  /** Fills in what goes beyond flat colors, from all looks that fit a box, the strongest last. */
  readonly settle: (full: Full, looks: readonly Look[], paper: Paper, isRow?: boolean) => Full;
  /** It also draws everything that the bones have. */
  readonly program: Program;
  /** The style sheets, for the page that the browser draws. */
  readonly css: Css;
  readonly newDresser: (paper: Paper) => Dresser;
  /** The way from what one sees to another skin, for all of it at once, or as a wave. */
  readonly newChange: (from: Shot, wave?: Wave) => Change;
}
export interface Css {
  /** What has to be said once, before all rules. */
  readonly before: string;
  /** What the page lies on. */
  readonly behind: (paper: Paper) => string;
  /** A box in each of its states. `me` is what a rule calls it. */
  readonly box: (me: string, cell: Cell) => string;
  /** The same for a switch: its track, its knob and its words. */
  readonly toggle: (me: string, cell: Cell) => string;
  /** The same for a tick, or an option of a choice with a circle or a tick. */
  readonly sign: (me: string, cell: Cell) => string;
  /** The same for a slider: its line, the bar on that, and its knob. */
  readonly slider: (me: string, cell: Cell) => string;
  /**
   * What else belongs to a box while the engine draws the page, and its element only lies there unseen. By `me`, a rule only
   * finds it then.
   */
  readonly side?: (me: string, cell: Cell, skin: Skin) => string;
  /** How a box stands that isn't flat, whoever draws the page. */
  readonly turned?: (me: string, cell: Cell) => string;
}

/** Where the two things are that one sees of a switch. */
export interface Switch {
  readonly track: Rect;
  readonly knob: Rect;
}
/** And of a slider: its line, and a bar on that up to the knob. As long as it has no number, there's only the line. */
export interface Slide {
  readonly line: Rect;
  readonly bar?: Rect;
  readonly knob?: Rect;
}
/** Draws the boxes of a page. Some of them can be on their way from one state to another. */
export interface Dresser {
  /**
   * Puts a box on the list as it looks right now, and says in which color its words are. With `isCovered`, that's only
   * its shadow and its light, because a picture lies on it.
   */
  readonly box: (part: Part, cell: Cell, rect: Rect, shapes: Shapes, isCovered?: boolean) => Color;
  /** The same for a switch, which has no box around it. */
  readonly toggle: (part: Part, cell: Cell, rects: Switch, shapes: Shapes) => Color;
  /** The same for a tick, or an option of a choice with a circle or a tick. */
  readonly sign: (part: Part, cell: Cell, outer: Rect, shapes: Shapes) => Color;
  /** And for a slider. No words lie on that. */
  readonly slider: (part: Part, cell: Cell, slide: Slide, shapes: Shapes) => void;
  /** Only its edge. That of what scrolls lies over its rows, and that of a picture over the picture. */
  readonly edge: (part: Part, cell: Cell, rect: Rect, shapes: Shapes) => void;
  /**
   * The mouse is on these boxes now, and somebody holds one down. Gives back the parts that look different after that.
   */
  readonly touch: (hovered: readonly Spot[], held: Spot | undefined) => readonly Part[];
  /**
   * Another picture begins. `isWhole` asks for every box, also for those that show nothing. With `isCalm`, somebody wants
   * less motion.
   */
  readonly begin: (time: number, isWhole: boolean, isCalm?: boolean) => void;
  /** All boxes of this part come now. */
  readonly open: (part: Part) => void;
  /** Whether something in this part is still on its way. */
  readonly isMoving: (part: Part) => boolean;

  // Only where things have a thickness, and come toward the hand:

  /** The rows of a list as they lie over each other. */
  readonly inOrder?: (rows: readonly Part[]) => readonly Part[];
  /** Whether anything leans toward the mouse, or is about to. Then each of its moves is another picture. */
  readonly isLeaning?: () => boolean;
  /**
   * All of a picture is on the list. Whatever has come toward the hand gets places of its own in it, with everything that is
   * on it, and leans toward the mouse. Gives back what has come.
   */
  readonly raise?: (shot: Shot, hand: Hand) => readonly Raised[];
}
/** Where the mouse is, in pixels of the screen, from the corner of the page. */
export type Mouse = readonly [x: number, y: number];
/** What a hand does in a picture, for all that can come toward it. */
export interface Hand {
  /** When it's gone, a thing goes back from where it leans. */
  readonly mouse: Mouse | undefined;
  /** How much of all that there is, from 0 to 1. On the way to a look in which nothing stands out, that's nothing. */
  readonly much: number;
  /** Another picture comes after this one by itself. */
  readonly isMoving: boolean;
  /** Nothing stands turned: on a phone, for whoever wants less motion, or because code says so. */
  readonly isFlat?: boolean;
  /**
   * On the way from another look: how far that is, from 0 to 1, whether it's a wave, what the boxes of a part were in it, and how
   * far each of them had come in the last picture of it. From there they go on.
   */
  readonly way?:
    | {
        readonly part: number;
        readonly wave?: Wave | undefined;
        readonly listOf: (part: Part) => Cells | undefined;
        readonly cameOf?: (part: Part) => ReadonlyMap<number, Come> | undefined;
      }
    | undefined;
}
/**
 * Three rows of three numbers. They say where a point of a box is now: how far across, how far down, and what both are divided
 * by, because whatever is nearer looks larger. All of it counts from the middle of the box, in pixels of the page.
 */
export type Pose = readonly number[];
/** Where one sees such a box, and the way back from there to where it is at rest. */
export interface Stance {
  readonly there: Pose;
  readonly back: Pose;
}
/** How far a box has come, in pixels of the page, and by how many degrees it leans at most. */
export type Come = readonly [rises: number, leans: number];
/** A box that has come toward the hand. */
export interface Raised extends Spot {
  readonly come: Come;
  readonly now: Stance;
  /**
   * The same for its element, while nobody sees that. For a browser, each step of an element is more work than all of the
   * picture. So this one stays the same until that is too far away. Without it, the element is still at rest.
   */
  readonly step: Stance | undefined;
}

/** All shapes of a picture, and which part of the page each of them belongs to. */
export interface Shot {
  readonly shapes: Shapes;
  readonly places: Places;
  /** Each part in it, with the first of its places. A row also says in which list it stands. */
  readonly parts: readonly {
    readonly part: Part;
    readonly first: number;
    readonly home?: Spot | undefined;
  }[];
}
/**
 * Where somebody has asked for another look, and how far the last corner of the window is from there. Both count in pixels of the
 * screen, from the corner of the page.
 */
export type Wave = readonly [x: number, y: number, far: number];
export interface Change {
  /** How far it is, from 0 to 1. */
  readonly part: number;
  readonly wave: Wave | undefined;
  /** The shapes of what one saw, and where in there each line of words says which piece of the store it is. */
  readonly letters: readonly [list: Uint32Array, all: readonly number[]];
  /** What one sees at this time on the way to that picture. Nothing, once it's there. */
  readonly on: (to: Shot, time: number) => Shot | undefined;
}
