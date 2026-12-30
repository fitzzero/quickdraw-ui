// What code draws into a box of its own, or behind a page: a meter, a chart, a whole scene. That's a list of shapes beside
// those of the page. So it can change in every picture, while all words around it are only copied.
//
// The engine, the twin and the player only know these words. A sketch brings along whatever it takes, as a dressed look does,
// so an app without one loads none of it.
import type { Place } from "#bones/tree";
import type { Scene } from "#engine/frame";
import { isObject, type Part } from "#engine/given";
import type { Lights } from "#engine/lights";
import type { Id, List } from "#engine/list";
import { type Cell, isFace } from "#engine/page";
import type { Program } from "#engine/shader";
import type { Point, Rect, Shapes } from "#engine/shape";
import type { Color, Paper } from "#skin/skin";

declare const drawn: unique symbol;
/**
 * Something that code draws: what `sketch`, `chart`, `scene`, `ring`, `meter` and `sign` give, for a `picture` of the drawing or for what
 * lies behind a page. Nobody else can write one. So one can know more some day, and no app has to change.
 */
export interface Sketch {
  readonly [drawn]: true;
}
/** The same as a player knows it. */
export interface OwnSketch extends Sketch {
  /** What one sees there, for whoever can't see it. With `""` it's only decoration, and nobody hears of it. */
  readonly says: string;
  /** Somebody can use it. So Tab gets to it, and it hears keys, fingers and the wheel. */
  readonly isUsed?: boolean;
  /** It wants to know where a finger is. So one that goes to the side is for it, and only up and down scrolls the page. */
  readonly isPointed?: boolean;
  /** How large it usually is. A page that a build writes is drawn for that, where no drawing says it, and stretches. */
  readonly usual?: readonly [wide: number, high: number];
  /**
   * The same as a table, written as HTML. It stands in the box for a screen reader, whoever draws the page. A button in there says
   * with `data-told` for which thing it stands. While that thing is there, so is its name, whatever else comes or goes.
   */
  readonly table?: () => string;
  /** Makes one that lives on a page, for as long as its box does. It calls `wake` when it wants to be drawn anew by itself. */
  readonly open: (wake?: () => void) => Live;
  /** What it's made of. By that, one on a page knows whether it can go on with another sketch. */
  readonly of: object;
  readonly kit: Kit;
}
/** Only this package makes them. */
export const closed = <T extends Omit<OwnSketch, typeof drawn>>(own: T): T & OwnSketch =>
  own as T & OwnSketch;
/** What all sketches of a page have in common. */
export interface Kit {
  /** Draws light and glass. */
  readonly program: Program;
  /** Somebody who looks after them. */
  readonly newSketches: (host: Host) => Sketches;
  /**
   * What a player needs for them beside that, and only that player knows what it is: in a browser, it's `Sketched`. So whoever has no
   * sketch loads none of it.
   */
  readonly player?: unknown;
}
/** Whoever runs the page that they are on. */
export interface Host {
  /** The page with what code gave to it. While the first one is still being written, there's none. */
  readonly page: () => Part | undefined;
  /** The rows of a list, by the number of its box. */
  readonly listAt: (part: Part, at: number) => Rows | undefined;
  /**
   * Where a box lies, from the corner of the page. Whoever shows the page has to measure that. It's for all of them while the engine
   * draws nothing, and otherwise only for the rows that it hasn't laid out.
   */
  readonly rectIn?: (part: Part, at: number) => Rect;
  /** Hears what goes wrong in the code of an app. */
  readonly report: (error: unknown) => void;
  /** Asks for the next picture. */
  readonly refresh: () => void;
}
export type Rows = Pick<List, "rows" | "idOf" | "isLong">;
/**
 * Whoever puts a picture together. They know how far each box is scrolled in it, and lay out the rows of a long list that one
 * sees.
 */
export type Stage = Pick<Scene, "scrolledTo" | "rowsOf">;

/** From where one sees something with depth. Everything that has any understands this, whatever its own space looks like. */
export interface Stance {
  /** Around to its right side, and from above, both in degrees. */
  readonly turn: number;
  readonly above: number;
  /** Where its middle is, from the corner of the box, and how large a pixel of its space is there. */
  readonly middle: Point;
  readonly scale: number;
}
/** On the way from one page to the next, what lies behind the first one sinks, and what lies behind the second one rises. */
export interface Passing extends Stance {
  /** How much one sees of it, from 0 to 1. */
  readonly much: number;
}

