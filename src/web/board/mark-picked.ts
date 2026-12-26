// What is selected: a ring around it, and where one can pull it.
import { cellAt, numberOf } from "#board/lay";
import { center, end, other, type Rect, size, start } from "#board/rect";
import { around } from "#bones/address";
import { seenRect } from "#web/board/aim";
import { type Grip, gripsFor } from "#web/board/grips";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

export function markPicked(over: Over, surface: Surface): void {
  const { picked, act } = surface;
  // A hand that does something shows that itself.
  const rect = act || picked === undefined ? undefined : seenRect(surface, picked);
  if (picked === undefined || !rect) {
    return;
  }
  over.box(rect, { edge: over.tint.hand, line: 2, out: 3, round: 8 * over.view.zoom + 3 });
  for (const grip of gripsFor(surface)) {
    markGrip(over, rect, grip);
  }
  // The ring lies over the names on the edges here: its own, and that of the box around it.
  const sheet = surface.sheetNamed(picked.split(".")[0]);
  for (const path of [picked, around(picked)]) {
    const page = sheet?.glide.goal.page;
    const cell = page && path.includes(".") ? cellAt(page, numberOf(page, path)) : undefined;
    if (sheet && cell?.named === "edge") {
      over.name(sheet, cell);
    }
  }
}
/** A small bar in the middle of an edge, if that is long enough. */
function markGrip(over: Over, rect: Rect, { way, isEnd }: Grip): void {
  const { zoom } = over.view;
  const [long, thick, out] = [18 / zoom, 5 / zoom, 4 / zoom];
  if (size(rect, other(way)) * zoom > 40) {
    const edge = (isEnd ? end(rect, way) + out : start(rect, way) - out) - thick / 2;
    const beside = center(rect, other(way)) - long / 2;
    const bar =
      way === 0
        ? { x: edge, y: beside, wide: thick, high: long }
        : { x: beside, y: edge, wide: long, high: thick };
    over.box(bar, { fill: over.tint.hand, round: 3 });
  }
}
