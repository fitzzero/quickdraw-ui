// What a pull does with the chosen tool, and what the mouse looks like before that.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { endAt } from "#web/board/aim";
import { pullOut } from "#web/board/make";
import { Pan } from "#web/board/pan";
import type { Desk, Find, Press } from "#web/board/press";
import { cursorOf } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";
import { Swing } from "#web/board/swing";
import { arrowFrom, take } from "#web/board/take";

/** Pushes the board. */
export const push = (surface: Surface, at: Point): Act => new Pan(surface, surface.pointAt(at));
/**
 * `to` is where the hand has gone since it went down. Nothing comes back when that is nothing with this tool. Then it's
 * still a press, however far it goes.
 */
export function pulled(
  press: Press,
  to: Point,
  surface: Surface,
  desk: Desk,
  find: Find,
): Act | undefined {
  const { tool, target, at } = press;
  switch (tool.does) {
    case "push":
      return push(surface, at);
    case "select":
      return surface.camera
        ? new Swing(surface, at)
        : (take(press, surface, desk, find) ?? push(surface, at));
    case "page":
    case "make":
      return pullOut(press, to, surface, desk);
    case "arrow": {
      const from = endAt(surface, at, target);
      return from === undefined ? undefined : arrowFrom(from, surface, desk, find);
    }
    default:
      return undefined;
  }
}
/** What a press would be about: a box, a sentence, or an arrow. Whoever makes something doesn't mean any of them. */
export function hoveredBy(press: Press, surface: Surface): string | undefined {
  const { tool, noted, led, target, at } = press;
  switch (tool.does) {
    case "select":
    case "say":
      return noted ?? led ?? target?.path;
    case "arrow":
      return endAt(surface, at, target);
    default:
      return undefined;
  }
}
export function cursorFor({ tool, edges, led, isDot }: Press, surface: Surface): string {
  switch (tool.does) {
    case "push":
      return "grab";
    case "select": {
      const free = surface.canDraw && !surface.camera ? "" : "grab";
      return edges.length > 0 ? cursorOf(edges) : led || isDot ? "pointer" : free;
    }
    case "say":
      return "pointer";
    default:
      return tool.thing === "text" ? "text" : "crosshair";
  }
}
