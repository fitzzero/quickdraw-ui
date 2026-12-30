// What is selected: a ring around it, and where one can pull it.
import { cellAt } from "#board/lay";
import { center, end, other, type Rect, start } from "#board/rect";
import { around } from "#bones/address";
import type { Letters } from "#skin/skin";
import { ringRect, seenRect } from "#web/board/aim";
import { type Grip, gripsFor, hasGrip } from "#web/board/grips";
import { markStates } from "#web/board/mark-states";
import type { Over } from "#web/board/over";
import { hasSides } from "#web/board/sides";
import type { Surface } from "#web/board/surface";

/** `inRing` draws what else its ring says: before the bars by which one pulls it, and after them. */
export function markPicked(
  over: Over,
  surface: Surface,
  words: Letters,
  inRing: (what: "spring" | "number") => void,
): void {
  const { picked, act } = surface;
  // A hand that does something shows that itself.
  const rect = act || picked === undefined ? undefined : ringRect(surface, picked);
  if (picked !== undefined && rect) {
    over.box(rect, { edge: over.tint.hand, line: 2, out: 3, round: 8 * over.view.zoom + 3 });
    inRing("spring");
    for (const grip of surface.canTake ? gripsFor(surface) : []) {
      markGrip(over, rect, grip);
    }
    inRing("number");
    nameAgain(over, surface, picked);
  }
  markOthers(over, surface);
  // They stand on edges as well, so the ring could lie over them.
  markStates(over, surface, words);
  const { sign = "" } = surface;
  const [sheet, at] = [surface.sheetNamed(sign.split(".")[0]), sign];
  const number = sheet && !act ? sheet.glide.numberOf(at) : -1;
  if (sheet && number >= 0) {
    over.sign(sheet, cellAt(sheet.glide.goal.page, number));
  }
}
/** So much one sees of a ring around something that isn't selected. */
const PALE = 0x8c;
/** What the board asks about, and the box to which somebody has gone from its part. They have a thinner ring. */
function markOthers(over: Over, surface: Surface): void {
  const edge = ((over.tint.hand & 0xffffff00) | PALE) >>> 0;
  for (const path of [...surface.asked(), surface.visited ?? ""]) {
    const rect = seenRect(surface, path);
    if (rect) {
      over.box(rect, { edge, line: 1.5, out: 3, round: 8 * over.view.zoom + 3 });
      nameAgain(over, surface, path);
    }
  }
}
/** A ring lies over what stands on the edges there: that of its own box, and that of the one around it. */
export function nameAgain(over: Over, surface: Surface, box: string): void {
  const sheet = surface.sheetNamed(box.split(".")[0]);
  for (const path of [box, around(box)]) {
    const page = sheet?.glide.goal.page;
    // The name of a page stands above it. But one that repeats another one has a sign on its edge.
    const at = sheet && path !== "" ? sheet.glide.numberOf(path) : -1;
    const cell = page && at >= 0 ? cellAt(page, at) : undefined;
    if (!sheet || !cell || cell.named === "top") {
      continue;
    }
    if (cell.named === "edge" || hasSides(sheet.glide.part, cell)) {
      over.name(sheet, cell);
    }
  }
}
/** A small bar in the middle of an edge. */
function markGrip(over: Over, rect: Rect, { way, isEnd }: Grip): void {
  const { zoom } = over.view;
  const [long, thick, out] = [18 / zoom, 5 / zoom, 4 / zoom];
  if (hasGrip(rect, way, zoom)) {
    const edge = (isEnd ? end(rect, way) + out : start(rect, way) - out) - thick / 2;
    const beside = center(rect, other(way)) - long / 2;
    const bar =
      way === 0
        ? { x: edge, y: beside, wide: thick, high: long }
        : { x: beside, y: edge, wide: long, high: thick };
    over.box(bar, { fill: over.tint.hand, round: 3 });
  }
}
