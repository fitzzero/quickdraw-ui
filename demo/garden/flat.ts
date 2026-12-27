// A look without any thickness, for whoever lays the engine's picture onto the page that a browser draws: that one has no
// sides, and nothing comes toward the hand there. Whoever draws the look stays the same, so that one is compared as well.
import type { Skin } from "@fitzzero/quickdraw-ui/skin";

const WORDS = new Set(["thick", "rises", "leans"]);
const without = (says: unknown): unknown =>
  typeof says !== "object" || says === null || Array.isArray(says)
    ? says
    : Object.fromEntries(
        Object.entries(says).flatMap(([word, value]) =>
          WORDS.has(word) ? [] : [[word, without(value)]],
        ),
      );
export const flat = ({ flesh, ...look }: Skin): Skin => ({
  ...(without(look) as Skin),
  ...(flesh && { flesh }),
});