/** How a box of the drawing stands at a point. */
export interface Placing {
  /** Of a list, the row of the item with this `id`. */
  readonly id?: Id;
  /** Which point of the box lies there, such as `"left"` for the middle of its left edge. Without it, that's its middle. */
  readonly from?: Place;
  /** How much one sees of it, from 0 to 1. */
  readonly much?: number;
  /** The words of a `text` or a `button` have this color then, whatever the look says. */
  readonly ink?: Color | undefined;
}
/** What a sketch has to know for one picture. */
export interface SketchRoom extends Pick<Rect, "wide" | "high"> {
  /** In milliseconds. It goes on evenly, and says nothing about the time of day. */
  readonly time: number;
  /** Somebody wants less motion. So whatever is on its way has arrived. */
  readonly isCalm: boolean;
  /** Whatever has depth shows its front: on a phone, on paper, for whoever wants less motion, and when code asks for that. */
  readonly isFlat: boolean;
  /** The colors of the look that belong to no box, such as that of words. */
  readonly paper: Paper;
  /** It's about to go or to come with a whole page, and one sees it like this. */
  readonly passing?: Passing | undefined;
  /**
   * Gives a box of the drawing that is `placed` its place, by its name there: `place("Name", [x, y], { id, from: "left" })`. It
   * counts from the corner of what code draws into. A box that gets no place in a picture isn't there.
   */
  readonly place: (name: string, at: Point, how?: Placing) => void;
  /** How large such a box is. Nobody knows that where a browser draws the page, or for one that isn't there. */
  readonly sizeOf: (name: string, id?: Id) => Pick<Rect, "wide" | "high"> | undefined;
  /**
   * Where one sees any box of the drawing right now, by its name there, for whatever is drawn beside it. It counts from the same
   * corner, and goes along with all that somebody scrolls. So a sketch that has asked is drawn anew when that box is elsewhere.
   * With the `id` of an item, it's the box with this name in the row of that, or the row itself. That can also stand in a list
   * in the rows of another one.
   */
  readonly rectOf: (name: string, id?: Id) => Rect | undefined;
}
/** Where code wants a box. */
export interface Seat {
  /** It counts from the corner of the box with this number, which code draws into. With 0, that's the page. */
  readonly by: number;
  readonly at: Point;
  /** Which point of it lies there. Both go from 0, at its left or upper edge, to 1. */
  readonly from: Point;
  readonly much: number;
  readonly ink?: Color | undefined;
}
/** What a sketch gets where nobody can bring a box anywhere. They stand where the layout has them. */
export const AT_REST: Pick<SketchRoom, "place" | "sizeOf" | "rectOf"> = {
  place: () => undefined,
  sizeOf: () => undefined,
  rectOf: () => undefined,
};
/** What a hand does with a sketch. All places count from the corner of its box, in pixels of the page. */
export type Heard =
  /** The mouse is here now, or nowhere in it any more. A finger is only somewhere while it's down. */
  | { readonly does: "point"; readonly at: Point | undefined }
  | Pressed
  /** Somebody turns the wheel by so many pixels, or brings two fingers together on a touchpad. */
  | { readonly does: "wheel"; readonly at: Point; readonly by: number }
  | {
      readonly does: "key";
      /** As a browser calls it, such as `ArrowLeft`. */
      readonly key: string;
      readonly isShift: boolean;
      readonly isAlt: boolean;
    }
  /**
   * Somebody who can't see it uses what it tells them: the thing in its `table` that has this name as `data-told`. They are at it,
   * and with `isPress` they press it. Without a name, they have left all of them.
   */
  | { readonly does: "told"; readonly name: string | undefined; readonly isPress: boolean };
/**
 * Only one that somebody can use hears this: a finger or the button of the mouse goes down, goes somewhere while it's down, and
 * goes up. With `"gone"`, something else has taken it along, such as a page that scrolls.
 */
