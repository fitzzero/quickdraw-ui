// The shadow of a page on the board: many faint rings, each a bit larger than the one before. So nobody sees
// where it ends. The page covers most of a ring, so only the four strips around it are painted.
import type { Rect } from "#board/rect";
import type { Composer } from "#engine/frame";
import type { Paint } from "#web/board/paint";

/** So far a shadow reaches, in pixels of the window, and so much further down than up. */
const [FAR, DOWN] = [26, 4];
/** A page has round corners, and one sees some of its shadow in there. */
const ROUND = 8;

export function shade(
  { shapes, places }: Composer,
  { x, y, wide, high }: Rect,
  { density, tint, rings }: Paint,
): void {
  const [right, bottom] = [x + wide, y + high];
  // A small page has a small shadow.
  const far = Math.min(FAR, Math.max(6, wide * 0.08));
  const round = Math.min(ROUND, wide / 2, high / 2);
  const [out, low] = [far + 1, far + DOWN + 1];
  const strips = [
    [x - out, y - out, right + out, y + round],
    [x - out, bottom - round, right + out, bottom + low],
    [x - out, y + round, x + round, bottom - round],
    [right - round, y + round, right + out, bottom - round],
  ] as const;
  for (const [left, top, end, below] of strips) {
    const clip = {
      ...{ left: left * density, top: top * density },
      ...{ right: end * density, bottom: below * density, round: 0 },
    };
    const place = places.add(0, 0, density, clip, true);
    for (let ring = 1; ring <= rings; ring++) {
      // They lie closer to each other near the page, where a shadow is darkest.
      const by = far * (ring / rings) ** 1.6;
      const rect = { x: x - by, y: y - by + DOWN, wide: wide + by * 2, high: high + by * 2 };
      shapes.box(rect, { place, fill: tint.shadow, round: ROUND + by });
    }
  }
}
