// How large a box is, what makes it so large, and what else could. And how many lines a field has for whoever writes in it.
import { isPicture, type Way } from "#bones/place";
import { canHaveLines, whyNoRest } from "#bones/resolve";
import { type Box, isPart, type Kind, mostOf, speaks } from "#bones/tree";
import { isSmallCell } from "#board/again";
import type { Home } from "#board/home";
import { type Kid, type Laid, leastOf, rectOf } from "#board/lay";
import { other, size } from "#board/rect";
import { longOf } from "#engine/lines";
import type { Cell } from "#engine/page";

/** What makes a box as large as it is in one direction. Only a field is as high as its lines. */
export type By = "number" | "content" | "lines" | "rest" | "fill";
/** The words for that. Wherever people read why something is so large, it's one of these. */
export function saysBy(by: By, kind?: Kind): string {
  switch (by) {
    case "content":
      return speaks(kind) ? "as its words" : "as its content";
    case "lines":
      return "as its lines";
    case "rest":
      return "takes the rest";
    case "fill":
      return "fills";
    default:
      return "";
  }
}
export interface Sized {
  /** So many pixels it is right now, whatever makes it so large. */
  readonly now: number;
  readonly by: By;
  /** Whatever could make it so large there. */
  readonly could: readonly By[];
}
/** A box, and the others that it stands among. A page has none, and neither has what lies on top. */
export interface There {
  readonly cell: Cell;
  readonly box: Box;
  readonly home?: Home;
  readonly kid?: Kid;
}
/** Whether it has a size by itself. An empty box and a picture have none. */
export const hasContent = ({ box: { kind }, holds }: Cell): boolean =>
  holds || speaks(kind) || isPart(kind);

export function sizedIn(laid: Laid, there: There, way: Way): Sized {
  const { cell } = there;
  const now = Math.round(size(rectOf(laid.part, cell.at), way));
  const by = byIn(there, way);
  const could = (["number", "content", "lines", "fill", "rest"] as const).filter(
    (one) => one === by || couldBy(there, way, one),
  );
  return { now, by, could };
}
export const byIn = (there: There, way: Way): By =>
  way === 1 && isByLines(there) ? "lines" : byRoom(there, way);
function byRoom({ cell, box, home }: There, way: Way): By {
  if (home?.along === way && cell.box.rest) {
    return "rest";
  }
  if (cell.size[way] >= 0) {
    return "number";
  }
  if (cell.up < 0) {
    // A page without a size is that of a phone. A part of a back end grows with what is in it.
    return (way === 0 ? !isPart(box.kind) : leastOf(box).high > 0) ? "number" : "content";
  }
  return home?.along !== way && cell.sits[way] === "fill" ? "fill" : "content";
}
/** Only a screen always has a height, and only a part of a back end grows wider by itself. */
const canPageGrow = ({ kind }: Box, way: Way): boolean =>
  way === 0 ? isPart(kind) : kind !== "screen";
function couldBy(there: There, way: Way, by: By): boolean {
  const { cell, box, home } = there;
  if (cell.up < 0) {
    return by === "number" || (by === "content" && canPageGrow(box, way));
  }
  switch (by) {
    case "number":
      return true;
    case "content":
      return hasContent(cell) && !isLent(there, way);
    case "lines":
      // For those, one says how many.
      return false;
    case "rest":
      return home?.along === way && canTakeRest(home);
    default:
      // What stands at another box is as large as its content, or as that box.
      return home?.along !== way && !cell.stands && canFill(there, way);
  }
}
/** What a part says about its lines, nobody can take away where it's used again. */
const isLent = (there: There, way: Way): boolean =>
  way === 1 && there.box.lines === undefined && isByLines(there);
/** In a row, only a number says that a small one is as high as that. And one word means the middle both ways. */
function canFill(there: There, way: Way): boolean {
  const { cell, home } = there;
  return (
    cell.sits[other(way)] !== "middle" &&
    !isLent(there, way) &&
    (home === undefined ||
      (!home.canGrow && (!isSmallCell(cell, home.along) || isPicture(cell.box.kind))))
  );
}
/** Whether there is a rest of the room in there that somebody could take. */
export const canTakeRest = ({ cell, isEndless }: Home): boolean =>
  !isEndless && whyNoRest({ name: "" }, cell.box) === undefined;

// --- the lines of a field

const longIn = ({ cell, home }: There): ReturnType<typeof longOf> =>
  longOf(cell.box, home?.along === 0);
function isByLines(there: There): boolean {
  const { lines, upTo } = longIn(there) ?? {};
  return (lines ?? upTo) !== undefined;
}
/** How many lines somebody can write into a field. */
export interface LinesNow {
  /** Always so many, or at most. When something else says how high it is, so many fit. */
  readonly count: number;
  /** It has one line at first, and gets more while somebody writes. */
  readonly grows: boolean;
}
/** Only a field has any. */
export function linesIn({ part }: Laid, there: There): LinesNow | undefined {
  const { box, cell } = there;
  const { padY, words } = cell.look;
  if (!canHaveLines(box)) {
    return undefined;
  }
  if (box.lines !== undefined) {
    return { count: mostOf(box.lines), grows: typeof box.lines !== "number" };
  }
  const fit = Math.floor((size(rectOf(part, cell.at), 1) - padY * 2) / words.line);
  return { count: longIn(there) ? Math.max(1, fit) : 1, grows: false };
}