export interface Pressed {
  readonly does: "down" | "move" | "up" | "gone";
  readonly at: Point;
  /** Which finger. */
  readonly id: number;
  readonly isMouse: boolean;
}
/** A sketch on a page. */
export interface Live {
  /**
   * Code has given another sketch. Says whether one sees that. When it's one of another kind, nothing comes back, and somebody
   * else goes on with it.
   */
  readonly take: (sketch: OwnSketch) => boolean | undefined;
  /** Puts it on the list. Says after how many milliseconds it wants to be drawn again by itself. That's 0 for the next picture. */
  readonly draw: (shapes: Lights, room: SketchRoom) => number | undefined;
  /** It begins its list anew by itself, and only when something is different. Otherwise, the list is always empty. */
  readonly keeps?: boolean;
  /** At least so many milliseconds lie between two of its pictures. */
  readonly every?: number | undefined;
  /** The same as HTML, for whoever has no engine, and for paper. Nothing is on its way there, and on paper nothing is placed. */
  readonly html: (room: SketchRoom) => string;
  /** Says whether it has done something with that. Then there's another picture, and nobody else hears of it. */
  readonly hear?: (heard: Heard) => boolean;
  /** At which thing of its `table` somebody is with the keys. The focus goes there, so a screen reader says what it is. */
  readonly told?: () => string | undefined;
  /** From where one sees it once nothing is on its way. Between two things that say this, a page can fly. */
  readonly stand?: (room: SketchRoom) => Stance | undefined;
  /** Where somebody is in it, as plain data, when it's them who has gone there. With `goTo`, they are there again. */
  readonly place?: () => unknown;
  readonly goTo?: (place: unknown) => void;
}

/** Looks after all sketches of a page. Each is in a box of a part, and `at` is the number of that. */
export interface Sketches {
  /** What lies behind the page from here on. It belongs to the box of the page itself. Says whether one sees something else. */
  readonly lie: (behind: OwnSketch | undefined) => boolean;
  /** Where somebody is in that, for whoever keeps it with the page, and the way back there. */
  readonly place: () => unknown;
  readonly goTo: (place: unknown) => void;
  /** How much one sees of the page before it. While the last one still goes, that's nothing. */
  readonly much: () => number;
  /** What code draws into a box, or behind the page whose box this is. */
  readonly sketchIn: (part: Part, cell: Cell) => OwnSketch | undefined;
  /** Code has given this to a box, or once more. Says whether one sees that. */
  readonly follow: (part: Part, at: number, sketch: OwnSketch) => boolean;
  /** Another picture begins, and this one puts it together. Without anything, the browser draws the page. */
  readonly begin: (...picture: [now: Moment, stage: Stage] | []) => void;
  /** What one sees in a box in this picture. Only what has changed is drawn anew. */
  readonly shapesIn: (part: Part, at: number) => Shapes | undefined;
  /**
   * The same as HTML, for a box that has this size there. Nothing comes back for one that nobody draws into. With `isPlaced`,
   * whoever shows the page brings all boxes to their places after that, by `seatOf`.
   */
  readonly htmlIn: (
    part: Part,
    at: number,
    size: Size & Moment,
    isPlaced?: boolean,
  ) => string | undefined;
  /** Where a box belongs that is `placed`, or the row of the item with this `id`. `null` says that it isn't there. */
  readonly seatOf: (part: Part, at: number, id?: Id) => Seat | null;
  /** All of them are drawn anew with the next picture. */
  readonly redraw: () => void;
  /**
   * After how many milliseconds there has to be another picture, for one of those that one has seen since `begin`. Nothing
   * comes back when all of them can stay as they are.
   */
  readonly wait: (now: number) => number | undefined;
  /** Says whether one of them has done something with that. */
  readonly hear: (part: Part, at: number, heard: Heard) => boolean;
  /** At which of the things that it tells somebody is with the keys. */
  readonly toldIn: (part: Part, at: number) => string | undefined;
}
type Size = Pick<Rect, "wide" | "high">;
/** What all sketches in a picture have in common. */
export type Moment = Pick<SketchRoom, "time" | "isCalm" | "isFlat" | "paper">;

/** What code draws into this box, if it does. */
export function sketchOf({ given }: Part, cell: Cell): OwnSketch | undefined {
  const own = given[cell.at];
  const isSketch = isFace(cell) && isObject(own) && typeof own["open"] === "function";
  return isSketch ? (own as unknown as OwnSketch) : undefined;
}
/** What a box is called in the object of `fill` that it stands in. */
export const calledIn = ({ needed, box }: Cell): string => needed?.key ?? box.name;
/** Whether one of these names belongs to a box of this page that code gives a place. */
export const placesAny = ({ list, isThere }: Part, names: ReadonlySet<string>): boolean =>
  list.cells.some(
    (cell) => cell.box.placed && isThere[cell.at] === true && names.has(calledIn(cell)),
  );
