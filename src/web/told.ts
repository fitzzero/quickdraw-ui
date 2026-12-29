// What an element is told when code gives its box a place: how far it goes from where it is at rest, or that it isn't there. Both who
// draw a page say it like that, the engine for each picture (`seating.ts`) and the browser (`placing.ts`).
import type { Point } from "#engine/shape";

/** What an element is told that has no place. `isGone` in focus.ts knows it by the attribute. */
const GONE = "gone";
const AWAY = "data-away";
/** In steps of a 64th of a pixel, as a browser counts them itself. */
const short = (size: number): number => Math.round(size * 64) / 64;

/** What an element is told that belongs so far from where it is at rest. Without that, it isn't there. */
export function toldOf(by: Point | undefined): string {
  const [x, y] = by?.map(short) ?? [];
  return by ? (x === 0 && y === 0 ? "" : `${x}px ${y}px`) : GONE;
}
export function tell(element: HTMLElement, says: string): void {
  const { style, parentElement: row } = element;
  const isAway = says === GONE;
  const role = isAway ? "none" : "listitem";
  style.translate = isAway ? "" : says;
  style.visibility = isAway ? "hidden" : "";
  // A screen reader would count a row with nothing in it as well. But whoever had the focus in there waits in it.
  if (row?.matches(".r") && row.getAttribute("role") !== role) {
    row.setAttribute("role", role);
  }
  element.toggleAttribute(AWAY, isAway);
}
