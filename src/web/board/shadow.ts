// The shadow of a page on the board. It's darkest right at the page and ends so softly that nobody sees where.
import type { Rect } from "#board/rect";
import type { Shapes } from "#engine/shape";
import type { Paint } from "#web/board/paint";

/** So far a shadow reaches, in pixels of the window, and so much further down than up. */
const [FAR, DOWN] = [26, 4];
/** A page has round corners, and one sees some of its shadow in there. */
const ROUND = 8;
/** From the side it reaches further, in pixels of the page. */
const FURTHER = 70;

/**
 * `place` is where the page begins in the window. So the shadow of a page that only moves stays as it is. `aside` says
 * how far somebody has gone to the side, from 0 to 1.
 */
export function shade(
  shapes: Shapes,
  { wide, high }: Pick<Rect, "wide" | "high">,
  place: number,
  { tint }: Paint,
  { aside = 0, zoom = 1 } = {},
): void {
  if (tint.shadow % 256 === 0) {
    return;
  }
  // A small page has a small shadow.
  const near = Math.min(FAR, Math.max(6, wide * 0.08));
  const far = near + (Math.max(near, FURTHER * zoom) - near) * aside;
  const round = Math.min(ROUND, wide / 2, high / 2);
  const rect = { x: -far, y: DOWN - far, wide: wide + far * 2, high: high + far * 2 };
  shapes.box(rect, { place, fill: tint.shadow, line: far, round: round + far, isSoft: true });
}
