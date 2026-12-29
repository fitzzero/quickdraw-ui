// While a browser draws the page, whatever code draws by itself stands in its box as an SVG, each in a frame of its own.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Rect } from "#engine/shape";
import type { Moment, Sketches } from "#engine/sketch";
import { frameOf, isApart } from "#twin/html";
import { lying } from "#web/angles";
import { letGo, placeAll, type Told } from "#web/placing";
import { setAll } from "#web/rows";
import { insideOf, written } from "#web/telling";
import type { Twin } from "#web/twin";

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
    const { part, at = 0 } = twin.boxAt(box) ?? {};
    const size = { wide: width / twin.zoom, high: height / twin.zoom };
    const html =
      part && width * height > 0
        ? sketches.htmlIn(part, at, { ...size, ...now }, isPlaced)
        : undefined;
    if (part && html !== undefined) {
      parts.add(part);
      const isBehind = at === 0 && part === twin.part;
      left.delete(frameIn(box, html, isBehind));
      if (isBehind && box instanceof HTMLElement) {
        box.style.isolation = isApart(part, part.list.cells[0] as Cell) ? "isolate" : "";
      }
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
/** The frame in a box with this inside. It only changes when that does. */
function frameIn(box: Element, html: string, isBehind: boolean): Element {
  // In a page that a build wrote, there can be one already, and one more for the night.
  const known = isBehind ? box.querySelector(`:scope>${FRAMES}`) : box.querySelector(FRAMES);
  const frame = known ?? document.createElement("div");
  setAll(frame, frameOf(isBehind));
  if (!known) {
    (isBehind ? box : insideOf(box)).append(frame);
  }
  if (known === null || written.get(frame) !== html) {
    frame.innerHTML = html;
    written.set(frame, html);
  }
  return frame;
}
