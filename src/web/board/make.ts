// What a hand makes with a tool that is for one thing: by a pull it's as large as that, and by a click as large as it is
// by itself. In a page, that's a box. Beside all pages, it can only be a page, a part of a back end, or a sentence.
import type { Point } from "#board/rect";
import type { Act } from "#web/board/act";
import { MOUSE, pageAhead } from "#web/board/aim";
import { DrawBox, type Making } from "#web/board/draw-box";
import { DrawPage } from "#web/board/draw-page";
import type { Desk, Press } from "#web/board/press";
import { PutPage } from "#web/board/put-page";
import { PutThing } from "#web/board/put-thing";
import type { Surface } from "#web/board/surface";
import { standsAlone, type Tool } from "#web/board/tools";

const makingOf = (tool: Tool, desk: Desk): Making => ({
  ...(tool.thing !== undefined && { thing: tool.thing }),
  onMade: (box) => desk.made(box),
});
/** `to` is where the hand has gone since it went down. */
export function pullOut(press: Press, to: Point, surface: Surface, desk: Desk): Act | undefined {
  const { tool, reach, target, at } = press;
  const from = surface.pointAt(at);
  const { thing } = tool;
  const isPage = tool.does === "page";
  const sheet = isPage
    ? undefined
    : (target?.sheet ?? pageAhead(surface, from, surface.pointAt(to)));
  if (sheet) {
    return target?.isFar
      ? undefined
      : new DrawBox(surface, sheet, from, reach, makingOf(tool, desk));
  }
  // With the tool for a box, a line from beside a page cuts that as well.
  const slack = isPage || thing !== undefined ? 0 : reach.slack;
  return standsAlone(tool)
    ? new DrawPage(surface, from, { slack, thing, onMade: (box) => desk.made(box) }, reach)
    : undefined;
}
export type Plan = PutThing | PutPage;
export const isPlan = (act: Act | undefined): act is Plan =>
  act instanceof PutThing || act instanceof PutPage;
/** What a press would do there. Nothing comes back where it would make nothing. */
export function planFor(press: Press, surface: Surface, desk: Desk): Plan | undefined {
  const { tool, target, reach } = press;
  if (tool.does === "make" && target) {
    return target.isFar
      ? undefined
      : new PutThing(surface, target.sheet, reach, makingOf(tool, desk));
  }
  const [thing, isAnywhere] = [tool.thing, tool.does === "page"];
  return standsAlone(tool)
    ? new PutPage(surface, { thing, isAnywhere, onMade: (box) => desk.made(box) }, reach)
    : undefined;
}
/** A click with such a tool. It does what one has seen before, and a finger hasn't seen anything. */
export function put(press: Press, surface: Surface, desk: Desk): void {
  const { tool, target, at, reach } = press;
  const seen = reach === MOUSE && isPlan(surface.plan) ? surface.plan : undefined;
  const plan = seen?.isOn(target?.sheet) ? seen : planFor(press, surface, desk);
  if (plan) {
    plan.move(surface.pointAt(at));
    plan.end();
  } else if (target) {
    // From here nobody sees where that would go.
    surface.visit(target.sheet);
  } else if (tool.thing === "text") {
    desk.writeOn(at);
    desk.made();
  } else {
    desk.say(`${tool.says}: press on a page, that's where it goes.`);
  }
}
