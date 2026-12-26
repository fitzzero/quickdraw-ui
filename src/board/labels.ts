// The name of a box: how large it is, and where it stands. One reads it, and a hand takes the box by it. So
// the pen and the hand ask the same function.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Rect } from "#engine/shape";
import type { Letters } from "#skin/skin";

export interface Label {
  readonly words: string;
  readonly letters: Letters;
  /** Where its words begin, with a bit of room around them. */
  readonly rect: Rect;
}
/** What it takes to know that. */
export interface Lettering {
  readonly letters: Letters;
  readonly zoom: number;
  readonly wideOf: (words: string, letters: Letters) => number;
  /** A box in somebody's hand is drawn like a page, but it still shows its name. */
  readonly isHeld?: boolean;
}
/** Smaller than this on the screen, nobody can read it. */
const LEAST = 7;
/** From afar, a name grows until it's as large as this on the screen, if its box has room for that. */
const GOOD = 10.5;
/** The room around it. */
export const ROOM = 4;
/** Names that nobody has chosen. */
const GIVEN = /^(Box|Page|Top|Bottom|Left|Right)( \d+)?$/;
export const isGiven = (name: string): boolean => GIVEN.test(name);
/** From further away than this, one only sees names that somebody has chosen. */
const FAR = 0.45;

/** Nothing comes back for a box that shows no name right now. That of a page stands above it. */
export function labelOf(part: Part, cell: Cell, lettering: Lettering): Label | undefined {
  const { named, at, up, box } = cell;
  const { letters, zoom, isHeld } = lettering;
  const isShown = named && part.isThere[at] && (up >= 0 || isHeld);
  if (!isShown || (zoom < FAR && isGiven(box.name))) {
    return undefined;
  }
  const seen = rectAt(part, at);
  // On its edge, it can't grow, or it would lie over what is in the box.
  const sizes =
    named === "middle" ? [Math.max(letters.size, GOOD / zoom), letters.size] : [letters.size];
  for (const size of sizes) {
    const own = { ...letters, size, line: (letters.line * size) / letters.size };
    const needed = { wide: lettering.wideOf(box.name, own) + ROOM * 2, high: own.line };
    if (size * zoom >= LEAST && hasRoom(named, seen, needed)) {
      return {
        words: box.name,
        letters: own,
        rect: { ...needed, ...cornerOf(named, seen, needed) },
      };
    }
  }
  return undefined;
}
type Named = NonNullable<Cell["named"]>;
type Size = Pick<Rect, "wide" | "high">;
const rectAt = ({ x, y, w, h }: Part, at: number): Rect => ({
  ...{ x: x[at] ?? 0, y: y[at] ?? 0, wide: w[at] ?? 0, high: h[at] ?? 0 },
});
const hasRoom = (named: Named, { wide, high }: Rect, needed: Size): boolean =>
  needed.wide <= wide - 4 && (named !== "middle" || needed.high <= high * 0.8);
function cornerOf(named: Named, { x, y, wide, high }: Rect, needed: Size): Pick<Rect, "x" | "y"> {
  const left = named === "middle" ? (wide - needed.wide) / 2 : 6;
  const top = { edge: -needed.high / 2, top: 2, middle: (high - needed.high) / 2 }[named];
  return { x: x + left, y: y + top };
}
