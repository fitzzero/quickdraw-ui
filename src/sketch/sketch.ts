// Something that code draws by itself, such as a meter or a small chart: a function that gets a pencil.
import { LIGHT } from "#engine/light-shader";
import type { Point } from "#engine/shape";
import {
  closed,
  type Heard,
  type Kit,
  type Live,
  type OwnSketch,
  type Sketch,
  type SketchRoom,
} from "#engine/sketch";
import { type Pencil, pencilFor } from "#sketch/pencil";
import { Desk } from "#sketch/sketches";
import { SvgPencil } from "#sketch/svg";

/** What every sketch brings along, whatever it draws. */
export const KIT: Kit = { program: LIGHT, newSketches: (host) => new Desk(host) };

/** Draws all of it, from the back to the front. */
export type Draw = (pen: Pencil, room: SketchRoom) => void;
export interface SketchOptions {
  /**
   * As long as this is the same, so is what one sees, whatever else changes on the page. Without it, each new function draws
   * anew.
   */
  readonly key?: string | number;
  /** At least so many milliseconds lie between two pictures of it. With 33, numbers that flow in cost half as much. */
  readonly every?: number;
  /**
   * Where the mouse is in it, from its corner. It's `undefined` when that is gone. A finger is there while it's down, and when it
   * goes beyond the edge, that's the nearest place inside.
   */
  readonly onPoint?: (at: Point | undefined) => void;
}
interface Own {
  readonly draw: Draw;
  readonly how: SketchOptions;
}
/** All that were made here. Other kinds of sketches are made of something else. */
const OWN = new WeakSet<object>();
const isOwn = (of: object): of is Own => OWN.has(of);

/**
 * Something for a picture of the drawing that code draws by itself: `sketch("38 % of the disk", (pen, { wide, high }) => …)`.
 * `says` is for whoever can't see it. When it changes, the same box goes on with the new one.
 */
export function sketch(says: string, draw: Draw, how: SketchOptions = {}): Sketch {
  const own = { draw, how };
  OWN.add(own);
  const isPointed = how.onPoint !== undefined;
  return closed({ says, isPointed, kit: KIT, of: own, open: () => new Drawn(own) });
}
class Drawn implements Live {
  private own: Own;
  constructor(own: Own) {
    this.own = own;
  }
  get every(): number | undefined {
    return this.own.how.every;
  }
  take({ of }: OwnSketch): boolean | undefined {
    if (!isOwn(of)) {
      return undefined;
    }
    const [{ draw, how }, { key }] = [this.own, of.how];
    this.own = of;
    return key === undefined ? of.draw !== draw : key !== how.key;
  }
  draw(shapes: Parameters<Live["draw"]>[0], room: SketchRoom): undefined {
    this.own.draw(pencilFor(shapes), room);
  }
  html(room: SketchRoom): string {
    const pen = new SvgPencil();
    this.own.draw(pen, room);
    return pen.html(room);
  }
  hear(heard: Heard): boolean {
    if (heard.does === "point") {
      this.own.how.onPoint?.(heard.at);
    }
    return false;
  }
}
