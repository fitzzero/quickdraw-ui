// What a hand would take at a point of the window, with the chosen tool.
import type { Point } from "#board/rect";
import { isOnBoard } from "#board/several";
import {
  dotAt,
  edgesAt,
  leadAt,
  type MOUSE,
  noteAt,
  signAt,
  stateAt,
  type Target,
  targetAt,
} from "#web/board/aim";
import { meantAside } from "#web/board/aim-aside";
import type { Desk, Press } from "#web/board/press";
import { ruleAt } from "#web/board/rules";
import type { Surface } from "#web/board/surface";

/**
 * What one more means here. Whoever has selected pages or sentences so far means a page, wherever they press on it. In a page
 * of which boxes are selected, and when there is nothing yet, it's the box.
 */
const oneMore = ({ names }: Surface, target: Target | undefined): Target | undefined =>
  target && names.length > 0 && names.every(isOnBoard)
    ? { ...target, path: target.sheet.name }
    : target;
/** With Shift, or after "Several", it's about one more. */
export function find(
  at: Point,
  reach: typeof MOUSE,
  surface: Surface,
  desk: Desk,
  isShift = false,
): Press {
  const isAdding = surface.tools.now.does === "select" && (isShift || surface.isAdding);
  const press = pressAt(at, reach, surface, desk, isAdding);
  return isAdding
    ? { ...press, target: oneMore(surface, press.target) }
    : { ...press, look: lookAt(surface, press) };
}
/**
 * One look of a part: the picture that is there, below everything else, or the next one, by the words above the part. The dot and the
 * edges of what is selected can lie over such a picture, and then it's about those.
 */
function lookAt(surface: Surface, press: Press): Press["look"] {
  const { at, tool, target, noted, led, look, isDot, edges } = press;
  const { library, camera } = surface;
  if (tool.does !== "select" || (noted ?? led) !== undefined) {
    return undefined;
  }
  if (target) {
    return target.isLooks ? library?.next(target.sheet) : undefined;
  }
  if (isDot || edges.length > 0) {
    return undefined;
  }
  return camera ? look : library?.at(surface.pointAt(at));
}
/** With `isAdding`, there is nothing else that one could do with a box. */
function pressAt(
  at: Point,
  reach: typeof MOUSE,
  surface: Surface,
  desk: Desk,
  isAdding: boolean,
): Press {
  const tool = surface.tools.now;
  const isSelecting = tool.does === "select";
  const press = { at, reach, tool, target: undefined, edges: [], isAdding };
  if (surface.camera) {
    return pressAside(press, surface, desk);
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
  const sign = state ? undefined : signAt(surface, at, reach, measure);
  return {
    ...{ ...press, target, led: leadAt(surface, at, reach, target) },
    edges: surface.canTake ? edgesAt(surface, at, reach) : [],
    ...{ state, sign, rule: (state ?? sign) ? undefined : ruleAt(surface, at, reach) },
  };
}
/** The same from the side, where nothing is there to be pulled. */
function pressAside(press: Press, surface: Surface, desk: Desk): Press {
  const { at, reach, tool, isAdding } = press;
  const isSelecting = tool.does === "select";
  const hasArrows = isSelecting && !isAdding;
  const meant = meantAside(surface, at, reach, desk.measure(), hasArrows);
  const { target, noted } = meant;
  return hasArrows ? { ...press, ...meant } : { ...press, target, ...(isSelecting && { noted }) };
}
