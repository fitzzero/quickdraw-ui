// A press, before it has become anything, and what whoever does something with it can ask for.
import type { Point } from "#board/rect";
import type { Rule } from "#web/board/act";
import type { Measure, MOUSE, Target, Turned } from "#web/board/aim";
import type { Grip } from "#web/board/grips";
import type { Picture } from "#web/board/picture";
import type { Tool } from "#web/board/tools";

/** What a hand asks for that isn't drawing. */
export interface Desk {
  readonly measure: () => Measure;
  /** Somebody wants to type the name of this box, or its words. */
  readonly write: (path: string) => void;
  /** Somebody wants to change what this sentence says, or what this arrow does. A new one has said nothing yet. */
  readonly change: (note: string, isNew?: boolean) => void;
  /** Somebody wants to write on the board, with the first line around this point. */
  readonly writeOn: (at: Point) => void;
  /** Somebody wants to say something at a box, or without one. */
  readonly sayAt: (box: string | undefined) => void;
  /** Somebody asks what one can do with whatever is there: with the right button, or a finger that rests. */
  readonly menu: (press: Press) => void;
  /** Whoever typed is done. */
  readonly finish: () => void;
  readonly say: (what: string) => void;
  /** The same, but only the first time. */
  readonly sayOnce: (what: string) => void;
  /** Something has come of the tool: a box or a page at this address, or something else. */
  readonly made: (box?: string) => void;
}
export interface Press {
  /** In the window. */
  readonly at: Point;
  readonly reach: typeof MOUSE;
  readonly tool: Tool;
  readonly target: Target | undefined;
  /** The number of the sentence there. */
  readonly noted?: string | undefined;
  /** The name of the arrow there. One can press it, but whoever pulls means what is below it. */
  readonly led?: string | undefined;
  /** The word for a state of a box. One can press it, but whoever pulls means what is below it. */
  readonly state?: Turned | undefined;
  /** The box whose small sign is there. A press on that leads to the part which the box shows. */
  readonly sign?: string | undefined;
  /** The line beside a box in the row that is selected. One can press it, but whoever pulls means what is below it. */
  readonly rule?: Rule | undefined;
  /** The look of a part that stands beside it. A press shows it in the part. */
  readonly look?: Picture | undefined;
  /** It's on the dot that an arrow comes out of. */
  readonly isDot?: boolean | undefined;
  readonly edges: readonly Grip[];
  /** With Shift, or a finger after "Several": it's about one more, or one less. */
  readonly isAdding?: boolean;
}
/** Which box is below the hand right now. */
export type Find = () => string | undefined;
