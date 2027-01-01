// What a pull does with the chosen tool, and what the mouse looks like before that.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { endAt, FINGER } from "#web/board/aim";
import { pullOut } from "#web/board/make";
import { Pan, Swipe } from "#web/board/pan";
import type { Desk, Find, Press } from "#web/board/press";
import { cursorOf } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";
import { Swing } from "#web/board/swing";
import { arrowFrom, bring, take, takeSeveral } from "#web/board/take-several";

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
    case "try":
      return push(surface, at);
    case "walk":
      return press.reach === FINGER ? new Swipe(surface, at) : push(surface, at);
    case "select":
      return (
        bring(press, surface) ??
        takeSeveral(press, surface, desk) ??
        (surface.camera
          ? new Swing(surface, at)
          : (take(press, surface, desk, find) ?? push(surface, at)))
      );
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
  const { tool, noted, led, state, sign, rule, target, at } = press;
  switch (tool.does) {
    case "select":
    case "say":
      return (state ?? sign) ? undefined : (rule?.path ?? noted ?? led ?? target?.path);
    case "arrow":
      return endAt(surface, at, target);
    case "try":
      return target?.sheet.name;
    default:
      return undefined;
  }
}
/** From now on the board shows what is below the mouse, by what a press would be about there. */
export function showBelow(press: Press | undefined, surface: Surface): void {
  const { target, state, sign, look } = press ?? {};
  surface.isByName = target?.isName === true;
  // Beside the pages one still looks at the last one: its arrows go through there, and a hand can take them.
  surface.hover(press && hoveredBy(press, surface), target?.sheet.name, state, sign);
  surface.library?.hover(look);
}
export function cursorFor(press: Press, { canDraw, camera }: Surface): string {
  const { tool, target } = press;
  switch (tool.does) {
    case "push":
      return "grab";
    case "try":
      return target ? "pointer" : "grab";
    case "select":
      return cursorToTake(press, canDraw && !camera);
    case "say":
    case "walk":
      return "pointer";
    default:
      return tool.thing === "text" ? "text" : "crosshair";
  }
}
/** The word for a state stands on the edge of its box, and so can a line. One presses it there, and doesn't pull that edge. */
function cursorToTake(press: Press, canDraw: boolean): string {
  const { edges, led, state, sign, rule, look, isDot } = press;
  if (edges.length > 0 && !state && !sign && !rule) {
    return cursorOf(edges);
  }
  const canPress = led || (state && !state.isShown) || sign || rule || look || isDot;
  return canPress ? "pointer" : canDraw ? "" : "grab";
}
