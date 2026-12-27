// A press, and what it becomes once the hand moves.
import type { Point, Rect } from "#board/rect";
import type { Act } from "#web/board/act";
import {
  FINGER,
  type Measure,
  type MOUSE,
  pageAhead,
  type Target,
  type Turned,
} from "#web/board/aim";
import { Carry } from "#web/board/carry";
import { DrawBox } from "#web/board/draw-box";
import { DrawPage } from "#web/board/draw-page";
import { Pan } from "#web/board/pan";
import { PlacePage } from "#web/board/place";
import { Stretching } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";

/** What a hand asks for that isn't drawing. */
export interface Desk {
  readonly measure: () => Measure;
  /** Whether one may draw here, or only look. */
  readonly canDraw: boolean;
  /** Somebody wants to type the name of this box, or its words. */
  readonly write: (path: string) => void;
  /** Somebody wants to change what this sentence says, or what this arrow does. A new one has said nothing yet. */
  readonly change: (note: string, isNew?: boolean) => void;
  /** Somebody has drawn a line on the empty board, to write on. */
  readonly writeOn: (line: Rect) => void;
  /** Whoever typed is done. */
  readonly finish: () => void;
  /**
   * A finger waits here, in the window, and something will come of that. Once it `isDone`, that has come.
   * Without a point, nobody waits any more.
   */
  readonly wait: (at?: Point, isDone?: boolean) => void;
  readonly say: (what: string) => void;
}
/** A press that hasn't become anything yet. */
export interface Press {
  readonly at: Point;
  readonly reach: typeof MOUSE;
  readonly target: Target | undefined;
  /** The number of the sentence there. */
  readonly noted: string | undefined;
  /** The name of the arrow there. One can press it, but whoever pulls means what is below it. */
  readonly led?: string | undefined;
  /** The word for a state of a box. One can press it, but whoever pulls means what is below it. */
  readonly state?: Turned | undefined;
  /** It's on the dot that an arrow comes out of. */
  readonly isDot?: boolean | undefined;
  readonly edges: ConstructorParameters<typeof Stretching>[2];
  readonly timer: number;
  /** The hand has waited, so now a finger draws on the board and doesn't push it. */
  isHeld: boolean;
}
/** Takes a box, whatever is in it. */
export function lift(surface: Surface, { sheet, path }: Target, from: Point, slack: number): Act {
  surface.pick(path, true);
  return new Carry(surface, sheet, path, from, slack);
}
/** Beside the pages a finger pushes the board, as everywhere else on a phone. From afar it does so on them, too. */
const isPushing = ({ reach, target, isHeld }: Press, { sheets }: Surface): boolean =>
  reach === FINGER && (!target || target.isFar === true) && !isHeld && sheets.all.length > 0;
/** `to` is where the hand has gone since then. */
export function actFor(press: Press, to: Point, surface: Surface, desk: Desk): Act {
  const { at, reach, target, edges } = press;
  const from = surface.pointAt(at);
  if (!desk.canDraw) {
    return new Pan(surface, from);
  }
  if (isPushing(press, surface)) {
    const page = target ? undefined : pageAhead(surface, from, surface.pointAt(to));
    return page ? new DrawBox(surface, page, from, reach.slack) : new Pan(surface, from);
  }
  const picked = surface.sheetNamed(surface.picked?.split(".")[0]);
  if (edges.length > 0 && picked) {
    return new Stretching(surface, picked, edges, from);
  }
  if (!target) {
    return new DrawPage(surface, from, reach.slack, desk.writeOn);
  }
  const { sheet, path, isThing, isName } = target;
  if (!isThing) {
    return new DrawBox(surface, sheet, from, reach.slack);
  }
  if (isName || path === sheet.name) {
    surface.pick(path);
    return new PlacePage(surface, sheet, from);
  }
  return lift(surface, target, from, reach.slack);
}
