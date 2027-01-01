// For tests only: every box that a skin knows, in all the places that count.
import { type Box, KINDS } from "#bones/tree";
import { brightness } from "#skin/lab";
import type { Color, Full, Seen } from "#skin/skin";

export const seen = (box: Omit<Box, "name">, more: Partial<Seen> = {}): Seen => ({
  box: { name: "Box", ...box },
  addresses: ["Home.Box"],
  holds: false,
  isBare: false,
  depth: 1,
  isInLow: false,
  isInOver: false,
  ...more,
});
export const boxes: readonly Seen[] = [...KINDS, undefined].flatMap((kind) =>
  [true, false].flatMap((holds) =>
    [0, 1, 2, 3].flatMap((depth) =>
      [{}, { many: true as const }, { over: "Home" }].flatMap((more) =>
        [true, false].map((isIn) =>
          seen({ ...(kind && { kind }), ...more }, { holds, depth, isInLow: isIn, isInOver: isIn }),
        ),
      ),
    ),
  ),
);
export function sizesOf(look: Full): object {
  const {
    fill: _fill,
    edge: _edge,
    ink: _ink,
    pressed: _pressed,
    off: _off,
    on: _on,
    // Its edge gets thicker, and that's a size.
    wrong: { line: wrong },
    ...sizes
  } = look;
  return { ...sizes, wrong };
}

/** How far apart two colors are for the eye, as WCAG counts it. */
export function contrast(a: Color, b: Color): number {
  const both = [brightness(a), brightness(b)];
  return (Math.max(...both) + 0.05) / (Math.min(...both) + 0.05);
}
