// How large a box is, what makes it so large, and what else could. And how many lines a field has for whoever writes in it.
import { isPicture, type Way } from "#bones/place";
import { canHaveLines, whyNoRest } from "#bones/resolve";
import { type Box, isPart, type Kind, mostOf, speaks } from "#bones/tree";
import { isSmallCell } from "#board/again";
import { columnOf } from "#board/columns";
import type { Home } from "#board/home";
import {
  hasContent,
  isAsTable,
  type Kid,
  type Laid,
  type Least,
  leastOf,
  rectOf,
} from "#board/lay";
import { other, size } from "#board/rect";
import { longOf } from "#engine/lines";
import type { Cell } from "#engine/page";

export { columnOf, type Stood } from "#board/columns";
/**
 * What makes a box as large as it is in one direction. Only a field is as high as its lines, and only a part on the board can
 * be as large as on the first page that shows it. In a table, all that is about the column: a number, the rest, or else its widest
 * row. A box with a width of its own there can also go without that, and be as wide as its column again.
 */
export type By = "number" | "content" | "lines" | "rest" | "fill" | "page" | "rows" | "column";
/** The words for that. Wherever people read why something is so large, it's one of these. */
export function saysBy(by: By, kind?: Kind, page = ""): string {
  switch (by) {
    case "page":
      return `as on ${page}`;
    case "content":
      // A slider shows no words, and nothing stands in it.
      return kind === "slider" ? "as its look" : speaks(kind) ? "as its words" : "as its content";
    case "lines":
      return "as its lines";
    case "rest":
      return "takes the rest";
    case "fill":
      return "fills";
    case "rows":
      return "as its rows";
    case "column":
      return "as its column";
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
  /** The first page that shows it. */
  readonly page?: string;
}
/** A box, and the others that it stands among. A page has none, and neither has what lies on top. */
export interface There {
  readonly cell: Cell;
  readonly box: Box;
  /** Only for what lies on the board itself. */
  readonly least?: Least;
  readonly home?: Home;
  readonly kid?: Kid;
}
export function sizedIn(laid: Laid, there: There, way: Way): Sized {
  const { cell } = there;
  const inTable = way === 0 ? sizedInTable(laid, cell) : undefined;
  if (inTable) {
    return inTable;
  }
  const now = Math.round(size(rectOf(laid.part, cell.at), way));
  const by = way === 1 && isByLines(there) ? "lines" : byRoom(there, way);
  const could = (["number", "page", "content", "lines", "fill", "rest"] as const).filter(
    (one) => one === by || couldBy(there, way, one),
  );
  const page = there.least?.page?.[way];
  return { now, by, could, ...(page !== undefined && { page }) };
}
/** How wide something in a table is follows from its column, and that's the same for all boxes in there. */
function sizedInTable(laid: Laid, cell: Cell): Sized | undefined {
  const column = columnOf(laid, cell);
  const now = Math.round((column?.rect ?? rectOf(laid.part, cell.at)).wide);
  if (column) {
    const { says, canFollow, canRest } = column;
    const by = says === "rest" ? "rest" : says === undefined ? "rows" : "number";
    const could = (["number", "rows", "rest"] as const).filter(
      (one) => one === by || one === "number" || (one === "rows" ? canFollow : canRest),
    );
    return { now, by, could };
  }
  if (cell.column) {
    return { now, by: cell.size[0] >= 0 ? "number" : "column", could: ["number", "column"] };
  }
  // A row is as wide as all of them, whatever it says.
  return isAsTable(cell) ? { now, by: "fill", could: ["fill"] } : undefined;
}
function byRoom({ cell, box, home, least }: There, way: Way): By {
  if (home?.along === way && cell.box.rest) {
    return "rest";
  }
  if (cell.size[way] >= 0) {
    return "number";
  }
  if (cell.up < 0) {
    if (least?.page?.[way] !== undefined) {
      return "page";
    }
    // A page without a size is that of a phone. A part of a back end grows with what is in it.
    return (way === 0 ? !isPart(box.kind) : leastOf(box).high > 0) ? "number" : "content";
  }
  return home?.along !== way && cell.sits[way] === "fill" ? "fill" : "content";
}
/** The same for what lies on the board itself. */
function couldOnBoard({ box, least }: There, way: Way, by: By): boolean {
  const isShown = least?.page?.[way] !== undefined;
  // Only a screen always has a height, and only a part of a back end grows wider by itself.
  const grows = !isShown && (way === 0 ? isPart(box.kind) : box.kind !== "screen");
  return by === "number" || (by === "page" ? isShown : by === "content" && grows);
}
function couldBy(there: There, way: Way, by: Exclude<By, "rows" | "column">): boolean {
  const { cell, home } = there;
  if (cell.up < 0) {
    return couldOnBoard(there, way, by);
  }
  switch (by) {
    case "number":
      return true;
    case "page":
      return false;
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

// --- the lines of a field, title, text, button, or link

const longIn = ({ cell, home }: There): ReturnType<typeof longOf> =>
  longOf(cell.box, home?.along === 0);
function isByLines(there: There): boolean {
  const { cell, home } = there;
  if (cell.box.kind !== "field") {
    return (
      !cell.holds &&
      cell.box.lines !== undefined &&
      cell.size[1] < 0 &&
      !(home?.along === 1 && cell.box.rest)
    );
  }
  const { lines, upTo } = longIn(there) ?? {};
  return (lines ?? upTo) !== undefined;
}
/** How many lines a field takes, or at most how many lines a text box takes. */
export interface LinesNow {
  /** Always so many, or at most. When something else says how high a field is, so many fit. Undefined when a text has no cap. */
  readonly count: number | undefined;
  /** It has one line at first, and gets more while somebody writes. */
  readonly grows: boolean;
  /** On a title, text, button, or link: any count means "at most", and clearing it removes the cap. */
  readonly isMost?: true | undefined;
}
/** A field, title, text, button, or link that holds no other boxes. */
export function linesIn({ part }: Laid, there: There): LinesNow | undefined {
  const { box, cell } = there;
  const { padY, words } = cell.look;
  if (cell.holds || !canHaveLines(box)) {
    return undefined;
  }
  if (box.kind !== "field") {
    return {
      count: box.lines === undefined ? undefined : mostOf(box.lines),
      grows: true,
      isMost: true,
    };
  }
  if (box.lines !== undefined) {
    return { count: mostOf(box.lines), grows: typeof box.lines !== "number" };
  }
  const fit = Math.floor((size(rectOf(part, cell.at), 1) - padY * 2) / words.line);
  return { count: longIn(there) ? Math.max(1, fit) : 1, grows: false };
}
