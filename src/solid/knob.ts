// The knob of a switch as a thing of its own. The engine and a browser draw it from this.
import { mixColor } from "#flesh/numbers";
import type { Color, Settled } from "#skin/skin";

const [WHITE, BLACK, SHADE] = [0xffffffff, 0x000000ff, 0x00000099];
/** So many pixels it stands above the middle of its track. */
export const ABOVE = 1;
/** How thick its edge is. */
export const LINE = 1;

/** It has the color of the edge around its switch, and light falls on it from above. */
export function knobOf({ edge }: Settled, rises = 0): Settled {
  const ink: Color = typeof edge === "number" ? edge : edge.from;
  const lit = mixColor(ink, WHITE, 0.55);
  return {
    fill: { from: mixColor(ink, WHITE, 0.25), via: ink, to: mixColor(ink, BLACK, 0.2) },
    edge: { from: lit, via: lit, to: ink },
    ink,
    shadow: { far: 1 + Math.max(0, rises), soft: 4, ink: SHADE },
    glow: { far: 0, soft: 0, ink: 0 },
  };
}
