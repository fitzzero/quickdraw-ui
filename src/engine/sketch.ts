// What code draws into a box of its own, or behind a page: a meter, a chart, a whole scene. That's a list of shapes beside
// those of the page. So it can change in every picture, while all words around it are only copied.
//
// The engine, the twin and the player only know these words. A sketch brings along whatever it takes, as a dressed look does,
// so an app without one loads none of it.
import { isObject, type Part } from "#engine/given";
import type { Lights } from "#engine/lights";
import { type Cell, isFace } from "#engine/page";
import type { Program } from "#engine/shader";
import type { Point, Rect, Shapes } from "#engine/shape";
import type { Paper } from "#skin/skin";

/** What code gives to a picture of the drawing, in place of an address. */
export interface Sketch {
  /** What one sees there, for whoever can't see it. With `""` it's only decoration, and nobody hears of it. */
  readonly says: string;
  /** Makes one that lives on a page, for as long as its box does. */
  readonly open: () => Live;
  /** What it's made of. By that, one on a page knows whether it can go on with another sketch. */
  readonly of: object;
  readonly kit: Kit;
}
/** What all sketches of a page have in common. */
export interface Kit {
  /** Draws light and glass. */
  readonly program: Program;
  /** Somebody who looks after them. `report` hears what goes wrong in the code of an app. */
  readonly newSketches: (report: (error: unknown) => void) => Sketches;
}

/** What a sketch has to know for one picture. */
export interface Room extends Pick<Rect, "wide" | "high"> {
  /** In milliseconds. It goes on evenly, and says nothing about the time of day. */
  readonly time: number;
  /** Somebody wants less motion. So whatever is on its way has arrived. */
  readonly isCalm: boolean;
  /** The colors of the look that belong to no box, such as that of words. */
  readonly paper: Paper;
}
/** What a hand does with a sketch. All places count from the corner of its box, in pixels of the page. */
export type Heard =
  /** The mouse is here now, or nowhere in it any more. A finger is only somewhere while it's down. */
  { readonly does: "point"; readonly at: Point | undefined };
/** A sketch on a page. */
export interface Live {
  /**
   * Code has given another sketch. Says whether one sees that. When it's one of another kind, nothing comes back, and somebody
   * else goes on with it.
   */
  readonly take: (sketch: Sketch) => boolean | undefined;
  /** Puts it on the list. Says after how many milliseconds it wants to be drawn again by itself. That's 0 for the next picture. */
  readonly draw: (shapes: Lights, room: Room) => number | undefined;
  /** At least so many milliseconds lie between two of its pictures. */
  readonly every?: number | undefined;
  /** The same as HTML, for whoever has no engine, and for paper. Nothing is on its way there. */
  readonly html: (room: Room) => string;
  /** Says whether one sees something else after that. */
  readonly hear?: (heard: Heard) => boolean;
}

/** Looks after all sketches of a page. `home` is the part of the page that has the box, and `at` its number there. */
export interface Sketches {
  /** Code has given this to a box. Says whether one sees that. */
  readonly follow: (home: object, at: number, sketch: Sketch) => boolean;
  /** What one sees of it in this picture. Only what has changed is drawn anew. */
  readonly shapesOf: (home: object, at: number, sketch: Sketch, room: Room) => Shapes;
  /** The same as HTML. */
  readonly htmlOf: (home: object, at: number, sketch: Sketch, room: Room) => string;
  /** All of them are drawn anew with the next picture. */
  readonly redraw: () => void;
  /** Another picture begins, or the browser draws the page. */
  readonly begin: () => void;
  /**
   * After how many milliseconds there has to be another picture, for one of those that one has seen since `begin`. Nothing
   * comes back when all of them can stay as they are.
   */
  readonly wait: (now: number) => number | undefined;
  /** Says whether one sees something else after that. */
  readonly hear: (home: object, at: number, heard: Heard) => boolean;
}

/** What code draws into this box, if it does. */
export function sketchOf({ given }: Part, cell: Cell): Sketch | undefined {
  const own = given[cell.at];
  const isSketch = isFace(cell) && isObject(own) && typeof own["open"] === "function";
  return isSketch ? (own as unknown as Sketch) : undefined;
}
