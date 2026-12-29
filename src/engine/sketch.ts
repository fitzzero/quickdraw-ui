// What code draws into a box of its own, or behind a page: a meter, a chart, a whole scene. That's a list of shapes beside
// those of the page. So it can change in every picture, while all words around it are only copied.
//
// The engine, the twin and the player only know these words. A sketch brings along whatever it takes, as a dressed look does,
// so an app without one loads none of it.
import type { Place } from "#bones/tree";
import { isObject, type Part } from "#engine/given";
import type { Lights } from "#engine/lights";
import type { Id } from "#engine/list";
import { type Cell, isFace } from "#engine/page";
import type { Program } from "#engine/shader";
import type { Point, Rect, Shapes } from "#engine/shape";
import type { Paper } from "#skin/skin";

/** What code gives to a picture of the drawing, in place of an address. */
export interface Sketch {
  /** What one sees there, for whoever can't see it. With `""` it's only decoration, and nobody hears of it. */
  readonly says: string;
  /** Somebody can use it. So Tab gets to it, and it hears keys, fingers and the wheel. */
  readonly isUsed?: boolean;
  /** How large it usually is. A page that a build writes is drawn for that, where no drawing says it, and stretches. */
  readonly usual?: readonly [wide: number, high: number];
  /** The same as a table, written as HTML. It stands in the box for a screen reader, whoever draws the page. */
  readonly table?: () => string;
  /** Makes one that lives on a page, for as long as its box does. It calls `wake` when it wants to be drawn anew by itself. */
  readonly open: (wake?: () => void) => Live;
  /** What it's made of. By that, one on a page knows whether it can go on with another sketch. */
  readonly of: object;
  readonly kit: Kit;
}
/** What all sketches of a page have in common. */
export interface Kit {
  /** Draws light and glass. */
  readonly program: Program;
  /** Somebody who looks after them. */
  readonly newSketches: (host: Host) => Sketches;
}
/** Whoever runs the page that they are on. */
export interface Host {
  /** The page with what code gave to it. */
  readonly page: () => Part;
  /** The row of the item with this `id` in a list, by the number of that. */
  readonly rowWith: (part: Part, at: number, id: Id) => Part | undefined;
  /** Hears what goes wrong in the code of an app. */
  readonly report: (error: unknown) => void;
  /** Asks for the next picture. */
  readonly refresh: () => void;
}

/** How a box of the drawing stands at a point. */
export interface Placing {
  /** Of a list, the row of the item with this `id`. */
  readonly id?: Id;
  /** Which point of the box lies there, such as `"left"` for the middle of its left edge. Without it, that's its middle. */
  readonly from?: Place;
  /** How much one sees of it, from 0 to 1. */
  readonly much?: number;
}
/** What a sketch has to know for one picture. */
export interface Room extends Pick<Rect, "wide" | "high"> {
  /** In milliseconds. It goes on evenly, and says nothing about the time of day. */
  readonly time: number;
  /** Somebody wants less motion. So whatever is on its way has arrived. */
  readonly isCalm: boolean;
  /** The colors of the look that belong to no box, such as that of words. */
  readonly paper: Paper;
  /**
   * Gives a box of the drawing that is `placed` its place, by its name there: `place("Name", [x, y], { id, from: "left" })`. It
   * counts from the corner of what code draws into. A box that gets no place in a picture isn't there.
   */
  readonly place: (name: string, at: Point, how?: Placing) => void;
  /** How large such a box is. Nobody knows that where a browser draws the page, or for one that isn't there. */
  readonly sizeOf: (name: string, id?: Id) => Pick<Rect, "wide" | "high"> | undefined;
}
/** Where code wants a box. */
export interface Seat {
  /** It counts from the corner of the box with this number, which code draws into. With 0, that's the page. */
  readonly by: number;
  readonly at: Point;
  /** Which point of it lies there. Both go from 0, at its left or upper edge, to 1. */
  readonly from: Point;
  readonly much: number;
}
/** What a sketch gets where nobody can bring a box anywhere. They stand where the layout has them. */
export const AT_REST: Pick<Room, "place" | "sizeOf"> = {
  place: () => undefined,
  sizeOf: () => undefined,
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
    };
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
  readonly take: (sketch: Sketch) => boolean | undefined;
  /** Puts it on the list. Says after how many milliseconds it wants to be drawn again by itself. That's 0 for the next picture. */
  readonly draw: (shapes: Lights, room: Room) => number | undefined;
  /** It begins its list anew by itself, and only when something is different. Otherwise, the list is always empty. */
  readonly keeps?: boolean;
  /** At least so many milliseconds lie between two of its pictures. */
  readonly every?: number | undefined;
  /** The same as HTML, for whoever has no engine, and for paper. Nothing is on its way there. */
  readonly html: (room: Room) => string;
  /** Says whether it has done something with that. Then there's another picture, and nobody else hears of it. */
  readonly hear?: (heard: Heard) => boolean;
}

/** Looks after all sketches of a page. Each is in a box of a part, and `at` is the number of that. */
export interface Sketches {
  /** What lies behind the page from here on. It belongs to the box of the page itself. */
  readonly lie: (behind: Sketch | undefined) => void;
  /** What code draws into a box, or behind the page whose box this is. */
  readonly sketchIn: (part: Part, cell: Cell) => Sketch | undefined;
  /** Code has given this to a box, or once more. Says whether one sees that. */
  readonly follow: (part: Part, at: number, sketch: Sketch) => boolean;
  /** Another picture begins. Without anything, the browser draws the page. */
  readonly begin: (now?: Moment) => void;
  /** What one sees in a box in this picture. Only what has changed is drawn anew. */
  readonly shapesIn: (part: Part, at: number) => Shapes | undefined;
  /** The same as HTML, for a box that has this size there. Nothing comes back for one that nobody draws into. */
  readonly htmlIn: (part: Part, at: number, size: Size & Moment) => string | undefined;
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
}
type Size = Pick<Rect, "wide" | "high">;
/** What all sketches in a picture have in common. */
export type Moment = Pick<Room, "time" | "isCalm" | "paper">;

/** What code draws into this box, if it does. */
export function sketchOf({ given }: Part, cell: Cell): Sketch | undefined {
  const own = given[cell.at];
  const isSketch = isFace(cell) && isObject(own) && typeof own["open"] === "function";
  return isSketch ? (own as unknown as Sketch) : undefined;
}
