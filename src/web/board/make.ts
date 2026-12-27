// What a hand makes with a tool that is for one thing: by a pull it's as large as that, and by a click as large as it is by
// itself. In a page, that's a box. Beside all pages, only a page can stand there, a part of a back end, or a sentence.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { BESIDE, type Target } from "#web/board/aim";
import { DrawBox, type Making } from "#web/board/draw-box";
import { DrawPage, putPage } from "#web/board/draw-page";
import type { Desk, Press } from "#web/board/press";
import { PutThing } from "#web/board/put-thing";
import type { Surface } from "#web/board/surface";
import type { Tool } from "#web/board/tools";
import { isPart } from "#bones/tree";

const makingOf = (tool: Tool, desk: Desk): Making => ({
  ...(tool.thing !== undefined && { thing: tool.thing }),
  onMade: (box) => desk.made(tool, box),
});
/** Whether what it makes can lie on the board itself. A box is a page there. */
const standsAlone = ({ does, thing }: Tool): boolean =>
  does === "page" || thing === undefined || isPart(thing);

/** `to` is where the hand has gone since it went down. */
export function pullOut(press: Press, to: Point, surface: Surface, desk: Desk): Act | undefined {
  const { tool, reach, target, at } = press;
  const from = surface.pointAt(at);
  const { thing } = tool;
  const isPage = tool.does === "page";
  const sheet = isPage ? undefined : (target?.sheet ?? ahead(surface, from, surface.pointAt(to)));
  if (sheet) {
    return target?.isFar
      ? undefined
      : new DrawBox(surface, sheet, from, reach.slack, makingOf(tool, desk));
  }
  // With the tool for a box, a line from beside a page cuts that as well.
  const slack = isPage || thing !== undefined ? 0 : reach.slack;
  return standsAlone(tool)
    ? new DrawPage(surface, from, { slack, thing, onMade: () => desk.made(tool) })
    : undefined;
}
/** The page that a hand is about to pull into, from right beside it. Nobody hits an edge exactly. */
function ahead(surface: Surface, [x, y]: Point, [toX, toY]: Point): Target["sheet"] | undefined {
  const near = BESIDE / surface.view.zoom;
  const far = (near * 1.5) / Math.max(1e-6, Math.hypot(toX - x, toY - y));
  const sheet = surface.sheetAt([x + (toX - x) * far, y + (toY - y) * far]);
  return sheet && surface.sheetAt([x, y], near) === sheet ? sheet : undefined;
}

export type Plan = PutThing;
/** What a press would do there. Nothing comes back where it would make nothing. */
export function planFor(press: Press, surface: Surface, desk: Desk): Plan | undefined {
  const { tool, target, reach } = press;
  return tool.does === "make" && target && !target.isFar
    ? new PutThing(surface, target.sheet, reach.slack, makingOf(tool, desk))
    : undefined;
}
/** A click with such a tool. */
export function put(press: Press, surface: Surface, desk: Desk): void {
  const { tool, target, at } = press;
  const point = surface.pointAt(at);
  const plan = planFor(press, surface, desk);
  if (plan) {
    plan.move(point);
    plan.end();
  } else if (target && tool.does === "make") {
    // From here nobody sees where that would go.
    surface.visit(target.sheet);
  } else if (tool.thing === "text") {
    desk.writeOn(at);
    desk.made(tool);
  } else if (standsAlone(tool)) {
    putPage(surface, point, tool.thing);
    desk.made(tool);
  } else {
    desk.say(`${tool.says}: press on a page, that's where it goes.`);
  }
}
