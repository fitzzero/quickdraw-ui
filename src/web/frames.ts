// While a browser draws the page, whatever code draws by itself stands in its box as an SVG, each in a frame of its own.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Rect } from "#engine/shape";
import type { Moment, Sketches } from "#engine/sketch";
import { frameOf, highOf, isApart } from "#twin/html";
import { lying } from "#web/angles";
import { letGo, placeAll, type Told } from "#web/placing";
import { setAll } from "#web/rows";
import { insideOf, written } from "#web/telling";
import type { Spot, Twin } from "#web/twin";

export type { Told } from "#web/placing";
const FRAMES = ".qd-sketch";
/**
 * Brings all of them in line, and the boxes that they give a place. Those that nobody needs any more are gone. `last` is what those
 * boxes were told before, and that comes back anew.
 */
export function writeFrames(
  twin: Twin,
  sketches: Sketches,
  { now, isPlaced }: { readonly now: Moment; readonly isPlaced: boolean },
  last: Told,
): Told {
  const before = isPlaced ? last : placeAll(twin, sketches, [], last);
  const parts = new Set<Part>();
  const left = new Set(twin.root.querySelectorAll(FRAMES));
  const boxes = [twin.elementAt(twin.part, 0), ...twin.root.querySelectorAll("[data-picture]")];
  // All of them are measured first, or the browser would lay out the page again for each one. On a panel at an angle, one sees
  // another size than the one that a box has.
  const all = lying(twin, () => boxes.map((box) => [box, box.getBoundingClientRect()] as const));
  for (const [box, { width, height }] of all) {
    const spot = twin.boxAt(box);
    const size = { wide: width / twin.zoom, high: height / twin.zoom };
    const html =
      spot && width * height > 0
        ? sketches.htmlIn(spot.part, spot.at, { ...size, ...now }, isPlaced)
        : undefined;
    if (spot && html !== undefined) {
      parts.add(spot.part);
      left.delete(frameFor(twin, spot, html, size.high));
    }
  }
  for (const frame of left) {
    frame.remove();
  }
  return isPlaced ? placeAll(twin, sketches, parts, before) : before;
}
/** Where a box lies in the window, in pixels of the page, as if nothing stood at an angle. */
export function rectOn(twin: Twin, part: Part, at: number): Rect {
  const box = twin.elementAt(part, at);
  const { x, y, width, height } = lying(twin, () => box.getBoundingClientRect());
  const { zoom } = twin;
  return { x: x / zoom, y: y / zoom, wide: width / zoom, high: height / zoom };
}
/** The engine draws the page from here on. */
export function dropFrames({ root }: Pick<Twin, "root">, last: Told): void {
  for (const frame of root.querySelectorAll(FRAMES)) {
    frame.remove();
  }
  letGo(last);
}
/** The frame in a box, or behind the page whose box it is, with this inside. It only changes when that does. */
function frameFor(twin: Twin, { part, at }: Spot, html: string, high: number): Element {
  const [box, cell] = [twin.elementAt(part, at), part.list.cells[at] as Cell];
  const isBehind = at === 0 && part === twin.part;
  if (isBehind) {
    box.style.isolation = isApart(part, cell) ? "isolate" : "";
  }
  // In a page that a build wrote, there can be one already, and one more for the night.
  const known = isBehind ? box.querySelector(`:scope>${FRAMES}`) : box.querySelector(FRAMES);
  const frame = known ?? document.createElement("div");
  setAll(frame, frameOf(isBehind, highOf(cell, high)));
  if (!known) {
    (isBehind ? box : insideOf(box)).append(frame);
  }
  if (known === null || written.get(frame) !== html) {
    frame.innerHTML = html;
    written.set(frame, html);
  }
  return frame;
}
