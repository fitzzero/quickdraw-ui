// What a dressed skin brings along: somebody who draws more than flat colors. The engine, the twin and the
// player only know these words. So an app that has nothing but the bones loads nothing of src/flesh.
import type { Part } from "#engine/given";
import type { View } from "#engine/frame";
import type { Cell } from "#engine/page";
import type { Places } from "#engine/places";
import type { Program } from "#engine/shader";
import type { Rect, Shapes } from "#engine/shape";
import type { Color, Full, Look, Paper } from "#skin/skin";

export interface Flesh {
  /** Fills in what goes beyond flat colors, from all looks that fit a box, the strongest last. */
  readonly settle: (full: Full, looks: readonly Look[], paper: Paper) => Full;
  /** It also draws everything that the bones have. */
  readonly program: Program;
  /** The style sheets, for the page that the browser draws. */
  readonly css: Css;
  readonly newDresser: (paper: Paper) => Dresser;
  /** The way from what one sees to another skin. */
  readonly newChange: (from: Shot) => Change;
}
export interface Css {
  /** What has to be said once, before all rules. */
  readonly before: string;
  /** What the page lies on. */
  readonly behind: (paper: Paper) => string;
  /** A box in each of its states. `me` is what a rule calls it. */
  readonly box: (me: string, cell: Cell) => string;
}

/** A box, by the part that it's in and its number there. */
export interface Spot {
  readonly part: Part;
  readonly at: number;
}
/** Draws the boxes of a page. Some of them can be on their way from one state to another. */
export interface Dresser {
  /**
   * Puts a box on the list as it looks right now, and says in which color its words are. With `isCovered`, that's only
   * its shadow and its light, because a picture lies on it.
   */
  readonly box: (part: Part, cell: Cell, rect: Rect, shapes: Shapes, isCovered?: boolean) => Color;
  /** The knob of a switch, if it has another look than a flat one. */
  readonly knob?: (part: Part, cell: Cell, rect: Rect, shapes: Shapes) => void;
  /** Only its edge. That of what scrolls lies over its rows, and that of a picture over the picture. */
  readonly edge: (part: Part, cell: Cell, rect: Rect, shapes: Shapes) => void;
  /**
   * The mouse is on these boxes now, and somebody holds one down. Gives back the parts that look different after that.
   */
  readonly touch: (hovered: readonly Spot[], held: Spot | undefined) => readonly Part[];
  /** Another picture begins. `isWhole` asks for every box, also for those that show nothing. */
  readonly begin: (time: number, isWhole: boolean) => void;
  /** All boxes of this part come now. */
  readonly open: (part: Part) => void;
  /** And that was the last one. Whatever stands out of the page gets places of its own. */
  readonly close?: (part: Part, shapes: Shapes) => void;
  /**
   * Adds those places, right behind the others of that part. What comes back says where a list lies, when it's in something
   * that stands out.
   */
  readonly lift?: (
    part: Part,
    views: readonly View[],
    places: Places,
  ) => ((list: Cell) => View | undefined) | undefined;
  /** The mouse is here now, in pixels of the screen, or on nothing. Says whether anything looks otherwise by that. */
  readonly point?: (x: number, y: number) => boolean;
  /** The rows of a list as they lie over each other. */
  readonly inOrder?: (rows: readonly Part[]) => readonly Part[];
  /** Whether something in this part is still on its way. */
  readonly isMoving: (part: Part) => boolean;
}

/** All shapes of a picture, and which part of the page each of them belongs to. */
export interface Shot {
  readonly shapes: Shapes;
  readonly places: Places;
  /** Each part in it, with the first of its places. */
  readonly parts: readonly { readonly part: Part; readonly first: number }[];
}
export interface Change {
  /** What one sees at this time on the way to that picture. Nothing, once it's there. */
  readonly on: (to: Shot, time: number) => Shot | undefined;
}
