// What a pull does with the chosen tool, and what the mouse looks like before that.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { pullOut } from "#web/board/make";
import { Pan } from "#web/board/pan";
import type { Desk, Find, Press } from "#web/board/press";
import { cursorOf } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";
import { arrowFrom, take } from "#web/board/take";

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
  const pan = (): Act => new Pan(surface, surface.pointAt(at));
  switch (tool.does) {
    case "push":
      return pan();
    case "select":
      return take(press, surface, desk, find) ?? pan();
    case "page":
    case "make":
      return pullOut(press, to, surface, desk);
    case "arrow":
      return target && arrowFrom(surface, target.path, desk, find);
    default:
      return undefined;
  }
}
/** What a press would be about: a box, a sentence, or an arrow. Whoever makes something doesn't mean any of them. */
export const hoveredBy = ({ tool, noted, led, target }: Press): string | undefined =>
  ["select", "arrow", "say"].includes(tool.does) ? (noted ?? led ?? target?.path) : undefined;
export function cursorFor({ tool, edges, led, isDot }: Press, { canDraw }: Surface): string {
  switch (tool.does) {
    case "push":
      return "grab";
    case "select":
      return edges.length > 0 ? cursorOf(edges) : led || isDot ? "pointer" : canDraw ? "" : "grab";
    case "say":
      return "pointer";
    default:
      return tool.thing === "text" ? "text" : "crosshair";
  }
}
