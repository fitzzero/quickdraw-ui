// What a box looks like on a page, and how large its drawing makes it. And while a page is only an idea, whether the box shows its
// name, and where.
import { isPicture, type Sits, sitsAt } from "#bones/place";
import { BACK_END, type Box, type Kind } from "#bones/tree";
import type { Around } from "#engine/around";
import { forLong, highWith, longOf } from "#engine/lines";
import type { Cell } from "#engine/page";
import { type Full, lookOf, type Seen, signOf, type Skin } from "#skin/skin";

/** The drawing says nothing about it. */
export const NO_SIZE = [-1, -1] as const;
/** What a list has of its look, and what stands below the head of a table: nothing that one sees. */
export const NOTHING = {
  padY: 0,
  padX: 0,
  lead: 0,
  tail: 0,
  line: 0,
  round: 0,
  wide: 0,
  high: 0,
  fill: 0,
  edge: 0,
  crossed: false,
  // Each of its rows stands at that angle by itself.
  turned: undefined,
};
/** What the box of a slider looks like, in all of its states. One only sees what is in it. */
const [CLEAR, UNSEEN] = [
  { fill: 0, edge: 0, ink: 0 },
  { line: 0, pressed: 0, states: undefined },
];
const UNDER = { ...CLEAR, ...UNSEEN, off: CLEAR, on: CLEAR, wrong: { ...CLEAR, line: 0 } };
/** A text or title that stands in the middle of its box centers its lines, too. */
function lookFor(skin: Skin, seen: Seen, across: Sits): Full {
  const { box, holds, depth } = seen;
  const look = lookIn(lookOf(skin, seen), depth === 0 || box.over !== undefined);
  const isMiddle = !holds && (box.kind === "text" || box.kind === "title") && across === "middle";
  return isMiddle && !look.middle ? { ...look, middle: true } : look;
}
/** A whole page is always flat, and so is what lies on top of one, such as a drawer that is a panel on a larger page. */
function lookIn(look: Full, isFlat: boolean): Full {
  const { turned, ...flat } = look;
  return turned && isFlat ? flat : look;
}
/** What it looks like, and how big the drawing makes it. The one follows from the other in a field for many lines. */
export function lookAndSize(
  skin: Skin,
  seen: Seen,
  { isInRow, across }: Around & { readonly across: Sits },
  isPage: boolean,
): Pick<Cell, "look" | "slide" | "size" | "rolls" | "upTo" | "sign" | "picks"> {
  const { box, holds, picks } = seen;
  const sign = signOf(skin, seen);
  const more = { ...(sign && { sign }), ...(picks && { picks }) };
  const look = lookFor(skin, seen, across);
  if (box.kind === "slider" && !holds) {
    return { look: { ...look, ...UNDER }, slide: look, size: sizeOf(box, skin) };
  }
  const long = longOf(box, isInRow);
  if (!long) {
    return { look, size: isPage ? NO_SIZE : sizeOf(box, skin), ...more };
  }
  const { lines, upTo } = long;
  const own = forLong(look);
  return {
    look: own,
    size: sizeOf(box, skin, lines && highWith(lines, own)),
    // Where other boxes stand in a field, there is nothing to write into.
    ...(!holds && { rolls: 0, upTo }),
    ...more,
  };
}
/** What holds words grows with them, and never gets lower than it's drawn. `lines` says how high those of a field are. */
const sizeOf = (box: Box, { larger = 1 }: Skin, lines = -1): Cell["size"] => {
  const { wide = -1, high } = box;
  const by = isPicture(box.kind) ? 1 : Math.max(1, larger);
  return [wide, high === undefined ? lines : Math.round(high * by)];
};

/** Kinds that show words of their own, or that somebody can use. */
const SPEAKS = new Set<Kind | undefined>([
  "title",
  "text",
  "button",
  "link",
  "field",
  "choice",
  "toggle",
  "tick",
  "slider",
  ...BACK_END,
]);
/** A box narrower than this has no room for its name. */
const TINY = 40;
/**
 * Without a size, a picture is as small as an icon. But it's large when it takes the rest, when it's high in a column
 * that it fills, and when it covers what it lies over.
 */
const isIcon = ({ box: { kind, rest, high = 0, over, at }, isWide }: Named): boolean => {
  const isHigh = rest || high >= TINY || (over !== undefined && sitsAt(at, 1) === "fill");
  return kind === "picture" && !(isWide && isHigh);
};
/** `isWide`: it's as wide as the one around it leaves room for. `isBeside`: it lies on top and stands at another box. */
export type Named = Seen & { readonly isWide: boolean; readonly isBeside: boolean };
export function namedAt(seen: Named, isPage: boolean): Cell["named"] {
  const { box, holds, isBare, isInLow, isBeside } = seen;
  const { kind, words, many, over, at, wide } = box;
  if (holds) {
    const isAtTop = over !== undefined && !isBeside && ["fill", "start"].includes(sitsAt(at, 1));
    return many || isInLow || isBare || isPage ? undefined : isAtTop ? "top" : "edge";
  }
  if (words !== undefined || SPEAKS.has(kind)) {
    return undefined;
  }
  const isTiny = wide === undefined ? isIcon(seen) : wide < TINY;
  return isTiny ? undefined : "middle";
}
