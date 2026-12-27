// What a hand would take at a point of the window, with the chosen tool.
import type { Point } from "#board/rect";
import { dotAt, edgesAt, leadAt, type MOUSE, noteAt, stateAt, targetAt } from "#web/board/aim";
import { targetAside } from "#web/board/aim-aside";
import type { Desk, Press } from "#web/board/press";
import { ruleAt } from "#web/board/rules";
import type { Surface } from "#web/board/surface";

/** With Shift, or after "Several", it's about one more. Then there is nothing else that one could do with a box. */
export function find(
  at: Point,
  reach: typeof MOUSE,
  surface: Surface,
  desk: Desk,
  isShift = false,
): Press {
  const tool = surface.tools.now;
  const isSelecting = tool.does === "select";
  const isAdding = isSelecting && (isShift || surface.isAdding);
  const press = { at, reach, tool, target: undefined, edges: [], isAdding };
  if (surface.camera) {
    // From the side, a hand only takes boxes and pages. It selects them, or says something about them.
    return { ...press, target: targetAside(surface, at, desk.measure()) };
  }
  const dot = isAdding ? undefined : dotAt(surface);
  const isDot = dot && Math.hypot(at[0] - dot[0], at[1] - dot[1]) < reach.dot / 2;
  const noted = isDot || !isSelecting ? undefined : noteAt(surface, at, reach);
  if (isDot || noted !== undefined) {
    return { ...press, isDot, noted };
  }
  const measure = desk.measure();
  const target = targetAt(surface, at, reach, measure);
  if (!isSelecting || isAdding) {
    return { ...press, target };
  }
  const state = stateAt(surface, at, reach, measure);
  return {
    ...{ ...press, target, led: leadAt(surface, at, reach, target) },
    edges: surface.canTake ? edgesAt(surface, at, reach) : [],
    ...{ state, rule: state ? undefined : ruleAt(surface, at, reach) },
  };
}
